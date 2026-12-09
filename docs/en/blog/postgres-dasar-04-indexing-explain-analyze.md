---
title: "Indexing and Query Optimization: B-Tree, Composite, Partial, GIN, and EXPLAIN ANALYZE"
---

# Indexing and Query Optimization: B-Tree, Composite, Partial, GIN, and `EXPLAIN ANALYZE`

A query that feels instantaneous on 100 rows on your laptop can take **10 seconds and peg CPU at 100%** once a production table reaches millions of rows! In this part we seed **200,000 synthetic rows** directly inside Docker PostgreSQL using `generate_series`, read **`EXPLAIN (ANALYZE, BUFFERS)`**, and pick the right index types (B-Tree, Composite, Partial, Covering, and GIN).

## 1. Generating 200,000 Benchmark Rows in `psql`

Populate `orders_bench` with 200,000 randomized rows in about 1 second:

```sql
CREATE TABLE orders_bench (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     INT NOT NULL,
    status      TEXT NOT NULL,
    total_price NUMERIC(18, 2) NOT NULL,
    metadata    JSONB NOT NULL DEFAULT '{}'::jsonb,
    deleted_at  TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL
);

INSERT INTO orders_bench (user_id, status, total_price, metadata, deleted_at, created_at)
SELECT
    (random() * 5000)::INT + 1,
    (ARRAY['PENDING', 'PAID', 'SHIPPED', 'CANCELLED'])[floor(random() * 4 + 1)],
    round((random() * 2000000 + 50000)::NUMERIC, 2),
    jsonb_build_object('channel', (ARRAY['web', 'android', 'ios'])[floor(random() * 3 + 1)]),
    CASE WHEN random() < 0.05 THEN NOW() ELSE NULL END,
    NOW() - (random() * INTERVAL '180 days')
FROM generate_series(1, 200000);

ANALYZE orders_bench;
```

## 2. Reading `EXPLAIN (ANALYZE, BUFFERS)` Before and After Indexing

Run a query fetching the latest 20 paid orders for `user_id = 42`:

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, total_price, created_at
FROM orders_bench
WHERE user_id = 42 AND status = 'PAID'
ORDER BY created_at DESC
LIMIT 20;
```

Without an index, PostgreSQL performs a **`Seq Scan on orders_bench`** (scanning all 200,000 rows, reading thousands of buffers, taking tens of milliseconds!).

Now add a well-ordered **Composite Index**:

```sql
CREATE INDEX idx_orders_bench_user_status_created
ON orders_bench (user_id, status, created_at DESC);
```

Re-run `EXPLAIN (ANALYZE, BUFFERS)` on the exact same query! The plan flips to an **`Index Scan`** completing in **under 0.2 milliseconds** (>100x faster!).

## 3. Core Rules for PostgreSQL Index Design

1. **Composite Index Column Order (Equality First, Range/Sort Last)**:
   - In `(user_id, status, created_at DESC)`, put `=` filter columns (`user_id`, `status`) first, followed by range/sort columns (`created_at DESC`).
   - An index on `(a, b, c)` accelerates `WHERE a = ?` and `WHERE a = ? AND b = ?`, but **not** `WHERE b = ?` alone!
2. **Partial Indexes (Shrink Index Size by up to 90%)**:
   - When 95% of queries target active rows (`deleted_at IS NULL`) or only `PENDING` orders:
   ```sql
   CREATE INDEX idx_orders_pending
   ON orders_bench (created_at DESC)
   WHERE status = 'PENDING' AND deleted_at IS NULL;
   ```
3. **Covering Indexes (`INCLUDE`) for `Index Only Scan`**:
   - Attach frequently selected non-key columns via `INCLUDE` so PostgreSQL avoids heap table lookups:
   ```sql
   CREATE INDEX idx_orders_user_covering
   ON orders_bench (user_id, created_at DESC)
   INCLUDE (total_price, status);
   ```
4. **GIN Indexes for `JSONB` and Arrays**:
   ```sql
   CREATE INDEX idx_orders_metadata_gin ON orders_bench USING GIN (metadata);

   -- Fast containment query using @>
   EXPLAIN (ANALYZE, BUFFERS)
   SELECT count(*) FROM orders_bench WHERE metadata @> '{"channel": "android"}';
   ```
5. **Avoid Wrapping Indexed Columns in Functions**:
   - `WHERE EXTRACT(YEAR FROM created_at) = 2026` **defeats the index**! Rewrite as a sargable range: `WHERE created_at >= '2026-01-01' AND created_at < '2027-01-01'`.
6. **Build Production Indexes Without Locking Writes**:
   - On live traffic tables, always use **`CREATE INDEX CONCURRENTLY ...`** so `INSERT`/`UPDATE` statements are never blocked!

## Official Documentation References

- [PostgreSQL Indexes Documentation](https://www.postgresql.org/docs/16/indexes.html)
- [Using `EXPLAIN` in PostgreSQL](https://www.postgresql.org/docs/16/using-explain.html)
- [Building Indexes Concurrently](https://www.postgresql.org/docs/16/sql-createindex.html#SQL-CREATEINDEX-CONCURRENTLY)

## Challenges

### Challenge 1: Make a Non-Sargable Query Index-Friendly

This query cannot use an index on `created_at`. Rewrite it so PostgreSQL performs a B-Tree Index Range Scan:

```sql
SELECT COUNT(*) FROM orders_bench WHERE DATE(created_at) = '2026-12-09';
```

<details>
<summary>Show solution</summary>

```sql
SELECT COUNT(*)
FROM orders_bench
WHERE created_at >= '2026-12-09 00:00:00+00'
  AND created_at <  '2026-12-10 00:00:00+00';
```

Removing the `DATE(...)` wrapper around `created_at` lets the planner execute an `Index Range Scan`.

</details>

### Challenge 2: Why Shouldn't You Index Every Column?

Explain the hidden cost of adding 12 different indexes onto a write-heavy transactions table.

<details>
<summary>Show solution</summary>

Every `INSERT`, `UPDATE`, or `DELETE` must maintain **every** index attached to the table (*write amplification*), slowing down writes, increasing WAL/VACUUM pressure, and wasting `shared_buffers` RAM on rarely used indexes.

</details>

## Summary

- Always validate optimizations with **`EXPLAIN (ANALYZE, BUFFERS)`** rather than guessing.
- Master Composite Index ordering (`=` first, range/`ORDER BY` last), **Partial Indexes**, **Covering Indexes (`INCLUDE`)**, and **GIN Indexes** for `JSONB`.
- Use **`CREATE INDEX CONCURRENTLY`** in production and avoid wrapping indexed columns in functions inside `WHERE`.

Next: [ACID Transactions, MVCC, Isolation Levels, and Locking (`SELECT FOR UPDATE`)](/en/blog/postgres-dasar-05-transaksi-isolation-locking).
