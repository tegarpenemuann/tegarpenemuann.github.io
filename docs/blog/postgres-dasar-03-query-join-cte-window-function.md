---
title: "Query Lanjutan: JOIN, Agregasi, CTE (WITH), dan Window Functions"
---

# Query Lanjutan: JOIN, Agregasi, CTE (`WITH`), dan Window Functions

Sering kali developer menarik ribuan baris data ke aplikasi Go/Node.js lalu melakukan looping manual untuk menghitung ranking, total berjalan (*running total*), atau laporan per kategori. Padahal PostgreSQL dapat mengerjakannya jauh lebih cepat dan hemat memori memakai **JOIN**, **CTE (`WITH`)**, dan **Window Functions** dalam satu query bersih!

## 1. Memahami `INNER JOIN` vs `LEFT JOIN`

- **`INNER JOIN`**: hanya mengembalikan baris yang punya pasangan di kedua tabel (misal daftar user yang **pernah** bertransaksi).
- **`LEFT JOIN`**: mengembalikan seluruh baris dari tabel kiri walau tidak punya pasangan di tabel kanan (misal seluruh user beserta jumlah order-nya, termasuk user dengan `0` order!).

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

> **Jebakan klasik `LEFT JOIN`**: taruh filter tabel kanan (`o.status = 'PAID'`) di dalam klausa **`ON`**, bukan di `WHERE`! Jika ditaruh di `WHERE o.status = 'PAID'`, seluruh baris `NULL` akan terbuang dan `LEFT JOIN` diam-diam berubah menjadi `INNER JOIN`!

## 2. Menyusun Query Kompleks dengan CTE (`WITH`)

**Common Table Expression (CTE)** memecah query analitik panjang menjadi langkah-langkah bernama yang mudah dibaca dan dirawat:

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

## 3. Window Functions (`ROW_NUMBER`, `RANK`, Running Total)

Berbeda dari `GROUP BY` yang **menggabungkan** banyak baris menjadi satu, **Window Function (`OVER (...)`)** menghitung agregasi/peringkat **tanpa menghilangkan detail setiap baris**!

### Kasus A: Top 3 Produk Terlaris di Setiap Kategori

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

### Kasus B: Menghitung Running Balance (Saldo Berjalan) per Transaksi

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

## 4. `LATERAL JOIN` untuk Mengambil "1 Transaksi Terakhir per User"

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

## Referensi Dokumentasi Resmi

- [PostgreSQL `WITH` Queries (CTEs)](https://www.postgresql.org/docs/16/queries-with.html)
- [PostgreSQL Window Functions Tutorial](https://www.postgresql.org/docs/16/tutorial-window.html)
- [PostgreSQL `LATERAL` Subqueries](https://www.postgresql.org/docs/16/queries-table-expressions.html#QUERIES-LATERAL)

## Challenge

### Challenge 1: Perbaiki Bug `LEFT JOIN` yang Menghilangkan User Tanpa Order

Perbaiki query berikut agar user yang belum pernah belanja tetap muncul dengan `total_orders = 0`:

```sql
SELECT u.name, COUNT(o.id) AS total_orders
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.status = 'PAID'
GROUP BY u.id, u.name;
```

<details>
<summary>Lihat solusi</summary>

Pindahkan `o.status = 'PAID'` dari `WHERE` ke klausa `ON`:

```sql
SELECT u.name, COUNT(o.id) AS total_orders
FROM users u
LEFT JOIN orders o
    ON o.user_id = u.id
    AND o.status = 'PAID'
GROUP BY u.id, u.name;
```

</details>

### Challenge 2: Bedakan `ROW_NUMBER()`, `RANK()`, dan `DENSE_RANK()`

Jika tiga produk memiliki penjualan `100`, `100`, dan `80`, angka peringkat apa yang dihasilkan oleh `ROW_NUMBER()`, `RANK()`, dan `DENSE_RANK()`?

<details>
<summary>Lihat solusi</summary>

- `ROW_NUMBER()`: `1, 2, 3` (selalu unik walau nilai seri).
- `RANK()`: `1, 1, 3` (melompati angka `2` setelah seri).
- `DENSE_RANK()`: `1, 1, 2` (tidak melompati angka peringkat setelah seri).

</details>

## Ringkasan

- Taruh kondisi filter tabel kanan pada `LEFT JOIN` di dalam klausa `ON` agar baris yang tidak punya pasangan tidak terbuang.
- Gunakan **CTE (`WITH`)** untuk memecah query bisnis kompleks menjadi tahapan logis yang mudah dibaca.
- **Window Functions** (`DENSE_RANK`, `ROW_NUMBER`, `SUM() OVER (...)`) menyelesaikan ranking per kategori dan running total langsung di database dengan sangat efisien.

Lanjut ke [Indexing dan Query Optimization: B-Tree, Composite, Partial, GIN, dan `EXPLAIN ANALYZE`](/blog/postgres-dasar-04-indexing-explain-analyze).
