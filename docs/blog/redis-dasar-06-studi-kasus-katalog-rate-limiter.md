---
title: "Studi Kasus Nyata (Bagian 1): Arsitektur Flash Sale E-Commerce, Product Cache, dan Rate Limiter"
---

# Studi Kasus Nyata (Bagian 1): Arsitektur Flash Sale E-Commerce, Product Cache, dan Rate Limiter

Sekarang kita menyatukan seluruh materi bagian 01 sampai 05 menjadi **studi kasus nyata sistem Flash Sale E-Commerce** berbasis **Go (Gin) + Redis 7 + PostgreSQL** di Docker Compose. Kasus ini menangani tiga masalah klasik di dunia nyata: beban baca katalog yang sangat tinggi, perlindungan API dari spam/bot, serta anti-overselling stok flash sale di bawah ribuan request paralel.

## Arsitektur Sistem Flash Sale E-Commerce

```text
Client / Traffic Lonjakan Flash Sale
        |
        v
[ Gin API Server (:8080) ]
        |
        +--> 1. Rate Limiter Middleware (Redis ZSET + Lua Sliding Window)
        |          -> Blokir bot/spam dengan 429 Too Many Requests
        |
        +--> 2. GET /api/v1/products/:id (Cache-Aside + singleflight)
        |          -> Hit Redis (<1 ms) | Miss -> PostgreSQL -> Set TTL + Jitter
        |
        +--> 3. POST /api/v1/flash-sale/checkout (Lua Script Atomik)
        |          -> Cek user sudah beli (Set) + stok cukup + DECRBY + ZINCRBY leaderboard
        |          -> 0 overselling bahkan di 1.000 request paralel!
        |
        +--> 4. GET /api/v1/leaderboard/top-products (Redis ZSET ZREVRANGE)
                   -> Top produk terlaris real-time dalam O(log N)
```

## Struktur Proyek Studi Kasus

```text
ecommerce-redis-flashsale/
├── cmd/
│   └── api/main.go
├── internal/
│   ├── cache/
│   │   └── redis.go               # Inisialisasi go-redis/v9 pool
│   ├── middleware/
│   │   └── rate_limiter.go        # Sliding Window Rate Limiter (Lua)
│   ├── model/
│   │   └── product.go             # Model Product & FlashSaleOrder
│   ├── repository/
│   │   └── product_repo.go        # Akses PostgreSQL (pgx/database/sql)
│   └── service/
│       ├── catalog_service.go     # Cache-Aside + singleflight + invalidation
│       └── flashsale_service.go   # Lua Anti-Overselling + Distributed Lock + Leaderboard
├── migrations/
│   └── init.sql                   # Schema & seed produk flash sale
├── redis/
│   └── redis.conf                 # Konfigurasi produksi Redis 7
├── Dockerfile
├── docker-compose.yml
└── go.mod
```

Inisialisasi modul Go:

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

## Schema PostgreSQL dan Data Awal (`migrations/init.sql`)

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

## Repository PostgreSQL (`internal/repository/product_repo.go`)

```go
package repository

import (
	"context"
	"database/sql"
	"errors"

	"github.com/username/ecommerce-redis-flashsale/internal/model"
)

var ErrNotFound = errors.New("produk tidak ditemukan")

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

## Catalog Service dengan Cache-Aside & Header `X-Cache`

Di `internal/service/catalog_service.go`, kita menambahkan flag `cacheHit bool` agar endpoint `GET /api/v1/products/:id` dapat mengirim header **`X-Cache: HIT`** atau **`X-Cache: MISS`** sehingga pembaca bisa melihat langsung efek Redis lewat `curl -i`!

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
	return val.(*model.Product), false, nil // MISS (baru dimuat dari PostgreSQL)
}
```

## Referensi Dokumentasi Resmi

- [Gin Middleware Documentation](https://gin-gonic.com/docs/examples/custom-middleware/)
- [PostgreSQL `CHECK` Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html#DDL-CONSTRAINTS-CHECK-CONSTRAINTS)

## Challenge

### Challenge 1: Verifikasi `X-Cache: MISS` Berubah Menjadi `HIT`

Ketika endpoint `GET /api/v1/products/1` dipanggil dua kali berurutan dan lalu harga diperbarui lewat `PUT /api/v1/products/1/price`, apa nilai header `X-Cache` pada panggilan ke-1, ke-2, dan ke-3 (setelah update harga)?

<details>
<summary>Lihat solusi</summary>

- **Panggilan ke-1**: `X-Cache: MISS` (data diambil dari PostgreSQL lalu disimpan ke Redis).
- **Panggilan ke-2**: `X-Cache: HIT` (langsung diambil dari Redis dalam <1 ms).
- **Setelah `PUT /api/v1/products/1/price`**: cache di-invalidasi (`DEL product:detail:1`), sehingga **panggilan ke-3** kembali `X-Cache: MISS` dan mengisi ulang Redis dengan harga terbaru.

</details>

### Challenge 2: Pasang Rate Limiter Berbeda per Grup Endpoint

Bagaimana cara memasang limit berbeda di Gin: `100 req/menit` untuk endpoint baca katalog, tetapi hanya `10 req/menit` untuk endpoint checkout flash sale?

<details>
<summary>Lihat solusi</summary>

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

## Ringkasan

- Studi kasus ini memisahkan peran dengan tegas: **PostgreSQL** sebagai sumber kebenaran permanen, dan **Redis** sebagai lapisan cepat untuk cache katalog, sliding-window rate limiter, stok flash sale, dan leaderboard.
- Header `X-Cache: HIT/MISS` memudahkan pengujian dan observabilitas cache secara instan.

Lanjut ke [Studi Kasus Nyata (Bagian 2): Anti-Overselling Flash Sale dengan Lua Script, Distributed Lock, dan Leaderboard Real-Time](/blog/redis-dasar-07-studi-kasus-flash-sale-lua-leaderboard).
