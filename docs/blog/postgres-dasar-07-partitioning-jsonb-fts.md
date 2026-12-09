---
title: "Studi Kasus Nyata (Bagian 2): Table Partitioning, Pencarian Full-Text (tsvector), dan JSONB Indexing"
---

# Studi Kasus Nyata (Bagian 2): Table Partitioning, Pencarian Full-Text (`tsvector`), dan JSONB Indexing

Seiring aplikasi bertumbuh, tabel histori transaksi bisa membengkak menjadi ratusan juta baris dan pencarian katalog dengan `LIKE '%laptop%'` mulai melambat drastis. Di bagian ini kita memanfaatkan tiga fitur canggih bawaan PostgreSQL 16: **Declarative Table Partitioning**, **Full-Text Search (`tsvector` + GIN)**, dan **JSONB Indexing** tanpa perlu menambah engine pencarian eksternal lebih awal!

## 1. Declarative Range Partitioning untuk Tabel Log/Transaksi Raksasa

Saat tabel `audit_events` menampung 50 juta baris per tahun, index B-Tree menjadi sangat besar dan menghapus data > 1 tahun memakai `DELETE` akan memicu jutaan *dead tuples* (membebani `VACUUM`).

Dengan **Range Partitioning** per bulan (`PARTITION BY RANGE (created_at)`):
- Query yang memfilter tanggal hanya memindai partisi bulan terkait (**Partition Pruning**!).
- Menghapus arsip bulan lama cukup `DROP TABLE audit_events_2025_01` yang selesai dalam **< 5 milidetik** tanpa overhead `VACUUM`!

```sql
CREATE TABLE audit_events (
    id          BIGINT GENERATED ALWAYS AS IDENTITY,
    account_id  BIGINT NOT NULL,
    action      TEXT NOT NULL,
    payload     JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (id, created_at) -- partition key wajib masuk Primary Key!
) PARTITION BY RANGE (created_at);

-- Buat partisi per bulan
CREATE TABLE audit_events_2026_11 PARTITION OF audit_events
    FOR VALUES FROM ('2026-11-01 00:00:00+00') TO ('2026-12-01 00:00:00+00');

CREATE TABLE audit_events_2026_12 PARTITION OF audit_events
    FOR VALUES FROM ('2026-12-01 00:00:00+00') TO ('2027-01-01 00:00:00+00');

-- Partisi cadangan agar insert di luar rentang tidak error
CREATE TABLE audit_events_default PARTITION OF audit_events DEFAULT;

-- Index pada tabel induk otomatis dibuat di seluruh partisi anak!
CREATE INDEX idx_audit_account_created ON audit_events (account_id, created_at DESC);
```

Verifikasi **Partition Pruning** dengan `EXPLAIN ANALYZE`:

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM audit_events
WHERE account_id = 101
  AND created_at >= '2026-12-01 00:00:00+00'
  AND created_at <  '2026-12-10 00:00:00+00';
```

Output `EXPLAIN` akan menunjukkan PostgreSQL **hanya memindai `audit_events_2026_12`** dan mengabaikan seluruh partisi bulan lainnya!

## 2. Pencarian Cepat dengan Generated `tsvector` dan GIN Index

Query `WHERE name ILIKE '%gaming mouse%'` tidak bisa menggunakan B-Tree index biasa dan selalu melakukan `Seq Scan`! Gunakan **Full-Text Search** bawaan PostgreSQL dengan kolom `GENERATED ALWAYS AS ... STORED` + GIN Index:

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

Jalankan pencarian lengkap dengan **peringkat relevansi (`ts_rank`)**:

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

`websearch_to_tsquery` aman langsung menerima input pengguna (mendukung tanda kutip frasa `"laptop pro"` dan negasi `-bekas`) tanpa risiko syntax error!

## 3. Query & Index Fleksibel pada `JSONB`

Simpan spesifikasi produk yang berbeda-beda antar kategori (misal RAM/CPU untuk laptop, ukuran/warna untuk baju) di kolom `attributes JSONB` dengan **GIN Index (`jsonb_path_ops`)** yang lebih ringkas dan cepat untuk operator `@>`:

```sql
CREATE INDEX idx_products_attrs_gin
ON products USING GIN (attributes jsonb_path_ops);

-- Cari semua laptop berwarna hitam dengan RAM 16GB
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, name, price
FROM products
WHERE attributes @> '{"color": "black", "ram_gb": 16}'::jsonb;
```

## Referensi Dokumentasi Resmi

- [PostgreSQL Table Partitioning](https://www.postgresql.org/docs/16/ddl-partitioning.html)
- [PostgreSQL Full Text Search](https://www.postgresql.org/docs/16/textsearch.html)
- [PostgreSQL JSONB Indexing](https://www.postgresql.org/docs/16/datatype-json.html#JSON-INDEXING)

## Challenge

### Challenge 1: Arsipkan Partisi Lama Tanpa Mengganggu Traffic

Bagaimana cara melepas partisi `audit_events_2026_11` dari tabel utama untuk dibackup/diarsipkan tanpa langsung menghapus datanya?

<details>
<summary>Lihat solusi</summary>

```sql
ALTER TABLE audit_events DETACH PARTITION audit_events_2026_11 CONCURRENTLY;
```

Dengan `DETACH PARTITION ... CONCURRENTLY`, partisi dilepas menjadi tabel mandiri tanpa memblokir query di tabel `audit_events`. Kamu bisa mem-backup-nya memakai `pg_dump -t audit_events_2026_11` lalu `DROP TABLE audit_events_2026_11` setelah aman.

</details>

### Challenge 2: Perbedaan GIN Default vs `jsonb_path_ops`

Kapan sebaiknya memakai `USING GIN (attributes jsonb_path_ops)` dibanding `USING GIN (attributes)` biasa?

<details>
<summary>Lihat solusi</summary>

- **`jsonb_path_ops`**: ukuran index 20-50% lebih kecil dan pencarian operator containment `@>` lebih cepat, tetapi **hanya** mendukung `@>` (dan `@?`/`@@`).
- **GIN default (`jsonb_ops`)**: mendukung operator keberadaan key seperti `?`, `?|`, dan `?&` selain `@>`.

</details>

## Ringkasan

- **Declarative Range Partitioning** membuat query rentang tanggal tetap cepat lewat *partition pruning* dan pembersihan data lama seinstan `DROP TABLE`.
- Kolom **`tsvector` generated + GIN Index + `websearch_to_tsquery`** memberi pencarian teks berperingkat relevansi jauh lebih cepat daripada `ILIKE '%...%'`.
- **`JSONB` + GIN (`jsonb_path_ops`)** memadukan fleksibilitas dokumen dengan kecepatan query relasional.

Lanjut ke [Backup & Restore (`pg_dump`), Connection Pooling (PgBouncer), Monitoring, dan Tuning Produksi di Docker](/blog/postgres-dasar-08-backup-pgbouncer-tuning-produksi).
