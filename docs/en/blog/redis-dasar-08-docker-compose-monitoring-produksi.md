---
title: "Running the Full Stack in Docker Compose, Benchmarking, Monitoring, and Production Best Practices"
---

# Running the Full Stack in Docker Compose, Benchmarking, Monitoring, and Production Best Practices

In the final part of this **Redis Zero to Hero** series, we package our entire **E-Commerce Flash Sale** case study (**Go API + PostgreSQL + Redis 7 + RedisInsight**) into one `docker-compose.yml`, stress-test anti-overselling under concurrent requests, and review benchmarking, monitoring (`SLOWLOG`, `MEMORY`), and production best practices.

## Full-Stack `docker-compose.yml`

```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: flashsale_postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${DB_USER:-app}
      POSTGRES_PASSWORD: ${DB_PASS:-secret123}
      POSTGRES_DB: ${DB_NAME:-flashsale}
    volumes:
      - pg_data:/var/lib/postgresql/data
      - ./migrations/init.sql:/docker-entrypoint-initdb.d/init.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER:-app} -d ${DB_NAME:-flashsale}"]
      interval: 5s
      timeout: 5s
      retries: 10

  redis:
    image: redis:7-alpine
    container_name: flashsale_redis
    restart: unless-stopped
    command: ["redis-server", "/usr/local/etc/redis/redis.conf"]
    ports:
      - "6379:6379"
    volumes:
      - ./redis/redis.conf:/usr/local/etc/redis/redis.conf:ro
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "-a", "${REDIS_PASSWORD:-secret123}", "ping"]
      interval: 5s
      timeout: 5s
      retries: 10

  redisinsight:
    image: redis/redisinsight:latest
    container_name: flashsale_redisinsight
    restart: unless-stopped
    ports:
      - "5540:5540"
    depends_on:
      redis:
        condition: service_healthy

  api:
    build: .
    container_name: flashsale_api
    restart: unless-stopped
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    environment:
      DATABASE_URL: postgres://${DB_USER:-app}:${DB_PASS:-secret123}@postgres:5432/${DB_NAME:-flashsale}?sslmode=disable
      REDIS_ADDR: redis:6379
      REDIS_PASSWORD: ${REDIS_PASSWORD:-secret123}
    ports:
      - "8080:8080"

volumes:
  pg_data:
  redis_data:
```

Launch the entire stack:

```bash
docker compose up -d --build
docker compose ps
```

## Stress-Testing Anti-Overselling Under Concurrent Requests

Initial stock for `LAPTOP-PRO-14` is exactly **10 units**. Let's fire 30 distinct buyers in parallel at the same instant:

```bash
for i in $(seq 1 30); do
  curl -s -o /dev/null -w "user-${i}: HTTP %{http_code}\n" \
    -X POST http://localhost:8080/api/v1/flash-sale/checkout \
    -H "Content-Type: application/json" \
    -d "{\"user_id\":\"user-${i}\",\"sku\":\"LAPTOP-PRO-14\",\"quantity\":1}" &
done
wait
```

Guaranteed outcome:
- Exactly **10** buyers receive `HTTP 201` (stock reserved).
- Exactly **20** buyers receive `HTTP 409` (`flash sale item is out of stock`).
- `GET flashsale:stock:LAPTOP-PRO-14` in Redis equals `0` (never negative!).
- `GET http://localhost:8080/api/v1/leaderboard/top-products` immediately shows `LAPTOP-PRO-14` with `sold: 10`.

## Monitoring and Performance Diagnostics

Built-in Redis diagnostics every backend engineer should know:

```bash
# 1. Inspect slow commands (slowlog)
docker exec -it flashsale_redis redis-cli -a secret123 SLOWLOG GET 10

# 2. Scan for oversized keys (Big Keys) without long blocking pauses
docker exec -it flashsale_redis redis-cli -a secret123 --bigkeys

# 3. Check exact memory usage of a specific key (in bytes)
docker exec -it flashsale_redis redis-cli -a secret123 MEMORY USAGE leaderboard:products:sold

# 4. Measure latency and benchmark throughput
docker exec -it flashsale_redis redis-cli -a secret123 --latency
docker exec -it flashsale_redis redis-benchmark -a secret123 -t set,get -n 100000 -q
```

## Production Best Practices for Redis

1. **NEVER Run `KEYS *` in Production**: `KEYS *` scans the entire keyspace in one blocking `O(N)` call that can freeze your entire application for critical seconds! Always iterate incrementally with **`SCAN 0 MATCH product:* COUNT 100`**.
2. **Avoid Big Keys and Hot Keys**: never stuff 1 million elements into a single Hash/List or store 10 MB blobs in one String; shard large collections or keep binary files in Object Storage (S3/MinIO).
3. **Isolate Cache vs Critical State Instances**: run cache instances with `allkeys-lru` separately from lock/stock instances (`noeviction`) so cache churn never evicts critical business state.
4. **High Availability (Sentinel & Cluster)**:
   - **Redis Sentinel**: automatic failover for Primary + Replica topologies.
   - **Redis Cluster**: automatic horizontal sharding across multiple nodes when RAM or throughput exceeds a single machine.
5. **Network Security**: never expose port `6379` to the public internet; restrict access to a private VPC/Docker network, enable **TLS**, and create least-privilege per-service users with **Redis ACLs**.

## Official Documentation References

- [Redis Benchmarks](https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/benchmarks/)
- [Redis High Availability with Sentinel](https://redis.io/docs/latest/operate/oss_and_stack/management/sentinel/)
- [Redis Cluster Specification](https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/)
- [Redis Security & ACLs](https://redis.io/docs/latest/operate/oss_and_stack/management/security/acl/)

## Challenges

### Challenge 1: Replace `KEYS product:*` with Safe `SCAN`

Write Go code using `rdb.Scan(...)` to iterate all keys matching `product:detail:*` without blocking Redis.

<details>
<summary>Show solution</summary>

```go
var cursor uint64
var matched []string
for {
	keys, nextCursor, err := rdb.Scan(ctx, cursor, "product:detail:*", 100).Result()
	if err != nil {
		return err
	}
	matched = append(matched, keys...)
	cursor = nextCursor
	if cursor == 0 {
		break
	}
}
```

</details>

### Challenge 2: Inspect `SLOWLOG` and `evicted_keys`

Run `redis-cli` commands to check whether any keys are being evicted due to memory pressure (`evicted_keys`) and display the last 5 slow queries.

<details>
<summary>Show solution</summary>

```bash
docker exec -it flashsale_redis redis-cli -a secret123 INFO stats
docker exec -it flashsale_redis redis-cli -a secret123 SLOWLOG GET 5
```

Inspect the `evicted_keys` counter in `INFO stats`. If it rises steadily on a state/session instance, increase `maxmemory` or split cache traffic onto a dedicated Redis instance.

</details>

## Summary

- The entire **Go API + PostgreSQL + Redis 7 + RedisInsight** stack launches cleanly from one `docker-compose.yml` with `service_healthy` checks.
- Firing 30 parallel buyers against 10 units proves our Redis Lua Script eliminates overselling completely while updating the live leaderboard.
- In production, always replace `KEYS *` with `SCAN`, monitor `SLOWLOG` and `--bigkeys`, adopt Redis Sentinel/Cluster for HA, and lock down access with private networking, TLS, and ACLs.
