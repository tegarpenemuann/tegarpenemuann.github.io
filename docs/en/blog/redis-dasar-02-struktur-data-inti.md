---
title: "Core Redis Data Structures: String, Hash, List, Set, and Sorted Set (ZSET)"
---

# Core Redis Data Structures: String, Hash, List, Set, and Sorted Set (ZSET)

The most common mistake beginners make with Redis is storing **everything** as plain JSON strings, missing out on specialized data structures that save memory and perform complex atomic operations directly on the server. In this part we cover the 5 core production data types and key naming conventions.

## Key Naming Conventions

Use colons (`:`) in a `<domain>:<entity>:<id>:<subkey>` format so keys stay organized in RedisInsight and easy to match:

- `product:detail:101`
- `session:user:42`
- `flashsale:stock:SKU-LAPTOP`
- `leaderboard:products:daily`

## 1. String (Caching, Counters, OTPs, Distributed Locks)

Redis Strings hold text, JSON, integers/floats, or binary payloads up to 512 MB. Numeric commands `INCR` and `DECR` are **100% atomic**:

```text
# Cache product JSON for 5 minutes
SET product:detail:101 '{"id":101,"name":"Mechanical Keyboard","price":750000}' EX 300

# Atomic counters (safe under thousands of concurrent requests!)
SET flashsale:stock:SKU-1 100
DECR flashsale:stock:SKU-1
INCRBY page:views:home 1

# Set only if key does not exist (NX) -> Distributed Lock foundation!
SET lock:order:999 "worker-1" NX PX 10000
```

## 2. Hash (Objects, Profiles, Shopping Carts)

A **Hash** stores `field -> value` pairs inside a single key (like a map or struct). Its key advantage: you can read or update **one field** without serializing or deserializing an entire JSON blob!

```text
HSET cart:user:42 SKU-LAPTOP 1 SKU-MOUSE 2
HINCRBY cart:user:42 SKU-MOUSE 1
HGET cart:user:42 SKU-MOUSE
HGETALL cart:user:42
HDEL cart:user:42 SKU-LAPTOP
```

## 3. List (Lightweight Queues & Recent Activity Feeds)

A **List** is an insertion-ordered linked list. Great for simple job queues (`LPUSH` + `BRPOP`) or keeping the latest 50 user activities (`LPUSH` + `LTRIM`):

```text
# Push latest activity and cap list length to 50 items
LPUSH activity:user:42 "Checkout ORD-101" "Updated avatar" "Logged in from Jakarta"
LTRIM activity:user:42 0 49
LRANGE activity:user:42 0 9
```

## 4. Set (Unique Items, Tags, Flash Sale Buyer Deduplication)

A **Set** stores an unordered collection of **unique** strings with `O(1)` membership lookups:

```text
# Track users who already bought a flash sale item (1 account = 1 unit)
SADD flashsale:buyers:SKU-1 "user:42" "user:88"
SISMEMBER flashsale:buyers:SKU-1 "user:42"   # 1 (already purchased)
SISMEMBER flashsale:buyers:SKU-1 "user:99"   # 0 (not yet purchased)
SCARD flashsale:buyers:SKU-1                 # total unique buyers
```

## 5. Sorted Set / ZSET (Leaderboards & Sliding Window Rate Limiters)

A **Sorted Set (`ZSET`)** is a unique Set where every member has a floating-point **score**, kept automatically sorted in `O(log N)` time:

```text
# Track sales per product for a real-time top-sellers leaderboard
ZINCRBY leaderboard:products 1 "SKU-LAPTOP"
ZINCRBY leaderboard:products 3 "SKU-KEYBOARD"
ZINCRBY leaderboard:products 2 "SKU-MOUSE"

# Fetch Top 3 best-selling products with scores (highest first)
ZREVRANGE leaderboard:products 0 2 WITHSCORES

# Check 0-based rank of a specific product
ZREVRANK leaderboard:products "SKU-MOUSE"
```

## Choosing the Right Data Structure

| Data Structure | Key Commands | Real-World Use Cases |
|---|---|---|
| **String** | `SET EX`, `INCR`, `SET NX PX` | HTML/JSON cache, OTPs, counters, locks |
| **Hash** | `HSET`, `HINCRBY`, `HGETALL` | Shopping carts, session metadata |
| **List** | `LPUSH`, `LTRIM`, `BRPOP` | Recent activity feeds, simple queues |
| **Set** | `SADD`, `SISMEMBER`, `SINTER` | Flash sale buyer deduplication, online users |
| **Sorted Set** | `ZADD`, `ZINCRBY`, `ZREVRANGE` | Product/game leaderboards, sliding window rate limiters |

## Official Documentation References

- [Redis Data Types Overview](https://redis.io/docs/latest/develop/data-types/)
- [Redis Commands Reference](https://redis.io/docs/latest/commands/)

## Challenges

### Challenge 1: Build a Top-Selling Products Leaderboard

Use `ZINCRBY` to record `5` sales for `SKU-A`, `12` for `SKU-B`, and `8` for `SKU-C` in `leaderboard:daily`, then retrieve the Top 2 products along with their sales counts.

<details>
<summary>Show solution</summary>

```text
ZINCRBY leaderboard:daily 5 "SKU-A"
ZINCRBY leaderboard:daily 12 "SKU-B"
ZINCRBY leaderboard:daily 8 "SKU-C"
ZREVRANGE leaderboard:daily 0 1 WITHSCORES
```

This returns `SKU-B` (`12`) in first place and `SKU-C` (`8`) in second place.

</details>

### Challenge 2: Enforce 1 Promo Item per User Using a Set

How can you atomically check and record whether `user:77` is allowed to claim a promo item in `promo:buyers:1` using just **one** Set command?

<details>
<summary>Show solution</summary>

```text
SADD promo:buyers:1 "user:77"
```

`SADD` returns `1` if the member was newly added (user has not claimed yet), and `0` if the member already existed (user already claimed the promo).

</details>

## Summary

- Picking the right Redis data type reduces memory footprint and avoids unnecessary network round-trips.
- Use **String** for caches and counters, **Hash** for partial object updates, **Set** for `O(1)` uniqueness checks, and **Sorted Set** for leaderboards and sliding windows.

Next: [TTL, Eviction Policies (LRU/LFU), and RDB vs AOF Persistence](/en/blog/redis-dasar-03-ttl-eviction-persistensi).
