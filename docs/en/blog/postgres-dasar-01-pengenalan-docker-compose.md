---
title: "Getting Started with PostgreSQL: Docker Compose Setup, psql, and Adminer"
---

# Getting Started with PostgreSQL: Docker Compose Setup, `psql`, and Adminer

Most modern backends rely on **PostgreSQL** as their primary source of truth, yet many developers only touch it through an ORM without understanding how indexes, transactions, locking, and tuning work under the hood. In this 8-part zero to hero series, we run **PostgreSQL 16 in Docker Compose**, progressing from schema design, advanced SQL, `EXPLAIN ANALYZE` tuning, and MVCC locking to building a **real-world E-Wallet Double-Entry Ledger, Table Partitioning, Full-Text Search, and PgBouncer Connection Pooling** stack.

## Why Is PostgreSQL the Industry Standard?

- **ACID & MVCC (Multi-Version Concurrency Control)**: readers (`SELECT`) never block writers (`INSERT`/`UPDATE`), and writers never block readers.
- **Rich Data Types & Indexes**: native support for `JSONB`, `UUID`, `ARRAY`, `TIMESTAMPTZ`, Full-Text Search (`tsvector`), and geospatial data (PostGIS) backed by B-Tree, GIN, GiST, and BRIN indexes.
- **Transparent Query Planner**: `EXPLAIN (ANALYZE, BUFFERS)` exposes exact execution time and page reads so you optimize with data instead of guesses.

## Running PostgreSQL 16 and Adminer with Docker Compose

Use the official **`postgres:16-alpine`** image paired with **Adminer** (a lightweight web database GUI on port `8081`) plus automatic bootstrap SQL scripts in `init/`.

Create `docker-compose.yml`:

```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: learn_postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-postgres}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-secret123}
      POSTGRES_DB: ${POSTGRES_DB:-ecommerce}
      TZ: UTC
    ports:
      - "5432:5432"
    volumes:
      - pg_data:/var/lib/postgresql/data
      - ./init:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-postgres} -d ${POSTGRES_DB:-ecommerce}"]
      interval: 5s
      timeout: 5s
      retries: 10

  adminer:
    image: adminer:latest
    container_name: learn_adminer
    restart: unless-stopped
    ports:
      - "8081:8080"
    depends_on:
      postgres:
        condition: service_healthy

volumes:
  pg_data:
```

> **Note on `docker-entrypoint-initdb.d`**: `.sql` scripts inside `./init/` run automatically **only when the `pg_data` volume is initialized for the very first time**.

Start the stack and verify health:

```bash
mkdir -p init
docker compose up -d
docker compose ps
```

Open **Adminer** at `http://localhost:8081` and sign in with System `PostgreSQL`, Server `postgres`, Username `postgres`, Password `secret123`, Database `ecommerce`.

## Mastering `psql` Inside the Container

`psql` is the fastest tool for running experiments and inspecting query plans:

```bash
docker exec -it learn_postgres psql -U postgres -d ecommerce
```

Essential daily `psql` meta-commands:

```text
\l              -- list all databases
\dt             -- list tables in the current schema
\d table_name   -- inspect columns, types, constraints, and indexes
\di             -- list all indexes
\timing on      -- print execution time (ms) after every query
\x auto         -- automatically switch to expanded output for wide rows
\q              -- exit psql
```

Run your first diagnostic query:

```sql
\timing on
SELECT version(), current_database(), current_setting('TimeZone');
```

## Official Documentation References

- [PostgreSQL 16 Official Documentation](https://www.postgresql.org/docs/16/)
- [PostgreSQL `psql` Reference](https://www.postgresql.org/docs/16/app-psql.html)
- [Official `postgres` Docker Image](https://hub.docker.com/_/postgres)

## Challenges

### Challenge 1: Run an Initial Seed Script via `docker-entrypoint-initdb.d`

Create `init/01_hello.sql` defining `app_meta(key TEXT PRIMARY KEY, value TEXT NOT NULL)` and inserting `('env', 'local-docker')`, then reset the volume so the script runs automatically.

<details>
<summary>Show solution</summary>

Create `init/01_hello.sql`:

```sql
CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

INSERT INTO app_meta (key, value) VALUES ('env', 'local-docker')
ON CONFLICT (key) DO NOTHING;
```

Reset the volume and start fresh:

```bash
docker compose down -v
docker compose up -d
docker exec -it learn_postgres psql -U postgres -d ecommerce -c "SELECT * FROM app_meta;"
```

</details>

### Challenge 2: Inspect Active PostgreSQL Connections

Write a query against `pg_stat_activity` listing active connections and their current queries on the current database.

<details>
<summary>Show solution</summary>

```sql
SELECT pid, usename, application_name, state, query
FROM pg_stat_activity
WHERE datname = current_database();
```

</details>

## Summary

- PostgreSQL excels through ACID + MVCC, rich native data types (`JSONB`, `UUID`, `NUMERIC`, `TIMESTAMPTZ`), and an inspectable query planner.
- Docker Compose with `postgres:16-alpine` + `adminer` + `pg_isready` healthcheck provides a fast, reproducible local lab.
- `psql` meta-commands (`\dt`, `\d`, `\timing on`, `\x auto`) speed up daily schema inspection and tuning.

Next: [Relational Schema Design, Modern Data Types (`TIMESTAMPTZ`, `UUID`, `NUMERIC`, `JSONB`), and Constraints](/en/blog/postgres-dasar-02-schema-tipe-data-constraints).
