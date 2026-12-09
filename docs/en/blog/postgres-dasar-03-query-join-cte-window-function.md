---
title: "Advanced Queries: JOINs, Aggregations, CTEs (WITH), and Window Functions"
---

# Advanced Queries: JOINs, Aggregations, CTEs (`WITH`), and Window Functions

Developers often pull thousands of rows into Go or Node.js just to loop manually for rankings, running totals, or per-category reports. PostgreSQL computes all of these far faster and with much less memory using **JOINs**, **CTEs (`WITH`)**, and **Window Functions** in a single expressive query!

## 1. Understanding `INNER JOIN` vs `LEFT JOIN`

- **`INNER JOIN`**: returns only rows matching in both tables (e.g. users who have placed at least one order).
- **`LEFT JOIN`**: preserves every row from the left table even when no match exists on the right (e.g. all users and their order counts, including `0`!).

```sql
SELECT
    u.id,
    u.name,
    COUNT(o.id) AS total_orders,
    COALESCE(SUM(o.total_price), 0) AS total_spent
FROM users u
LEFT JOIN orders o
    ON o.user_id = u.id
    AND o.status = 'PAID'
GROUP BY u.id, u.name
ORDER BY total_spent DESC;
```

> **Classic `LEFT JOIN` pitfall**: place right-table filters (`o.status = 'PAID'`) inside **`ON`**, not `WHERE`! Putting `WHERE o.status = 'PAID'` discards all `NULL` non-matching rows and silently turns your `LEFT JOIN` into an `INNER JOIN`!

## 2. Structuring Complex Queries with CTEs (`WITH`)

A **Common Table Expression (CTE)** breaks complex analytical queries into named, readable stages:

```sql
WITH paid_revenue AS (
    SELECT
        p.id AS product_id,
        p.category,
        p.name AS product_name,
        SUM(oi.quantity) AS units_sold,
        SUM(oi.quantity * oi.unit_price) AS gross_revenue
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN products p ON p.id = oi.product_id
    WHERE o.status = 'PAID'
    GROUP BY p.id, p.category, p.name
)
SELECT
    category,
    product_name,
    units_sold,
    gross_revenue
FROM paid_revenue
WHERE gross_revenue >= 1000000
ORDER BY gross_revenue DESC;
```

## 3. Window Functions (`ROW_NUMBER`, `RANK`, Running Totals)

Unlike `GROUP BY`, which **collapses** multiple rows into one, a **Window Function (`OVER (...)`)** computes aggregates or rankings **while preserving every individual row**!

### Case A: Top 3 Best-Selling Products per Category

```sql
WITH product_sales AS (
    SELECT
        p.category,
        p.name,
        SUM(oi.quantity) AS total_qty
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN products p ON p.id = oi.product_id
    WHERE o.status = 'PAID'
    GROUP BY p.category, p.name
),
ranked AS (
    SELECT
        category,
        name,
        total_qty,
        DENSE_RANK() OVER (
            PARTITION BY category
            ORDER BY total_qty DESC
        ) AS rank_in_category
    FROM product_sales
)
SELECT category, rank_in_category, name, total_qty
FROM ranked
WHERE rank_in_category <= 3
ORDER BY category, rank_in_category;
```

### Case B: Running Cumulative Spend per User

```sql
SELECT
    id,
    user_id,
    created_at,
    total_price,
    SUM(total_price) OVER (
        PARTITION BY user_id
        ORDER BY created_at, id
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS cumulative_spent
FROM orders
WHERE status = 'PAID';
```

## 4. `LATERAL JOIN` for "Latest 1 Order per User"

```sql
SELECT u.id, u.name, last_order.order_code, last_order.created_at
FROM users u
LEFT JOIN LATERAL (
    SELECT o.order_code, o.created_at
    FROM orders o
    WHERE o.user_id = u.id
    ORDER BY o.created_at DESC
    LIMIT 1
) last_order ON TRUE;
```

## Official Documentation References

- [PostgreSQL `WITH` Queries (CTEs)](https://www.postgresql.org/docs/16/queries-with.html)
- [PostgreSQL Window Functions Tutorial](https://www.postgresql.org/docs/16/tutorial-window.html)
- [PostgreSQL `LATERAL` Subqueries](https://www.postgresql.org/docs/16/queries-table-expressions.html#QUERIES-LATERAL)

## Challenges

### Challenge 1: Fix the `LEFT JOIN` Bug That Drops Users with Zero Orders

Fix this query so users who have never placed a paid order still appear with `total_orders = 0`:

```sql
SELECT u.name, COUNT(o.id) AS total_orders
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.status = 'PAID'
GROUP BY u.id, u.name;
```

<details>
<summary>Show solution</summary>

Move `o.status = 'PAID'` from `WHERE` into the `ON` clause:

```sql
SELECT u.name, COUNT(o.id) AS total_orders
FROM users u
LEFT JOIN orders o
    ON o.user_id = u.id
    AND o.status = 'PAID'
GROUP BY u.id, u.name;
```

</details>

### Challenge 2: Compare `ROW_NUMBER()`, `RANK()`, and `DENSE_RANK()`

Given three products with sales of `100`, `100`, and `80`, what ranks do `ROW_NUMBER()`, `RANK()`, and `DENSE_RANK()` assign?

<details>
<summary>Show solution</summary>

- `ROW_NUMBER()`: `1, 2, 3` (always strictly unique even on ties).
- `RANK()`: `1, 1, 3` (skips rank `2` after a tie).
- `DENSE_RANK()`: `1, 1, 2` (no gaps in ranking numbers after ties).

</details>

## Summary

- Place right-table filter predicates inside `ON` on a `LEFT JOIN` so unmatched left rows are preserved.
- Use **CTEs (`WITH`)** to decompose complex reporting queries into clear, maintainable steps.
- **Window Functions** (`DENSE_RANK`, `ROW_NUMBER`, `SUM() OVER (...)`) handle top-N per group and running totals directly in PostgreSQL.

Next: [Indexing and Query Optimization: B-Tree, Composite, Partial, GIN, and `EXPLAIN ANALYZE`](/en/blog/postgres-dasar-04-indexing-explain-analyze).
