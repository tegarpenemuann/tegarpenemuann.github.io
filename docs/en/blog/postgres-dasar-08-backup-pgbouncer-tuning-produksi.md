---
title: "Backup & Restore (pg_dump), Connection Pooling (PgBouncer), Monitoring, and Production Tuning in Docker"
---

# Backup & Restore (`pg_dump`), Connection Pooling (PgBouncer), Monitoring, and Production Tuning in Docker

In the final part of this **PostgreSQL Zero to Hero** series, we harden our **Docker Compose** stack with a custom `postgresql.conf`, **`pg_stat_statements`** to catch slow queries, **PgBouncer** for high-concurrency connection pooling, and verified **Backup & Restore (`pg_dump` / `pg_restore`)** workflows.

## 1. Why Put PgBouncer in Front of PostgreSQL?

Every PostgreSQL client connection spawns its own OS backend process (consuming ~5-10 MB RAM plus CPU scheduling overhead). Running 20 microservice replicas with 50 connections each (`1,000` total connections) degrades PostgreSQL throughput due to context switching!

With **PgBouncer (`POOL_MODE=transaction`)**:
- Thousands of application connections terminate cleanly at lightweight PgBouncer.
- PgBouncer multiplexes them onto just **20-50 real backend connections** into PostgreSQL!

## 2. Custom `postgresql.conf` (`config/postgresql.conf`)

```text
# Allow connections from other containers on the Docker network
listen_addresses = '*'
max_connections = 100

# Memory tuning (baseline for a 2GB RAM container/VM)
shared_buffers = 512MB
effective_cache_size = 1536MB
work_mem = 8MB
maintenance_work_mem = 128MB

# WAL & Checkpoints
wal_buffers = 16MB
checkpoint_completion_target = 0.9

# Slow query logging (> 200ms) and pg_stat_statements
shared_preload_libraries = 'pg_stat_statements'
log_min_duration_statement = 200
```

## 3. Production-Style `docker-compose.yml` (PostgreSQL 16 + PgBouncer + Adminer)

```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: prod_postgres
    restart: unless-stopped
    command: ["postgres", "-c", "config_file=/etc/postgresql/postgresql.conf"]
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-postgres}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-secret123}
      POSTGRES_DB: ${POSTGRES_DB:-ecommerce}
      TZ: UTC
    ports:
      - "5432:5432"
    volumes:
      - pg_data:/var/lib/postgresql/data
      - ./config/postgresql.conf:/etc/postgresql/postgresql.conf:ro
      - ./init:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-postgres} -d ${POSTGRES_DB:-ecommerce}"]
      interval: 5s
      timeout: 5s
      retries: 10

  pgbouncer:
    image: edoburu/pgbouncer:latest
    container_name: prod_pgbouncer
    restart: unless-stopped
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      DB_HOST: postgres
      DB_PORT: 5432
      DB_USER: ${POSTGRES_USER:-postgres}
      DB_PASSWORD: ${POSTGRES_PASSWORD:-secret123}
      DB_NAME: ${POSTGRES_DB:-ecommerce}
      POOL_MODE: transaction
      MAX_CLIENT_CONN: 1000
      DEFAULT_POOL_SIZE: 25
      AUTH_TYPE: scram-sha-256
    ports:
      - "6432:5432"

  adminer:
    image: adminer:latest
    container_name: prod_adminer
    restart: unless-stopped
    ports:
      - "8081:8080"
    depends_on:
      postgres:
        condition: service_healthy

volumes:
  pg_data:
```

Backend services now connect to **`pgbouncer:6432`** (or `localhost:6432` from the host)!

## 4. Reliable Backups and Restores with `pg_dump` & `pg_restore`

Prefer the compressed custom format (`-Fc`) for smaller backups and parallel restores (`-j 4`):

```bash
# Dump the ecommerce database into a compressed host archive
mkdir -p backups
docker exec prod_postgres pg_dump -U postgres -Fc ecommerce > backups/ecommerce_$(date +%Y%m%d_%H%M).dump

# Test restoring into a fresh database (untested backups are not backups!)
docker exec -it prod_postgres createdb -U postgres ecommerce_restore_test
docker exec -i prod_postgres pg_restore -U postgres -d ecommerce_restore_test --no-owner < backups/ecommerce_20261209_1400.dump
```

For near-zero RPO in production, combine base backups with continuous **WAL Archiving (PITR / Point-In-Time Recovery)** using **pgBackRest** or **WAL-G**.

## 5. Monitoring Slow Queries and Unused Indexes

Enable `pg_stat_statements` once per database:

```sql
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

-- 1. Top 10 queries consuming the most cumulative DB time
SELECT
    calls,
    round(mean_exec_time::NUMERIC, 2) AS avg_ms,
    round(total_exec_time::NUMERIC, 2) AS total_ms,
    left(query, 80) AS query_sample
FROM pg_stat_statements
ORDER BY total_exec_time DESC
LIMIT 10;

-- 2. Find large unused indexes (candidates for DROP INDEX CONCURRENTLY)
SELECT
    relname AS table_name,
    indexrelname AS index_name,
    idx_scan,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size
FROM pg_stat_user_indexes
WHERE idx_scan = 0
ORDER BY pg_relation_size(indexrelid) DESC;

-- 3. Check table Buffer Cache Hit Ratio (production target >= 99%)
SELECT
    round(100.0 * sum(heap_blks_hit) / NULLIF(sum(heap_blks_hit + heap_blks_read), 0), 2) AS cache_hit_pct
FROM pg_statio_user_tables;
```

## Official Documentation References

- [PostgreSQL Backup and Restore (`pg_dump` / `pg_restore`)](https://www.postgresql.org/docs/16/backup.html)
- [PostgreSQL `pg_stat_statements` Documentation](https://www.postgresql.org/docs/16/pgstatstatements.html)
- [PgBouncer Configuration Reference](https://www.pgbouncer.org/config.html)
- [PostgreSQL Routine Vacuuming](https://www.postgresql.org/docs/16/routine-vacuuming.html)

## Challenges

### Challenge 1: Verify Connectivity Through PgBouncer on Port `6432`

Bring up the stack with `docker compose up -d`, connect through PgBouncer, and verify a query returns cleanly.

<details>
<summary>Show solution</summary>

```bash
docker compose up -d
docker exec -it prod_postgres psql "postgres://postgres:secret123@pgbouncer:5432/ecommerce" -c "SELECT current_database(), now();"
```

</details>

### Challenge 2: Why Do Prepared Statements Need Special Care in PgBouncer `transaction` Mode?

Explain what breaks with named prepared statements under `POOL_MODE=transaction` and how modern PgBouncer or `pgx` resolves it.

<details>
<summary>Show solution</summary>

In `transaction` mode, a client's second transaction may be routed to a different backend PostgreSQL connection than the first, so a prepared statement registered on connection #1 does not exist on connection #2. Use PgBouncer 1.21+ (`max_prepared_statements > 0`) or enable simple protocol (`QueryExecModeSimpleProtocol` in `pgx/v5`).

</details>

## Summary

- **PgBouncer (`POOL_MODE=transaction`)** lets thousands of app connections share a small, fast pool of PostgreSQL backend processes.
- Take compressed `pg_dump -Fc` backups and regularly verify `pg_restore` into a clean test database.
- Track **`pg_stat_statements`**, **`pg_stat_user_indexes`**, **Cache Hit Ratio (>= 99%)**, and healthy **autovacuum** activity to keep PostgreSQL fast in production.
