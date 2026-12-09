---
title: "Real-World Case Study (Part 2): Table Partitioning, Full-Text Search (tsvector), and JSONB Indexing"
---

# Real-World Case Study (Part 2): Table Partitioning, Full-Text Search (`tsvector`), and JSONB Indexing

As applications scale, audit/transaction tables swell to hundreds of millions of rows and `LIKE '%laptop%'` product searches slow to a crawl. In this part we unlock three built-in PostgreSQL 16 power features: **Declarative Table Partitioning**, **Full-Text Search (`tsvector` + GIN)**, and **JSONB Indexing** without prematurely introducing an external search cluster!

## 1. Declarative Range Partitioning for High-Volume Tables

When an `audit_events` table grows to 50 million rows per year, B-Tree indexes balloon in size and deleting old rows with `DELETE` leaves millions of dead tuples for `VACUUM`.

With monthly **Range Partitioning** (`PARTITION BY RANGE (created_at)`):
- Date-bounded queries scan only the matching month's partition (**Partition Pruning**!).
- Purging old data becomes an instant `DROP TABLE audit_events_2025_01` finishing in **< 5 milliseconds** with zero `VACUUM` overhead!

```sql
CREATE TABLE audit_events (
    id          BIGINT GENERATED ALWAYS AS IDENTITY,
    account_id  BIGINT NOT NULL,
    action      TEXT NOT NULL,
    payload     JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (id, created_at) -- partition key must be part of Primary Key!
) PARTITION BY RANGE (created_at);

-- Monthly child partitions
CREATE TABLE audit_events_2026_11 PARTITION OF audit_events
    FOR VALUES FROM ('2026-11-01 00:00:00+00') TO ('2026-12-01 00:00:00+00');

CREATE TABLE audit_events_2026_12 PARTITION OF audit_events
    FOR VALUES FROM ('2026-12-01 00:00:00+00') TO ('2027-01-01 00:00:00+00');

-- Safety-net default partition so out-of-range inserts never fail
CREATE TABLE audit_events_default PARTITION OF audit_events DEFAULT;

-- Indexes on the parent automatically propagate to all partitions!
CREATE INDEX idx_audit_account_created ON audit_events (account_id, created_at DESC);
```

Verify **Partition Pruning** with `EXPLAIN ANALYZE`:

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM audit_events
WHERE account_id = 101
  AND created_at >= '2026-12-01 00:00:00+00'
  AND created_at <  '2026-12-10 00:00:00+00';
```

The `EXPLAIN` output shows PostgreSQL **scanning only `audit_events_2026_12`** and skipping all other partitions!

## 2. Fast Ranked Search with Generated `tsvector` and GIN Index

`WHERE name ILIKE '%gaming mouse%'` cannot use a standard B-Tree index and triggers a full `Seq Scan`! Use PostgreSQL's built-in **Full-Text Search** with a `GENERATED ALWAYS AS ... STORED` column + GIN index:

```sql
ALTER TABLE products
ADD COLUMN search_vec TSVECTOR
GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(category, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(sku, '')), 'C')
) STORED;

CREATE INDEX idx_products_search_vec ON products USING GIN (search_vec);
```

Query with built-in **relevance ranking (`ts_rank`)**:

```sql
SELECT
    id,
    name,
    category,
    price,
    ts_rank(search_vec, websearch_to_tsquery('simple', 'laptop pro')) AS relevance
FROM products
WHERE search_vec @@ websearch_to_tsquery('simple', 'laptop pro')
  AND deleted_at IS NULL
ORDER BY relevance DESC, price ASC
LIMIT 20;
```

`websearch_to_tsquery` safely accepts raw user input (supporting quoted phrases `"laptop pro"` and exclusions `-used`) without raising syntax errors!

## 3. Flexible Queries and Indexing on `JSONB`

Store category-specific attributes (RAM/CPU for laptops, size/color for apparel) in `attributes JSONB` backed by a compact **`jsonb_path_ops` GIN Index** optimized for `@>` containment lookups:

```sql
CREATE INDEX idx_products_attrs_gin
ON products USING GIN (attributes jsonb_path_ops);

-- Find all black laptops with 16GB RAM
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, name, price
FROM products
WHERE attributes @> '{"color": "black", "ram_gb": 16}'::jsonb;
```

## Official Documentation References

- [PostgreSQL Table Partitioning](https://www.postgresql.org/docs/16/ddl-partitioning.html)
- [PostgreSQL Full Text Search](https://www.postgresql.org/docs/16/textsearch.html)
- [PostgreSQL JSONB Indexing](https://www.postgresql.org/docs/16/datatype-json.html#JSON-INDEXING)

## Challenges

### Challenge 1: Archive an Old Partition Without Blocking Traffic

How can you detach `audit_events_2026_11` from the parent table for archiving without dropping its data immediately or locking active queries?

<details>
<summary>Show solution</summary>

```sql
ALTER TABLE audit_events DETACH PARTITION audit_events_2026_11 CONCURRENTLY;
```

`DETACH PARTITION ... CONCURRENTLY` turns the partition into a standalone table without blocking queries on `audit_events`. You can then dump it with `pg_dump -t audit_events_2026_11` and safely run `DROP TABLE audit_events_2026_11`.

</details>

### Challenge 2: Default GIN vs `jsonb_path_ops`

When should you pick `USING GIN (attributes jsonb_path_ops)` over default `USING GIN (attributes)`?

<details>
<summary>Show solution</summary>

- **`jsonb_path_ops`**: 20-50% smaller on disk and faster for `@>` containment queries, but **only** supports `@>` (plus `@?`/`@@`).
- **Default GIN (`jsonb_ops`)**: supports key-existence operators (`?`, `?|`, `?&`) in addition to `@>`.

</details>

## Summary

- **Declarative Range Partitioning** keeps date-range queries fast via *partition pruning* and makes retention cleanup as instant as `DROP TABLE`.
- Generated **`tsvector` + GIN Index + `websearch_to_tsquery`** delivers ranked full-text search far faster than `ILIKE '%...%'`.
- **`JSONB` + GIN (`jsonb_path_ops`)** blends schema flexibility with indexed relational query performance.

Next: [Backup & Restore (`pg_dump`), Connection Pooling (PgBouncer), Monitoring, and Production Tuning in Docker](/en/blog/postgres-dasar-08-backup-pgbouncer-tuning-produksi).
