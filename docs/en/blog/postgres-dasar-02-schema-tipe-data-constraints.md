---
title: "Relational Schema Design, Modern Data Types (TIMESTAMPTZ, UUID, NUMERIC, JSONB), and Constraints"
---

# Relational Schema Design, Modern Data Types (`TIMESTAMPTZ`, `UUID`, `NUMERIC`, `JSONB`), and Constraints

The most expensive production data bugs often begin with sloppy table definitions: storing money in `FLOAT` (causing rounding drift), using `INT` for primary keys (overflowing at 2 billion), or relying solely on application checks without database constraints. In this part we design a rock-solid E-Commerce & Wallet schema using modern PostgreSQL data types.

## Golden Rules for PostgreSQL Data Types

| Use Case | Avoid | Use in PostgreSQL | Why |
|---|---|---|---|
| Primary Keys / IDs | `INT` (`SERIAL`) | `BIGINT GENERATED ALWAYS AS IDENTITY` or `UUID` | `BIGINT` scales to 9 quintillion rows; `UUID` avoids exposing sequential IDs in URLs |
| Money / Balances / Prices | `FLOAT` / `DOUBLE` | **`NUMERIC(18, 2)`** or `BIGINT` (minor units/cents) | Exact decimal precision with zero floating-point drift (`0.1 + 0.2 != 0.3`) |
| Dates & Timestamps | `TIMESTAMP` (without TZ) | **`TIMESTAMPTZ`** (`TIMESTAMP WITH TIME ZONE`) | Stored canonically in UTC, preventing timezone bugs across servers and clients |
| Strings / Text | Legacy `VARCHAR(255)` | **`TEXT`** + `CHECK (char_length(col) <= ...)` | Identical performance in PostgreSQL, and `CHECK` limits can be changed without table rewrites |
| Flexible metadata | `JSON` (raw text) | **`JSONB`** | Stored in decomposed binary format and **indexable with GIN** |

## Designing an E-Commerce & Wallet Schema with Constraints

Treat PostgreSQL as your **final line of defense for data integrity** using `PRIMARY KEY`, `FOREIGN KEY`, `UNIQUE`, `NOT NULL`, and `CHECK`:

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto; -- provides gen_random_uuid()

CREATE TABLE users (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    public_id   UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    name        TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
    email       TEXT NOT NULL UNIQUE CHECK (email = lower(email)),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE wallets (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
    currency    CHAR(3) NOT NULL DEFAULT 'IDR',
    balance     NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
    version     BIGINT NOT NULL DEFAULT 1,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE products (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sku         TEXT NOT NULL UNIQUE,
    name        TEXT NOT NULL,
    category    TEXT NOT NULL,
    price       NUMERIC(18, 2) NOT NULL CHECK (price > 0),
    stock       INT NOT NULL CHECK (stock >= 0),
    attributes  JSONB NOT NULL DEFAULT '{}'::jsonb,
    deleted_at  TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE orders (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_code  TEXT NOT NULL UNIQUE,
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status      TEXT NOT NULL CHECK (status IN ('PENDING', 'PAID', 'SHIPPED', 'CANCELLED')),
    total_price NUMERIC(18, 2) NOT NULL CHECK (total_price >= 0),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE order_items (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id    BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id  BIGINT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    quantity    INT NOT NULL CHECK (quantity > 0),
    unit_price  NUMERIC(18, 2) NOT NULL CHECK (unit_price > 0)
);
```

Key production-grade details in this schema:

1. **`ON DELETE RESTRICT` on `wallets` and `orders`**: prevents accidentally deleting a user who has financial history!
2. **`CHECK (balance >= 0)`**: database-level safety net ensuring balances can never go negative even if an app bug slips through.
3. **Snapshotting `unit_price` on `order_items`**: future price changes in `products` never corrupt historical invoices!

## Official Documentation References

- [PostgreSQL Data Types](https://www.postgresql.org/docs/16/datatype.html)
- [PostgreSQL Constraints](https://www.postgresql.org/docs/16/ddl-constraints.html)
- [PostgreSQL JSON Types (`json` vs `jsonb`)](https://www.postgresql.org/docs/16/datatype-json.html)

## Challenges

### Challenge 1: Test the `CHECK (balance >= 0)` Safety Net in `psql`

Insert a user and a wallet starting at `100000.00`, then attempt `UPDATE wallets SET balance = balance - 150000.00` and inspect PostgreSQL's response.

<details>
<summary>Show solution</summary>

```sql
INSERT INTO users (name, email) VALUES ('Budi Santoso', 'budi@example.com');
INSERT INTO wallets (user_id, balance) VALUES (1, 100000.00);

-- Automatically rejected by PostgreSQL!
UPDATE wallets SET balance = balance - 150000.00 WHERE user_id = 1;
```

PostgreSQL aborts with `new row for relation "wallets" violates check constraint "wallets_balance_check"`, keeping the balance safely at `100000.00`.

</details>

### Challenge 2: Why Add `CHECK (email = lower(email))`?

What duplicate-account bug does `CHECK (email = lower(email))` prevent when paired with `UNIQUE`?

<details>
<summary>Show solution</summary>

PostgreSQL `UNIQUE` constraints on `TEXT` are case-sensitive (`Budi@example.com` and `budi@example.com` are treated as distinct!). Enforcing lowercase values with `CHECK (email = lower(email))` blocks duplicate registrations differing only by letter casing (another option is a unique expression index: `CREATE UNIQUE INDEX ON users (lower(email))`).

</details>

## Summary

- Choose `BIGINT`/`UUID` for IDs, `NUMERIC(18,2)` for currency, `TIMESTAMPTZ` for timestamps, `TEXT` for strings, and `JSONB` for semi-structured attributes.
- Enforce invariants directly in PostgreSQL using `FOREIGN KEY`, `UNIQUE`, and `CHECK` constraints.

Next: [Advanced Queries: JOINs, Aggregations, CTEs (`WITH`), and Window Functions](/en/blog/postgres-dasar-03-query-join-cte-window-function).
