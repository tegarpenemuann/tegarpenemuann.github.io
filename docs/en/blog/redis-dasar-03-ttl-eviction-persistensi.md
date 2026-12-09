---
title: "TTL, Eviction Policies (LRU/LFU), and RDB vs AOF Persistence"
---

# TTL, Eviction Policies (LRU/LFU), and RDB vs AOF Persistence

Because Redis stores data in finite, volatile RAM, two questions must be answered before going to production: **what happens when Redis runs out of memory?** and **does data survive a container restart?** In this part we cover TTLs, Eviction Policies, and RDB vs AOF persistence.

## Managing Key Lifetimes with TTL

Every cached entry should have a **TTL (Time-To-Live)** so stale data expires automatically:

```text
SET catalog:featured '[{"id":1}]' EX 600   # expires in 600 seconds
EXPIRE session:user:42 3600                # attach TTL to an existing key
TTL session:user:42                        # remaining seconds (-1 = no TTL, -2 = missing)
PERSIST session:user:42                    # remove TTL so key never expires
```

Watch out: calling `SET key newValue` without `EX` or `KEEPTTL` **clears the existing TTL**! Pass `KEEPTTL` whenever updating a value while preserving its expiration:

```text
SET session:user:42 '{"role":"admin"}' KEEPTTL
```

## `maxmemory` and Eviction Policies

Always configure `maxmemory` so Redis never gets terminated by the Linux OOM Killer. Once memory reaches `maxmemory`, Redis enforces the configured **Eviction Policy**:

| Policy | Behavior When RAM Is Full | Best For |
|---|---|---|
| `noeviction` (default) | Rejects new write commands with an `OOM` error | Critical state (queues, locks, flash sale stock) that must never disappear silently |
| `allkeys-lru` | Evicts the Least Recently Used keys across all keys | General-purpose caching (product catalogs, pages) |
| `allkeys-lfu` | Evicts the Least Frequently Used keys across all keys | Skewed access workloads (hot popular items vs rarely viewed items) |
| `volatile-lru` | Evicts only keys that have a TTL set, using LRU | Mixed workloads combining expiring caches + non-expiring keys in one instance |

Production architecture tip: at scale, **separate your Cache Redis instance (`allkeys-lru`)** from your **State/Lock/Queue Redis instance (`noeviction`)** so a traffic spike in cached pages can never evict an active distributed lock or flash sale stock counter!

## Persistence: RDB Snapshots vs AOF (Append-Only File)

Redis offers two disk persistence options so data survives restarts:

1. **RDB (Redis Database Snapshot)**:
   - Saves a compact point-in-time binary snapshot (`dump.rdb`) periodically (for example, every 5 minutes if >= 10 changes occurred).
   - **Pros**: tiny files, easy backups, very fast startup/recovery.
   - **Cons**: you can lose the last few minutes of writes if the server crashes between snapshots.
2. **AOF (Append-Only File)**:
   - Logs every write command (`SET`, `INCR`, `HSET`, etc.) to `appendonly.aof`.
   - With `appendfsync everysec` (recommended default), worst-case data loss on crash is **1 second**!
   - **Pros**: much stronger durability.
   - **Cons**: larger files than RDB (Redis automatically compacts them via background AOF rewrites).

In modern Redis 7+ production setups, enabling **Hybrid Persistence (RDB + AOF)** with `aof-use-rdb-preamble yes` gives you 1-second AOF durability alongside fast RDB-speed restarts!

## Custom `redis.conf` in Docker Compose

Create `redis/redis.conf`:

```text
# Basic auth
requirepass secret123

# Memory limit and eviction strategy
maxmemory 256mb
maxmemory-policy allkeys-lru

# Hybrid Persistence (RDB + AOF)
save 900 1
save 300 10
appendonly yes
appendfsync everysec
aof-use-rdb-preamble yes

# Slow query logging (> 10ms)
slowlog-log-slower-than 10000
slowlog-max-len 128
```

Mount it in `docker-compose.yml`:

```yaml
services:
  redis:
    image: redis:7-alpine
    container_name: learn_redis
    command: ["redis-server", "/usr/local/etc/redis/redis.conf"]
    ports:
      - "6379:6379"
    volumes:
      - ./redis/redis.conf:/usr/local/etc/redis/redis.conf:ro
      - redis_data:/data
```

## Official Documentation References

- [Redis Key Eviction Policies](https://redis.io/docs/latest/develop/reference/eviction/)
- [Redis Persistence (RDB & AOF)](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/)
- [Redis Configuration File Reference](https://redis.io/docs/latest/operate/oss_and_stack/management/config/)

## Challenges

### Challenge 1: Verify AOF Durability Across a Container Restart

Store a permanent key `config:maintenance "off"`, run `docker compose restart redis`, confirm the key survives, and list the persistence files inside `/data`.

<details>
<summary>Show solution</summary>

```bash
docker exec -it learn_redis redis-cli -a secret123 SET config:maintenance "off"
docker compose restart redis
docker exec -it learn_redis redis-cli -a secret123 GET config:maintenance
docker exec -it learn_redis ls -la /data
```

`"off"` remains intact and `/data` contains `appendonlydir/` (Redis 7 multi-part AOF directory) alongside `dump.rdb`.

</details>

### Challenge 2: Pick an Eviction Policy for Mixed Data

If you only have a single Redis instance holding both **persistent app config (no TTL)** and **product caches (5-minute TTL)**, which eviction policy is safest?

<details>
<summary>Show solution</summary>

Use **`volatile-lru`** (or `volatile-lfu`), because `volatile-*` policies only evict keys that have an explicit TTL (the product cache) and never touch persistent keys without a TTL.

</details>

## Summary

- Always attach TTLs to cached data, and use `KEEPTTL` when updating values without resetting expiration.
- Configure `maxmemory` and match your eviction policy to the workload (`allkeys-lru`/`allkeys-lfu` for caches, `noeviction` for critical state/locks).
- Hybrid **RDB + AOF (`appendfsync everysec`)** delivers the best balance of durability and fast recovery.

Next: [Integrating Redis in Go (`go-redis/v9`): Cache-Aside, Cache Invalidation, and Cache Stampede](/en/blog/redis-dasar-04-go-redis-caching-pattern).
