---
title: "Rate Limiting, Pipelining, Transactions, and Atomic Lua Scripts in Redis"
---

# Rate Limiting, Pipelining, Transactions, and Atomic Lua Scripts in Redis

When your backend needs to send many Redis commands at once or perform *read-check-write* logic without race conditions (like API rate limiting or flash sale stock deduction), issuing separate `GET` and `SET` calls from Go leaves race-condition gaps. In this part we master **Pipelining**, **Transactions (`MULTI`/`EXEC`)**, **Atomic Lua Scripts (`redis.NewScript`)**, and build a **Sliding Window API Rate Limiter Middleware** in Gin.

## 1. Cutting Network Latency with Pipelining

Sending 100 Redis commands sequentially pays 100 Network Round-Trip Times (RTT). With **Pipelining**, Go sends the entire batch in **1 TCP round-trip**:

```go
pipe := rdb.Pipeline()
for _, sku := range []string{"SKU-1", "SKU-2", "SKU-3"} {
	pipe.Incr(ctx, "views:"+sku)
	pipe.Expire(ctx, "views:"+sku, 24*time.Hour)
}
if _, err := pipe.Exec(ctx); err != nil {
	log.Printf("pipeline failed: %v", err)
}
```

Note: Pipelining is **not** an atomic transaction (other clients' commands can interleave between pipelined operations).

## 2. Transactions (`MULTI`/`EXEC`) vs Atomic Lua Scripts

In Redis, `MULTI`/`EXEC` executes queued commands sequentially without interruption, but you **cannot inspect the result of command #1 inside an `if` branch to decide command #2** inside a single `MULTI` block.

The industry-standard solution in Redis is a **Lua Script (`EVAL` / `EVALSHA`)**:

- The entire Lua script runs **100% atomically** inside Redis's single-threaded engine (zero race conditions!).
- `go-redis` provides `redis.NewScript(...)`, which automatically uses `EVALSHA` (sending only the script's SHA-1 hash to save bandwidth) and falls back to `EVAL` if the script is not yet cached on the server.

## 3. Production Pattern: Sliding Window Rate Limiter with Lua

Suppose we limit each IP to **60 requests per 60 seconds**. Issuing `INCR` and `EXPIRE` separately risks crashing between the two calls and leaving an immortal key! Using a Lua Script + **Sorted Set (`ZSET`)**, we implement an accurate, atomic **Sliding Window Rate Limiter** in a single Redis call:

```go
package middleware

import (
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
)

// Sliding Window Rate Limiter (100% atomic on the Redis server)
var slidingWindowScript = redis.NewScript(`
local key = KEYS[1]
local now_ms = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]

-- 1. Evict timestamps outside the sliding window
redis.call("ZREMRANGEBYSCORE", key, 0, now_ms - window_ms)

-- 2. Count active requests inside the window
local current = redis.call("ZCARD", key)
if current >= limit then
    return {0, 0}
end

-- 3. Record this request and refresh TTL
redis.call("ZADD", key, now_ms, member)
redis.call("PEXPIRE", key, window_ms)

return {1, limit - current - 1}
`)

func RateLimiter(rdb *redis.Client, limit int, window time.Duration) gin.HandlerFunc {
	return func(c *gin.Context) {
		key := fmt.Sprintf("ratelimit:%s:%s", c.FullPath(), c.ClientIP())
		nowMs := time.Now().UnixMilli()
		windowMs := window.Milliseconds()
		member := fmt.Sprintf("%d-%s", nowMs, uuid.NewString()[:8])

		res, err := slidingWindowScript.Run(
			c.Request.Context(),
			rdb,
			[]string{key},
			nowMs,
			windowMs,
			limit,
			member,
		).Int64Slice()

		if err != nil {
			// Fail-open so a transient Redis hiccup does not take down the entire API
			c.Next()
			return
		}

		allowed, remaining := res[0] == 1, res[1]
		c.Header("X-RateLimit-Limit", strconv.Itoa(limit))
		c.Header("X-RateLimit-Remaining", strconv.FormatInt(remaining, 10))

		if !allowed {
			c.Header("Retry-After", strconv.Itoa(int(window.Seconds())))
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"success": false,
				"message": "too many requests, please try again shortly",
			})
			return
		}

		c.Next()
	}
}
```

## Official Documentation References

- [Redis Pipelining](https://redis.io/docs/latest/develop/use/pipelining/)
- [Redis Scripting with Lua](https://redis.io/docs/latest/develop/interact/programmability/eval-intro/)
- [Redis Pattern: Rate Limiting](https://redis.io/glossary/rate-limiting/)

## Challenges

### Challenge 1: Why Must the `ZADD` Member Be Unique (`nowMs + uuid`)?

What subtle bug occurs in the Sliding Window Rate Limiter above if you use only `nowMs` (millisecond timestamp alone) as the `ZADD` member?

<details>
<summary>Show solution</summary>

Because Sorted Set members are **unique**, if a client sends 2 concurrent requests within the exact same millisecond, `ZADD` with an identical `nowMs` member **overwrites** the existing entry instead of adding a second element, causing `ZCARD` to undercount! Appending a unique suffix (like a short UUID) guarantees every request is tracked as a distinct member.

</details>

### Challenge 2: Fail-Open vs Fail-Closed in Rate Limiters

In the middleware above, we chose **fail-open** (`c.Next()`) on Redis errors. Which endpoints should instead use **fail-closed** (`503 Service Unavailable`) when Redis is unreachable?

<details>
<summary>Show solution</summary>

Use **fail-open** for public read endpoints (product catalog, articles) so UX stays available during transient cache issues, and use **fail-closed** for security- or cost-sensitive endpoints (such as `POST /auth/login`, SMS OTP sending, or flash sale checkout) so attackers cannot exploit a Redis outage for brute-forcing or draining SMS/inventory budgets.

</details>

## Summary

- **Pipelining** batches multiple commands into a single TCP round-trip to cut network latency.
- **Lua Scripts (`redis.NewScript`)** execute `read -> validate -> write` logic 100% atomically inside Redis with zero race conditions.
- Combining a **Sorted Set + Lua Script** produces an accurate, production-ready Sliding Window Rate Limiter in Gin.

Next: [Real-World Case Study (Part 1): E-Commerce Flash Sale Architecture, Product Cache, and Rate Limiter](/en/blog/redis-dasar-06-studi-kasus-katalog-rate-limiter).
