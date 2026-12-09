---
title: "Real-World Case Study (Part 1): E-Commerce Flash Sale Architecture, Product Cache, and Rate Limiter"
---

# Real-World Case Study (Part 1): E-Commerce Flash Sale Architecture, Product Cache, and Rate Limiter

Now we bring together every concept from parts 01 through 05 in a **real-world E-Commerce Flash Sale system** built with **Go (Gin) + Redis 7 + PostgreSQL** in Docker Compose. This case study tackles three classic production challenges: high-throughput catalog reads, bot/spam protection, and zero-overselling flash sale stock reservation under heavy concurrency.

## E-Commerce Flash Sale System Architecture

```text
Client / Flash Sale Traffic Spike
        |
        v
[ Gin API Server (:8080) ]
        |
        +--> 1. Rate Limiter Middleware (Redis ZSET + Lua Sliding Window)
        |          -> Block bots/spam with 429 Too Many Requests
        |
        +--> 2. GET /api/v1/products/:id (Cache-Aside + singleflight)
        |          -> Redis Hit (<1 ms) | Miss -> PostgreSQL -> Set TTL + Jitter
        |
        +--> 3. POST /api/v1/flash-sale/checkout (Atomic Lua Script)
        |          -> Check repeat buyer (Set) + stock >= qty + DECRBY + ZINCRBY leaderboard
        |          -> Zero overselling even at 1,000 concurrent requests!
        |
        +--> 4. GET /api/v1/leaderboard/top-products (Redis ZSET ZREVRANGE)
                   -> Real-time best sellers in O(log N)
```

## Case Study Project Structure

```text
ecommerce-redis-flashsale/
├── cmd/
│   └── api/main.go
├── internal/
│   ├── cache/
│   │   └── redis.go               # go-redis/v9 pool setup
│   ├── middleware/
│   │   └── rate_limiter.go        # Sliding Window Rate Limiter (Lua)
│   ├── model/
│   │   └── product.go             # Product & FlashSaleOrder models
│   ├── repository/
│   │   └── product_repo.go        # PostgreSQL data access (database/sql)
│   └── service/
│       ├── catalog_service.go     # Cache-Aside + singleflight + invalidation
│       └── flashsale_service.go   # Anti-Overselling Lua + Distributed Lock + Leaderboard
├── migrations/
│   └── init.sql                   # Schema & seed flash sale products
├── redis/
│   └── redis.conf                 # Production Redis 7 config
├── Dockerfile
├── docker-compose.yml
└── go.mod
```

Initialize the Go module:

```bash
mkdir ecommerce-redis-flashsale
cd ecommerce-redis-flashsale
go mod init github.com/username/ecommerce-redis-flashsale
go get github.com/gin-gonic/gin
go get github.com/redis/go-redis/v9
go get github.com/google/uuid
go get github.com/lib/pq
go get golang.org/x/sync/singleflight
```

## PostgreSQL Schema and Seed Data (`migrations/init.sql`)

```sql
CREATE TABLE IF NOT EXISTS products (
    id BIGSERIAL PRIMARY KEY,
    sku VARCHAR(64) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    price BIGINT NOT NULL,
    stock INT NOT NULL CHECK (stock >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS flash_sale_orders (
    id BIGSERIAL PRIMARY KEY,
    order_code VARCHAR(64) UNIQUE NOT NULL,
    user_id VARCHAR(64) NOT NULL,
    sku VARCHAR(64) NOT NULL,
    quantity INT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO products (sku, name, price, stock) VALUES
    ('LAPTOP-PRO-14', 'Laptop Pro 14 Flash Sale', 12999000, 10),
    ('MECH-KEY-75', 'Mechanical Keyboard 75%', 499000, 25),
    ('MOUSE-AIR-X', 'Wireless Gaming Mouse X', 299000, 50)
ON CONFLICT (sku) DO NOTHING;
```

## PostgreSQL Repository (`internal/repository/product_repo.go`)

```go
package repository

import (
	"context"
	"database/sql"
	"errors"

	"github.com/username/ecommerce-redis-flashsale/internal/model"
)

var ErrNotFound = errors.New("product not found")

type ProductRepo struct {
	db *sql.DB
}

func NewProductRepo(db *sql.DB) *ProductRepo {
	return &ProductRepo{db: db}
}

func (r *ProductRepo) FindByID(ctx context.Context, id int64) (*model.Product, error) {
	var p model.Product
	err := r.db.QueryRowContext(
		ctx,
		`SELECT id, sku, name, price, stock FROM products WHERE id = $1`,
		id,
	).Scan(&p.ID, &p.SKU, &p.Name, &p.Price, &p.Stock)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	return &p, err
}

func (r *ProductRepo) ListAll(ctx context.Context) ([]model.Product, error) {
	rows, err := r.db.QueryContext(ctx, `SELECT id, sku, name, price, stock FROM products ORDER BY id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var items []model.Product
	for rows.Next() {
		var p model.Product
		if err := rows.Scan(&p.ID, &p.SKU, &p.Name, &p.Price, &p.Stock); err != nil {
			return nil, err
		}
		items = append(items, p)
	}
	return items, rows.Err()
}

func (r *ProductRepo) UpdatePrice(ctx context.Context, id int64, price int64) (*model.Product, error) {
	var p model.Product
	err := r.db.QueryRowContext(
		ctx,
		`UPDATE products SET price = $1, updated_at = NOW() WHERE id = $2
		 RETURNING id, sku, name, price, stock`,
		price, id,
	).Scan(&p.ID, &p.SKU, &p.Name, &p.Price, &p.Stock)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	return &p, err
}

func (r *ProductRepo) InsertOrder(ctx context.Context, orderCode, userID, sku string, qty int) error {
	_, err := r.db.ExecContext(
		ctx,
		`INSERT INTO flash_sale_orders (order_code, user_id, sku, quantity) VALUES ($1, $2, $3, $4)`,
		orderCode, userID, sku, qty,
	)
	return err
}
```

## Catalog Service with Cache-Aside & `X-Cache` Header

In `internal/service/catalog_service.go`, returning a `cacheHit bool` lets `GET /api/v1/products/:id` attach an **`X-Cache: HIT`** or **`X-Cache: MISS`** response header so you can verify caching immediately with `curl -i`!

```go
func (s *CatalogService) GetProduct(ctx context.Context, id int64) (*model.Product, bool, error) {
	key := fmt.Sprintf("product:detail:%d", id)

	if cached, err := s.rdb.Get(ctx, key).Result(); err == nil {
		if cached == "__NOT_FOUND__" {
			return nil, true, repository.ErrNotFound
		}
		var p model.Product
		if json.Unmarshal([]byte(cached), &p) == nil {
			return &p, true, nil // HIT!
		}
	}

	val, err, _ := s.sf.Do(key, func() (any, error) {
		p, dbErr := s.repo.FindByID(ctx, id)
		if errors.Is(dbErr, repository.ErrNotFound) {
			_ = s.rdb.Set(ctx, key, "__NOT_FOUND__", 60*time.Second).Err()
			return nil, repository.ErrNotFound
		}
		if dbErr != nil {
			return nil, dbErr
		}
		if raw, mErr := json.Marshal(p); mErr == nil {
			ttl := 5*time.Minute + time.Duration(rand.IntN(60))*time.Second
			_ = s.rdb.Set(ctx, key, raw, ttl).Err()
		}
		return p, nil
	})
	if err != nil {
		return nil, false, err
	}
	return val.(*model.Product), false, nil // MISS (loaded from PostgreSQL)
}
```

## Official Documentation References

- [Gin Custom Middleware Documentation](https://gin-gonic.com/docs/examples/custom-middleware/)
- [PostgreSQL `CHECK` Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html#DDL-CONSTRAINTS-CHECK-CONSTRAINTS)

## Challenges

### Challenge 1: Trace `X-Cache: MISS` Turning into `HIT`

If `GET /api/v1/products/1` is requested twice in a row and then the price is updated via `PUT /api/v1/products/1/price`, what `X-Cache` header value appears on the 1st, 2nd, and 3rd (post-update) calls?

<details>
<summary>Show solution</summary>

- **1st call**: `X-Cache: MISS` (fetched from PostgreSQL and stored in Redis).
- **2nd call**: `X-Cache: HIT` (served directly from Redis in <1 ms).
- **After `PUT /api/v1/products/1/price`**: cache is invalidated (`DEL product:detail:1`), so the **3rd call** returns `X-Cache: MISS` and repopulates Redis with the updated price.

</details>

### Challenge 2: Apply Different Rate Limits per Route Group

How do you configure distinct Gin rate limits: `100 req/min` for catalog reads, and `10 req/min` for flash sale checkouts?

<details>
<summary>Show solution</summary>

```go
catalog := v1.Group("/products")
catalog.Use(middleware.RateLimiter(rdb, 100, time.Minute))
{
	catalog.GET("/:id", productHandler.GetByID)
}

flashSale := v1.Group("/flash-sale")
flashSale.Use(middleware.RateLimiter(rdb, 10, time.Minute))
{
	flashSale.POST("/checkout", flashSaleHandler.Checkout)
}
```

</details>

## Summary

- This case study separates responsibilities cleanly: **PostgreSQL** as durable source of truth, and **Redis** as the ultra-fast layer for catalog caching, sliding-window rate limiting, flash sale stock, and leaderboards.
- Exposing an `X-Cache: HIT/MISS` header makes cache behavior immediately observable during testing.

Next: [Real-World Case Study (Part 2): Anti-Overselling Flash Sale with Lua Scripts, Distributed Locks, and Real-Time Leaderboard](/en/blog/redis-dasar-07-studi-kasus-flash-sale-lua-leaderboard).
