---
title: "Pengenalan PostgreSQL: Setup Docker Compose, psql, dan Adminer"
---

# Pengenalan PostgreSQL: Setup Docker Compose, `psql`, dan Adminer

Hampir semua backend modern mengandalkan **PostgreSQL** sebagai *source of truth* utama, namun banyak developer hanya memakainya lewat ORM tanpa memahami cara kerja index, transaksi, locking, dan tuning di balik layar. Di seri 8 bagian zero to hero ini, kita menjalankan **PostgreSQL 16 di Docker Compose** mulai dari desain schema, query lanjutan, optimasi `EXPLAIN ANALYZE`, transaksi & MVCC, hingga membangun **studi kasus nyata sistem E-Wallet Double-Entry Ledger, Table Partitioning, Full-Text Search, dan Connection Pooling dengan PgBouncer**.

## Kenapa PostgreSQL Menjadi Standar Industri?

- **ACID & MVCC (Multi-Version Concurrency Control)**: pembaca (`SELECT`) tidak pernah memblokir penulis (`INSERT`/`UPDATE`), dan penulis tidak memblokir pembaca.
- **Tipe Data & Index Super Kaya**: mendukung `JSONB`, `UUID`, `ARRAY`, `TIMESTAMPTZ`, Full-Text Search (`tsvector`), hingga geospasial (PostGIS) dengan pilihan index B-Tree, GIN, GiST, dan BRIN.
- **Query Planner Cerdas**: dilengkapi `EXPLAIN (ANALYZE, BUFFERS)` untuk mendiagnosa query lambat secara akurat sampai ke jumlah page disk yang dibaca.

## Menjalankan PostgreSQL 16 dan Adminer dengan Docker Compose

Gunakan image resmi **`postgres:16-alpine`** (ringan & cepat) bersama **Adminer** (GUI database web super ringan di port `8081`) serta script inisialisasi otomatis di folder `init/`.

Buat file `docker-compose.yml`:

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

> **Catatan `docker-entrypoint-initdb.d`**: setiap file `.sql` di dalam folder `./init/` dijalankan otomatis oleh container PostgreSQL **hanya saat volume `pg_data` masih kosong pertama kali**.

Jalankan stack dan cek statusnya:

```bash
mkdir -p init
docker compose up -d
docker compose ps
```

Buka **Adminer** di `http://localhost:8081`, pilih System `PostgreSQL`, Server `postgres`, Username `postgres`, Password `secret123`, Database `ecommerce`.

## Menguasai CLI `psql` di Dalam Container

`psql` adalah alat tercepat untuk eksperimen dan benchmarking query:

```bash
docker exec -it learn_postgres psql -U postgres -d ecommerce
```

Meta-command harian `psql` yang wajib hafal:

```text
\l              -- daftar seluruh database
\dt             -- daftar seluruh tabel di schema saat ini
\d nama_tabel   -- inspeksi kolom, tipe data, constraint, dan index tabel
\di             -- daftar seluruh index
\timing on      -- tampilkan waktu eksekusi tiap query (dalam ms)
\x auto         -- format tampilan vertikal otomatis saat kolom lebar
\q              -- keluar dari psql
```

Coba jalankan query pertama untuk mengecek versi dan timezone server:

```sql
\timing on
SELECT version(), current_database(), current_setting('TimeZone');
```

## Referensi Dokumentasi Resmi

- [Dokumentasi Resmi PostgreSQL 16](https://www.postgresql.org/docs/16/)
- [PostgreSQL `psql` Reference](https://www.postgresql.org/docs/16/app-psql.html)
- [Official `postgres` Docker Image](https://hub.docker.com/_/postgres)

## Challenge

### Challenge 1: Jalankan Script Seed Awal via `docker-entrypoint-initdb.d`

Buat file `init/01_hello.sql` yang membuat tabel `app_meta(key TEXT PRIMARY KEY, value TEXT NOT NULL)` dan menyisipkan baris `('env', 'local-docker')`, lalu reset volume agar script berjalan otomatis.

<details>
<summary>Lihat solusi</summary>

Buat `init/01_hello.sql`:

```sql
CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

INSERT INTO app_meta (key, value) VALUES ('env', 'local-docker')
ON CONFLICT (key) DO NOTHING;
```

Reset volume dan nyalakan ulang:

```bash
docker compose down -v
docker compose up -d
docker exec -it learn_postgres psql -U postgres -d ecommerce -c "SELECT * FROM app_meta;"
```

</details>

### Challenge 2: Cek Daftar Koneksi Aktif di PostgreSQL

Tulis query ke view sistem `pg_stat_activity` untuk menampilkan seluruh koneksi aktif beserta query yang sedang dijalankan.

<details>
<summary>Lihat solusi</summary>

```sql
SELECT pid, usename, application_name, state, query
FROM pg_stat_activity
WHERE datname = current_database();
```

</details>

## Ringkasan

- PostgreSQL unggul berkat ACID + MVCC, tipe data kaya (`JSONB`, `UUID`, `NUMERIC`, `TIMESTAMPTZ`), dan query planner yang transparan.
- Docker Compose dengan `postgres:16-alpine` + `adminer` + healthcheck `pg_isready` menyiapkan lingkungan belajar yang bersih dan konsisten.
- Meta-command `psql` (`\dt`, `\d`, `\timing on`, `\x auto`) sangat mempercepat debugging dan optimasi query.

Lanjut ke [Desain Schema Relasional, Tipe Data Modern (`TIMESTAMPTZ`, `UUID`, `NUMERIC`, `JSONB`), dan Constraints](/blog/postgres-dasar-02-schema-tipe-data-constraints).
