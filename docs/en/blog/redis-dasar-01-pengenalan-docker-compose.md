---
title: "Getting Started with Redis: In-Memory Data Store, Architecture, and Docker Compose Setup"
---

# Getting Started with Redis: In-Memory Data Store, Architecture, and Docker Compose Setup

When application traffic spikes, relational databases like PostgreSQL or MySQL quickly become a bottleneck due to expensive disk I/O and row locks. In this 8-part zero to hero series, we learn **Redis** running on **Docker Compose**, going from core data structures, TTL, persistence, and Go integration (`go-redis/v9`) to building a **real-world E-Commerce Flash Sale case study** (Product Catalog Cache + `singleflight`, API Rate Limiter, Anti-Overselling with atomic Lua Scripts, and a Real-Time Leaderboard).

## What Is Redis and Why Is It So Fast?

**Redis (Remote Dictionary Server)** is an open-source **in-memory data structure store** commonly used as a cache, session store, rate limiter, distributed lock, leaderboard engine, and lightweight message broker.

Why can Redis handle **100,000+ operations per second** with sub-millisecond latency?

1. **Stored in RAM (In-Memory)**: RAM reads and writes are orders of magnitude faster than SSD/HDD disk I/O.
2. **Single-Threaded Event Loop + I/O Multiplexing**: commands execute sequentially on a single main thread, eliminating thread lock contention and context-switching overhead while guaranteeing every single command is atomic.
3. **Rich Server-Side Data Structures**: far beyond basic key-value strings, Redis natively supports Hashes, Lists, Sets, Sorted Sets, Streams, and server-side Lua scripts.

When to use Redis vs PostgreSQL:

| Use Case | PostgreSQL | Redis |
|---|---|---|
| Primary source of truth & relational joins | Ideal | Not recommended as sole primary DB |
| High-read product catalog / page cache | Slow under thousands of RPS | Ideal (sub-ms) |
| Rate limiter, OTP TTL, flash sale stock counter, leaderboards | Heavy row-lock contention | Ideal (atomic & fast) |

## Running Redis and RedisInsight with Docker Compose

Use the official `redis:7-alpine` image paired with **RedisInsight** (the official web GUI from Redis to browse keys, inspect memory usage, and run commands interactively).

Create `docker-compose.yml`:

```yaml
services:
  redis:
    image: redis:7-alpine
    container_name: learn_redis
    restart: unless-stopped
    command: >
      redis-server
      --requirepass ${REDIS_PASSWORD:-secret123}
      --appendonly yes
      --maxmemory 256mb
      --maxmemory-policy allkeys-lru
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "-a", "${REDIS_PASSWORD:-secret123}", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

  redisinsight:
    image: redis/redisinsight:latest
    container_name: learn_redisinsight
    restart: unless-stopped
    ports:
      - "5540:5540"
    depends_on:
      redis:
        condition: service_healthy
    volumes:
      - redisinsight_data:/data

volumes:
  redis_data:
  redisinsight_data:
```

Start the stack and verify it is `healthy`:

```bash
docker compose up -d
docker compose ps
```

Open **RedisInsight** at `http://localhost:5540`, then add a database connection using host `redis` (the Docker service name), port `6379`, and password `secret123`.

## Essential `redis-cli` Commands

Open an interactive `redis-cli` session inside the container:

```bash
docker exec -it learn_redis redis-cli -a secret123
```

Run your first commands:

```text
127.0.0.1:6379> PING
PONG
127.0.0.1:6379> SET app:greeting "Hello Redis!" EX 60
OK
127.0.0.1:6379> GET app:greeting
"Hello Redis!"
127.0.0.1:6379> TTL app:greeting
(integer) 54
127.0.0.1:6379> INFO memory
```

Key diagnostic commands:

- `PING`: checks server liveness.
- `INFO memory` / `INFO stats`: inspects RAM usage, `keyspace_hits`, and `keyspace_misses`.
- `DBSIZE`: returns the total number of keys in the current database.
- `MONITOR`: streams every incoming command in real time (local debugging only; **never leave running in production** as it severely degrades throughput!).

## Official Documentation References

- [Redis Official Documentation](https://redis.io/docs/latest/)
- [Redis Official Docker Image](https://hub.docker.com/_/redis)
- [RedisInsight Documentation](https://redis.io/docs/latest/operate/redisinsight/)

## Challenges

### Challenge 1: Test an Expiring Key via `redis-cli`

Store the key `otp:user:42` with value `"849201"` expiring automatically in `30` seconds, then inspect the remaining lifetime with `TTL`.

<details>
<summary>Show solution</summary>

```text
SET otp:user:42 "849201" EX 30
GET otp:user:42
TTL otp:user:42
```

After 30 seconds, `GET otp:user:42` returns `(nil)` and `TTL otp:user:42` returns `-2` (key no longer exists).

</details>

### Challenge 2: Compute Cache Hit Ratio from `INFO stats`

Run a single host command to inspect `keyspace_hits` and `keyspace_misses` without entering interactive mode.

<details>
<summary>Show solution</summary>

```bash
docker exec -it learn_redis redis-cli -a secret123 INFO stats
```

Locate `keyspace_hits` and `keyspace_misses`. Cache hit ratio is `hits / (hits + misses) * 100%`; healthy caching layers typically aim above 85%.

</details>

## Summary

- Redis is a sub-millisecond in-memory data store that complements (rather than replaces) relational databases.
- Docker Compose runs `redis:7-alpine` (with authentication, AOF, and a memory cap) alongside **RedisInsight** on port `5540`.
- `PING`, `SET ... EX`, `TTL`, `DBSIZE`, and `INFO` are your daily toolkit when working with Redis.

Next: [Core Redis Data Structures: String, Hash, List, Set, and Sorted Set (ZSET)](/en/blog/redis-dasar-02-struktur-data-inti).
