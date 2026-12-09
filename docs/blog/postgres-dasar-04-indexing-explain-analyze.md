---
title: "Indexing dan Query Optimization: B-Tree, Composite, Partial, GIN, dan EXPLAIN ANALYZE"
---

# Indexing dan Query Optimization: B-Tree, Composite, Partial, GIN, dan `EXPLAIN ANALYZE`

Query yang terasa instan pada 100 baris data di laptop bisa berubah menjadi **10 detik dan membuat CPU 100%** begitu tabel mencapai jutaan baris di produksi! Di bagian ini kita menyuntikkan **200.000 baris dummy** langsung di Docker PostgreSQL memakai `generate_series`, membedah output **`EXPLAIN (ANALYZE, BUFFERS)`**, dan memilih jenis index yang tepat (B-Tree, Composite, Partial, Covering, dan GIN).

## 1. Membuat 200.000 Data Uji di `psql`

Mari isi tabel `orders_bench` dengan 200.000 transaksi acak langsung lewat SQL (hanya butuh ~1 detik!):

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

## 2. Membaca `EXPLAIN (ANALYZE, BUFFERS)` Sebelum dan Sesudah Index

Jalankan query untuk mencari 20 order terbaru milik `user_id = 42` dengan `status = 'PAID'`:

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, total_price, created_at
FROM orders_bench
WHERE user_id = 42 AND status = 'PAID'
ORDER BY created_at DESC
LIMIT 20;
```

Sebelum ada index, PostgreSQL melakukan **`Seq Scan on orders_bench`** (memindai seluruh 200.000 baris, ribuan buffer read, waktu puluhan milidetik!).

Sekarang buat **Composite Index** yang tepat urutan kolomnya:

```sql
CREATE INDEX idx_orders_bench_user_status_created
ON orders_bench (user_id, status, created_at DESC);
```

Jalankan ulang `EXPLAIN (ANALYZE, BUFFERS)` pada query yang sama! Hasilnya berubah drastis menjadi **`Index Scan`** dengan waktu eksekusi **di bawah 0.2 milidetik** (lebih cepat >100x!).

## 3. Aturan Penting Mendesain Index PostgreSQL

1. **Urutan Kolom Composite Index (Equality First, Range/Sort Last)**:
   - Pada `(user_id, status, created_at DESC)`, letakkan kolom filter `=` (`user_id`, `status`) di depan, lalu kolom range/sort (`created_at DESC`) di belakang.
   - Index `(a, b, c)` bisa dipakai untuk query `WHERE a = ?` dan `WHERE a = ? AND b = ?`, tetapi **tidak efektif** untuk `WHERE b = ?` saja!
2. **Partial Index (Hemat Ukuran Index hingga 90%)**:
   - Jika 95% query hanya mencari data aktif (`deleted_at IS NULL`) atau order yang masih `PENDING`:
   ```sql
   CREATE INDEX idx_orders_pending
   ON orders_bench (created_at DESC)
   WHERE status = 'PENDING' AND deleted_at IS NULL;
   ```
3. **Covering Index (`INCLUDE`) untuk `Index Only Scan`**:
   - Sertakan kolom yang sering di-`SELECT` di klausa `INCLUDE` agar PostgreSQL tidak perlu melompat ke tabel utama (heap):
   ```sql
   CREATE INDEX idx_orders_user_covering
   ON orders_bench (user_id, created_at DESC)
   INCLUDE (total_price, status);
   ```
4. **GIN Index untuk `JSONB` dan Array**:
   ```sql
   CREATE INDEX idx_orders_metadata_gin ON orders_bench USING GIN (metadata);

   -- Query cepat memakai operator @>
   EXPLAIN (ANALYZE, BUFFERS)
   SELECT count(*) FROM orders_bench WHERE metadata @> '{"channel": "android"}';
   ```
5. **Hindari Memasang Fungsi pada Kolom Ter-index**:
   - `WHERE EXTRACT(YEAR FROM created_at) = 2026` **mematikan index**! Ubah menjadi range sargable: `WHERE created_at >= '2026-01-01' AND created_at < '2027-01-01'`.
6. **Buat Index Tanpa Memblokir Produksi**:
   - Di server produksi yang ramai, selalu gunakan **`CREATE INDEX CONCURRENTLY ...`** agar tabel tidak terkunci dari operasi `INSERT`/`UPDATE`!

## Referensi Dokumentasi Resmi

- [PostgreSQL Indexes Documentation](https://www.postgresql.org/docs/16/indexes.html)
- [Using `EXPLAIN` in PostgreSQL](https://www.postgresql.org/docs/16/using-explain.html)
- [Building Indexes Concurrently](https://www.postgresql.org/docs/16/sql-createindex.html#SQL-CREATEINDEX-CONCURRENTLY)

## Challenge

### Challenge 1: Perbaiki Query Non-Sargable Agar Menggunakan Index

Query berikut tidak mau memakai index pada `created_at`. Ubah query-nya agar menjadi *sargable* (bisa memakai B-Tree index):

```sql
SELECT COUNT(*) FROM orders_bench WHERE DATE(created_at) = '2026-12-09';
```

<details>
<summary>Lihat solusi</summary>

```sql
SELECT COUNT(*)
FROM orders_bench
WHERE created_at >= '2026-12-09 00:00:00+00'
  AND created_at <  '2026-12-10 00:00:00+00';
```

Dengan tidak membungkus kolom `created_at` di dalam fungsi `DATE(...)`, PostgreSQL langsung dapat melakukan `Index Range Scan`.

</details>

### Challenge 2: Kenapa Tidak Boleh Memasang Index di Setiap Kolom?

Jelaskan dampak negatif jika kita membuat 12 index berbeda pada satu tabel transaksi yang sering menerima `INSERT`/`UPDATE`.

<details>
<summary>Lihat solusi</summary>

Setiap kali terjadi `INSERT`, `UPDATE`, atau `DELETE`, PostgreSQL wajib memperbarui **seluruh** index yang menempel di tabel tersebut (*write amplification*), memperlambat penulisan, menambah beban WAL/VACUUM, dan menghabiskan RAM `shared_buffers` untuk index yang jarang terpakai.

</details>

## Ringkasan

- Selalu ukur optimasi dengan **`EXPLAIN (ANALYZE, BUFFERS)`**, bukan menebak-nebak.
- Pahami urutan kolom Composite Index (`=` dulu, baru range/`ORDER BY`), manfaatkan **Partial Index**, **Covering Index (`INCLUDE`)**, dan **GIN Index** untuk `JSONB`.
- Gunakan **`CREATE INDEX CONCURRENTLY`** di produksi dan hindari membungkus kolom ter-index dengan fungsi di klausa `WHERE`.

Lanjut ke [Transaksi ACID, MVCC, Isolation Level, dan Locking (`SELECT FOR UPDATE`)](/blog/postgres-dasar-05-transaksi-isolation-locking).
