---
title: "Real-World Case Study (Part 2): Anti-Overselling Flash Sale with Lua Scripts, Distributed Locks, and Real-Time Leaderboard"
---

# Real-World Case Study (Part 2): Anti-Overselling Flash Sale with Lua Scripts, Distributed Locks, and Real-Time Leaderboard

During a real flash sale, 500 buyers click **Buy Now** in the exact same millisecond for just 10 promotional laptops. Running naive `SELECT stock` followed by `UPDATE` causes **overselling** (negative stock or 25 confirmed orders for only 10 units!). In this part we solve that **100% atomically** using a **Redis Lua Script**, add a safe **Distributed Lock (`SET NX PX`)** pattern, and serve a **Real-Time Best-Sellers Leaderboard**.

## 1. Anti-Overselling Lua Script (`internal/service/flashsale_service.go`)

A single Lua Script execution bundles 5 critical steps into **one atomic operation** inside Redis:

1. Check if `user_id` already purchased this SKU (`SISMEMBER`).
2. Check if the SKU's stock exists in Redis and is `>= qty`.
3. Deduct stock atomically (`DECRBY`).
4. Record `user_id` in the buyers Set (`SADD`).
5. Increment the product's sales count in the **Leaderboard ZSET** (`ZINCRBY`).

```go
package service

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
	"github.com/username/ecommerce-redis-flashsale/internal/repository"
)

var (
	ErrOutOfStock     = errors.New("flash sale item is out of stock")
	ErrAlreadyBought  = errors.New("account has already purchased this flash sale item")
	ErrStockNotLoaded = errors.New("flash sale stock has not been initialized")
)

const leaderboardKey = "leaderboard:products:sold"

// Return codes:
//  1  = stock reserved successfully
// -1  = user already purchased
// -2  = insufficient stock
// -3  = stock key not initialized
var reserveStockScript = redis.NewScript(`
local stockKey = KEYS[1]
local buyersKey = KEYS[2]
local leaderboardKey = KEYS[3]

local userId = ARGV[1]
local sku = ARGV[2]
local qty = tonumber(ARGV[3])

if redis.call("SISMEMBER", buyersKey, userId) == 1 then
    return -1
end

local stockStr = redis.call("GET", stockKey)
if not stockStr then
    return -3
end

local stock = tonumber(stockStr)
if stock < qty then
    return -2
end

redis.call("DECRBY", stockKey, qty)
redis.call("SADD", buyersKey, userId)
redis.call("ZINCRBY", leaderboardKey, qty, sku)
return 1
`)

// Atomic compensating rollback if PostgreSQL order insert fails
var rollbackStockScript = redis.NewScript(`
local stockKey = KEYS[1]
local buyersKey = KEYS[2]
local leaderboardKey = KEYS[3]

local userId = ARGV[1]
local sku = ARGV[2]
local qty = tonumber(ARGV[3])

redis.call("INCRBY", stockKey, qty)
redis.call("SREM", buyersKey, userId)
redis.call("ZINCRBY", leaderboardKey, -qty, sku)
return 1
`)

type FlashSaleService struct {
	rdb  *redis.Client
	repo *repository.ProductRepo
}

func NewFlashSaleService(rdb *redis.Client, repo *repository.ProductRepo) *FlashSaleService {
	return &FlashSaleService{rdb: rdb, repo: repo}
}

// WarmupStock loads initial stock from PostgreSQL into Redis before the flash sale begins
func (s *FlashSaleService) WarmupStock(ctx context.Context) error {
	products, err := s.repo.ListAll(ctx)
	if err != nil {
		return err
	}
	pipe := s.rdb.Pipeline()
	for _, p := range products {
		pipe.Set(ctx, "flashsale:stock:"+p.SKU, p.Stock, 24*time.Hour)
	}
	_, err = pipe.Exec(ctx)
	return err
}

func (s *FlashSaleService) Checkout(ctx context.Context, userID, sku string, qty int) (string, error) {
	stockKey := "flashsale:stock:" + sku
	buyersKey := "flashsale:buyers:" + sku

	code, err := reserveStockScript.Run(
		ctx,
		s.rdb,
		[]string{stockKey, buyersKey, leaderboardKey},
		userID, sku, qty,
	).Int()
	if err != nil {
		return "", err
	}

	switch code {
	case -1:
		return "", ErrAlreadyBought
	case -2:
		return "", ErrOutOfStock
	case -3:
		return "", ErrStockNotLoaded
	}

	orderCode := "FS-" + uuid.NewString()[:8]
	if err := s.repo.InsertOrder(ctx, orderCode, userID, sku, qty); err != nil {
		// Compensation: restore stock & remove buyer from Set if DB write fails!
		_ = rollbackStockScript.Run(
			ctx,
			s.rdb,
			[]string{stockKey, buyersKey, leaderboardKey},
			userID, sku, qty,
		).Err()
		return "", fmt.Errorf("failed to persist order to DB: %w", err)
	}

	return orderCode, nil
}
```

## 2. Real-Time Top-Selling Products Leaderboard (`ZREVRANGE`)

Because the Lua Script updates `ZINCRBY leaderboard:products:sold qty sku` on every successful checkout, querying the Top 10 products takes a single `O(log N)` call in under 1 millisecond:

```go
type LeaderboardItem struct {
	Rank int     `json:"rank"`
	SKU  string  `json:"sku"`
	Sold float64 `json:"sold"`
}

func (s *FlashSaleService) TopProducts(ctx context.Context, limit int64) ([]LeaderboardItem, error) {
	results, err := s.rdb.ZRevRangeWithScores(ctx, leaderboardKey, 0, limit-1).Result()
	if err != nil {
		return nil, err
	}
	items := make([]LeaderboardItem, 0, len(results))
	for i, z := range results {
		items = append(items, LeaderboardItem{
			Rank: i + 1,
			SKU:  fmt.Sprintf("%v", z.Member),
			Sold: z.Score,
		})
	}
	return items, nil
}
```

## 3. Safe Distributed Lock Pattern (`SET NX PX` + Lua Unlock)

For periodic background tasks across multiple server replicas (such as a payment reconciliation cron that must not run concurrently on two containers), use a **Distributed Lock** with a unique owner token and **Lua Unlock** (ensuring Worker A can never accidentally delete a lock already re-acquired by Worker B after TTL expiration):

```go
var unlockScript = redis.NewScript(`
if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("DEL", KEYS[1])
end
return 0
`)

func AcquireLock(ctx context.Context, rdb *redis.Client, key string, ttl time.Duration) (string, bool, error) {
	token := uuid.NewString()
	ok, err := rdb.SetNX(ctx, key, token, ttl).Result()
	return token, ok, err
}

func ReleaseLock(ctx context.Context, rdb *redis.Client, key, token string) error {
	return unlockScript.Run(ctx, rdb, []string{key}, token).Err()
}
```

## 4. Wiring Endpoints in `cmd/api/main.go`

```go
r.GET("/api/v1/products/:id", middleware.RateLimiter(rdb, 100, time.Minute), func(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid id"})
		return
	}
	product, hit, err := catalogSvc.GetProduct(c.Request.Context(), id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	if hit {
		c.Header("X-Cache", "HIT")
	} else {
		c.Header("X-Cache", "MISS")
	}
	c.JSON(http.StatusOK, gin.H{"data": product})
})

r.POST("/api/v1/flash-sale/checkout", middleware.RateLimiter(rdb, 20, time.Minute), func(c *gin.Context) {
	var req struct {
		UserID string `json:"user_id" binding:"required"`
		SKU    string `json:"sku" binding:"required"`
		Qty    int    `json:"quantity" binding:"required,min=1,max=1"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	orderCode, err := flashSaleSvc.Checkout(c.Request.Context(), req.UserID, req.SKU, req.Qty)
	if err != nil {
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"order_code": orderCode, "status": "RESERVED"})
})

r.GET("/api/v1/leaderboard/top-products", func(c *gin.Context) {
	items, err := flashSaleSvc.TopProducts(c.Request.Context(), 10)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": items})
})
```

## Official Documentation References

- [Distributed Locks with Redis](https://redis.io/docs/latest/develop/use/patterns/distributed-locks/)
- [Redis Sorted Sets (`ZREVRANGE` & `ZINCRBY`)](https://redis.io/docs/latest/develop/data-types/sorted-sets/)

## Challenges

### Challenge 1: Why Must `ReleaseLock` Use a Lua Script Instead of Plain `rdb.Del(ctx, key)`?

Describe the race condition that happens if Worker A simply calls `DEL lock:job` when its job completes.

<details>
<summary>Show solution</summary>

Suppose the lock has a 10-second TTL:
1. Worker A acquires the lock, but its job stalls and takes 12 seconds.
2. At second 10, the TTL expires and Worker B legitimately acquires a new lock.
3. At second 12, Worker A finishes and calls `DEL lock:job` -> Worker A accidentally **deletes Worker B's active lock**, letting Worker C enter concurrently!
Checking `GET KEYS[1] == ARGV[1]` atomically inside Lua ensures Worker A only deletes the lock if it still owns the exact token.

</details>

### Challenge 2: Scaling Order Persistence Asynchronously Under 10,000 RPS

At 10,000 checkouts/second, writing synchronously to PostgreSQL via `repo.InsertOrder` can still saturate database connections. How can you decouple that step after the Redis Lua Script succeeds?

<details>
<summary>Show solution</summary>

Once the Redis Lua Script returns `1`, the API publishes a `flashsale.order_reserved` event to **RabbitMQ** (or **Redis Streams**) and immediately returns `202 Accepted` to the buyer. Background workers then consume and batch-insert orders into PostgreSQL at a sustainable rate.

</details>

## Summary

- A single **Lua Script** combines repeat-buyer checks (`SISMEMBER`), stock validation, stock deduction (`DECRBY`), and leaderboard updates (`ZINCRBY`) atomically with zero overselling.
- Compensating rollback (`rollbackStockScript`) keeps Redis and PostgreSQL consistent whenever a DB write fails.
- Safe **Distributed Locks** always pair `SET NX PX` with a unique owner token and an atomic **Lua Unlock**.

Next: [Running the Full Stack in Docker Compose, Benchmarking, Monitoring, and Production Best Practices](/en/blog/redis-dasar-08-docker-compose-monitoring-produksi).
