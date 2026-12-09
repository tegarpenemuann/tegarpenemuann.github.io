---
title: "Integrating Redis in Go (go-redis/v9): Cache-Aside, Cache Invalidation, and Cache Stampede"
---

# Integrating Redis in Go (`go-redis/v9`): Cache-Aside, Cache Invalidation, and Cache Stampede

Now that Redis is running cleanly in Docker Compose, let's connect our Go backend using the official client **`github.com/redis/go-redis/v9`**. Beyond basic `Get`/`Set`, we implement the **Cache-Aside** pattern, **Cache Invalidation**, and production defenses against **Cache Stampede** using `singleflight`.

## Setting Up `go-redis/v9` with Connection Pooling

Install `go-redis/v9` and `singleflight`:

```bash
go get github.com/redis/go-redis/v9
go get golang.org/x/sync/singleflight
```

Create `internal/cache/redis.go`. A single `*redis.Client` is **thread-safe** and manages its own connection pool internally (create it once in `main.go` and inject it everywhere):

```go
package cache

import (
	"context"
	"fmt"
	"time"

	"github.com/redis/go-redis/v9"
)

func NewRedisClient(addr, password string, db int) (*redis.Client, error) {
	rdb := redis.NewClient(&redis.Options{
		Addr:         addr,
		Password:     password,
		DB:           db,
		PoolSize:     20,
		MinIdleConns: 5,
		DialTimeout:  5 * time.Second,
		ReadTimeout:  2 * time.Second,
		WriteTimeout: 2 * time.Second,
	})

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := rdb.Ping(ctx).Err(); err != nil {
		return nil, fmt.Errorf("failed to connect to Redis: %w", err)
	}
	return rdb, nil
}
```

## Cache-Aside (Lazy Loading) + Graceful Fallback

Standard **Cache-Aside** flow for `GET /api/v1/products/:id`:

```text
1. Check Redis key "product:detail:<id>"
      |-- HIT  --> return JSON immediately (~0.5 ms)
      |-- MISS --> Query PostgreSQL (~15 ms)
                     --> Store result in Redis with TTL + Jitter
                     --> Return result to client
```

> **Resilience Best Practice**: if Redis experiences a temporary outage, a catalog service should **fall back to PostgreSQL** (log a warning instead of returning `500` to every user!).

## Preventing Cache Stampede with `singleflight` and TTL Jitter

Imagine a viral flash-sale product receiving 2,000 requests per second. At second 300 when its cache TTL expires, **all 2,000 concurrent requests miss Redis simultaneously** and slam PostgreSQL all at once (**Cache Stampede / Thundering Herd**)!

Two proven defenses:

1. **`golang.org/x/sync/singleflight`**: ensures only **1 goroutine** per key queries PostgreSQL while the other 1,999 goroutines wait for and share that single result in memory!
2. **TTL Jitter**: add a small random offset (e.g. 5 minutes + random 0 to 60 seconds) so thousands of catalog keys never expire on the exact same second.

Complete Go implementation:

```go
package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math/rand/v2"
	"time"

	"github.com/redis/go-redis/v9"
	"golang.org/x/sync/singleflight"
)

const notFoundSentinel = "__NOT_FOUND__"

type Product struct {
	ID    int64  `json:"id"`
	SKU   string `json:"sku"`
	Name  string `json:"name"`
	Price int64  `json:"price"`
	Stock int    `json:"stock"`
}

type ProductRepository interface {
	FindByID(ctx context.Context, id int64) (*Product, error)
	UpdatePrice(ctx context.Context, id int64, price int64) (*Product, error)
}

var ErrProductNotFound = errors.New("product not found")

type ProductService struct {
	repo ProductRepository
	rdb  *redis.Client
	sf   singleflight.Group
}

func NewProductService(repo ProductRepository, rdb *redis.Client) *ProductService {
	return &ProductService{repo: repo, rdb: rdb}
}

func productCacheKey(id int64) string {
	return fmt.Sprintf("product:detail:%d", id)
}

func (s *ProductService) GetByID(ctx context.Context, id int64) (*Product, error) {
	key := productCacheKey(id)

	// 1. Check Redis cache
	cached, err := s.rdb.Get(ctx, key).Result()
	if err == nil {
		if cached == notFoundSentinel {
			return nil, ErrProductNotFound // prevents Cache Penetration!
		}
		var p Product
		if unmarshalErr := json.Unmarshal([]byte(cached), &p); unmarshalErr == nil {
			return &p, nil
		}
	} else if !errors.Is(err, redis.Nil) {
		log.Printf("[Cache] Redis error on key=%s, falling back to DB: %v", key, err)
	}

	// 2. Cache miss -> deduplicate DB queries per key using singleflight
	val, err, _ := s.sf.Do(key, func() (any, error) {
		product, dbErr := s.repo.FindByID(ctx, id)
		if errors.Is(dbErr, ErrProductNotFound) {
			// Cache short sentinel (60s) to block repeated invalid-ID floods
			_ = s.rdb.Set(ctx, key, notFoundSentinel, 60*time.Second).Err()
			return nil, ErrProductNotFound
		}
		if dbErr != nil {
			return nil, dbErr
		}

		if bytes, mErr := json.Marshal(product); mErr == nil {
			ttl := 5*time.Minute + time.Duration(rand.IntN(60))*time.Second
			_ = s.rdb.Set(ctx, key, bytes, ttl).Err()
		}
		return product, nil
	})
	if err != nil {
		return nil, err
	}
	return val.(*Product), nil
}

// Cache Invalidation: update DB first, then delete cache key
func (s *ProductService) UpdatePrice(ctx context.Context, id int64, price int64) (*Product, error) {
	updated, err := s.repo.UpdatePrice(ctx, id, price)
	if err != nil {
		return nil, err
	}
	if delErr := s.rdb.Del(ctx, productCacheKey(id)).Err(); delErr != nil {
		log.Printf("[Cache] failed to invalidate key=%s: %v", productCacheKey(id), delErr)
	}
	return updated, nil
}
```

## Official Documentation References

- [`go-redis/v9` Official Documentation](https://redis.uptrace.dev/)
- [Go `golang.org/x/sync/singleflight`](https://pkg.go.dev/golang.org/x/sync/singleflight)

## Challenges

### Challenge 1: Why Update the DB First and Delete Cache Second (Not the Reverse)?

In `UpdatePrice`, why do we call `s.repo.UpdatePrice(...)` first and `s.rdb.Del(...)` second instead of deleting the cache before updating PostgreSQL?

<details>
<summary>Show solution</summary>

If you delete the cache **before** updating the database:
1. Request A deletes the cache key.
2. Before Request A commits to PostgreSQL, Request B hits a cache miss, reads the **old** value from PostgreSQL, and writes it back into Redis.
3. Request A finishes updating PostgreSQL -> Redis now serves stale data until the TTL expires!
Updating the database first and then deleting the cache minimizes this stale-data window.

</details>

### Challenge 2: What Is Cache Penetration and How Does the Code Above Prevent It?

Explain a **Cache Penetration** attack and the purpose of `notFoundSentinel` in `GetByID`.

<details>
<summary>Show solution</summary>

**Cache Penetration** happens when an attacker floods endpoints with non-existent IDs (e.g. `/products/99999999`). Because nothing matches in Redis or PostgreSQL, every single request penetrates straight to PostgreSQL. Caching a short-lived `"__NOT_FOUND__"` sentinel (60s) lets Redis reject repeated requests for fake IDs without touching PostgreSQL.

</details>

## Summary

- One `*redis.Client` in `go-redis/v9` is safe for concurrent goroutines and manages connection pooling automatically.
- Combining **Cache-Aside** + **`singleflight`** + **TTL jitter** + **not-found sentinels** shields PostgreSQL from traffic spikes, Cache Stampedes, and Cache Penetration.
- On writes (`PUT`/`DELETE`), update the database first and then `DEL` the corresponding cache key.

Next: [Rate Limiting, Pipelining, Transactions, and Atomic Lua Scripts in Redis](/en/blog/redis-dasar-05-rate-limiting-pipeline-lua).
