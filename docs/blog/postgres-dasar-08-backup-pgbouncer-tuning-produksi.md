---
title: "Backup & Restore (pg_dump), Connection Pooling (PgBouncer), Monitoring, dan Tuning Produksi di Docker"
---

# Backup & Restore (`pg_dump`), Connection Pooling (PgBouncer), Monitoring, dan Tuning Produksi di Docker

Di bagian penutup seri **PostgreSQL Zero to Hero** ini, kita menyempurnakan setup **Docker Compose produksi** dengan konfigurasi `postgresql.conf` kustom, **`pg_stat_statements`** untuk melacak query paling lambat, **PgBouncer** untuk connection pooling skala ribuan koneksi, serta prosedur **Backup & Restore (`pg_dump` / `pg_restore`)** yang teruji.

## 1. Kenapa Membutuhkan PgBouncer di Depan PostgreSQL?

Setiap koneksi ke PostgreSQL membuat satu proses OS tersendiri (mengonsumsi ~5-10 MB RAM + overhead penjadwalan CPU). Jika kamu menjalankan 20 replika microservice yang masing-masing membuka 50 koneksi (`1.000` koneksi total), performa PostgreSQL justru anjlok karena *context switching*!

Dengan **PgBouncer (`POOL_MODE=transaction`)**:
- Ribuan koneksi aplikasi masuk ke PgBouncer yang sangat ringan.
- PgBouncer memetakan seluruhnya ke hanya **20-50 koneksi asli** ke PostgreSQL!

## 2. Konfigurasi `postgresql.conf` Kustom (`config/postgresql.conf`)

```text
# Izinkan koneksi dari container lain di Docker network
listen_addresses = '*'
max_connections = 100

# Tuning memori (contoh untuk container/VM 2GB RAM)
shared_buffers = 512MB
effective_cache_size = 1536MB
work_mem = 8MB
maintenance_work_mem = 128MB

# WAL & Checkpoint
wal_buffers = 16MB
checkpoint_completion_target = 0.9

# Observabilitas query lambat (> 200ms) dan pg_stat_statements
shared_preload_libraries = 'pg_stat_statements'
log_min_duration_statement = 200
```

## 3. Full-Stack `docker-compose.yml` (PostgreSQL 16 + PgBouncer + Adminer)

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

Sekarang aplikasi backend cukup terhubung ke **`pgbouncer:6432`** (dari host: `localhost:6432`) dengan `prefer_simple_protocol` bila memakai transaction pooling!

## 4. Backup dan Restore Andal dengan `pg_dump` & `pg_restore`

Selalu gunakan format custom terkompresi (`-Fc`) agar ukuran file kecil dan mendukung restore paralel (`-j 4`):

```bash
# Backup database ecommerce ke file terkompresi di host
mkdir -p backups
docker exec prod_postgres pg_dump -U postgres -Fc ecommerce > backups/ecommerce_$(date +%Y%m%d_%H%M).dump

# Uji restore ke database baru (backup yang tidak pernah diuji restore = bukan backup!)
docker exec -it prod_postgres createdb -U postgres ecommerce_restore_test
docker exec -i prod_postgres pg_restore -U postgres -d ecommerce_restore_test --no-owner < backups/ecommerce_20261209_1400.dump
```

Untuk sistem dengan RPO (Recovery Point Objective) hitungan detik di produksi, kombinasikan base backup + **WAL Archiving (PITR / Point-In-Time Recovery)** menggunakan alat seperti **pgBackRest** atau **WAL-G**.

## 5. Monitoring Query Lambat & Index Tidak Terpakai

Aktifkan ekstensi `pg_stat_statements` sekali per database:

```sql
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

-- 1. Top 10 query yang paling banyak menghabiskan total waktu CPU/DB
SELECT
    calls,
    round(mean_exec_time::NUMERIC, 2) AS avg_ms,
    round(total_exec_time::NUMERIC, 2) AS total_ms,
    left(query, 80) AS query_sample
FROM pg_stat_statements
ORDER BY total_exec_time DESC
LIMIT 10;

-- 2. Cari index besar yang tidak pernah dipakai (kandidat DROP INDEX CONCURRENTLY)
SELECT
    relname AS table_name,
    indexrelname AS index_name,
    idx_scan,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size
FROM pg_stat_user_indexes
WHERE idx_scan = 0
ORDER BY pg_relation_size(indexrelid) DESC;

-- 3. Cek Cache Hit Ratio tabel (target produksi >= 99%)
SELECT
    round(100.0 * sum(heap_blks_hit) / NULLIF(sum(heap_blks_hit + heap_blks_read), 0), 2) AS cache_hit_pct
FROM pg_statio_user_tables;
```

## Referensi Dokumentasi Resmi

- [PostgreSQL Backup and Restore (`pg_dump` / `pg_restore`)](https://www.postgresql.org/docs/16/backup.html)
- [PostgreSQL `pg_stat_statements` Documentation](https://www.postgresql.org/docs/16/pgstatstatements.html)
- [PgBouncer Official Documentation](https://www.pgbouncer.org/config.html)
- [PostgreSQL Routine Vacuuming](https://www.postgresql.org/docs/16/routine-vacuuming.html)

## Challenge

### Challenge 1: Uji Koneksi Lewat PgBouncer di Port `6432`

Jalankan stack `docker compose up -d`, lalu konek ke port `6432` (PgBouncer) memakai `psql` dan jalankan query sederhana untuk memastikan pooling bekerja.

<details>
<summary>Lihat solusi</summary>

```bash
docker compose up -d
docker exec -it prod_postgres psql "postgres://postgres:secret123@pgbouncer:5432/ecommerce" -c "SELECT current_database(), now();"
```

</details>

### Challenge 2: Kenapa `PREPARE` Statement Perlu Perhatian Khusus di PgBouncer `transaction` Mode?

Jelaskan masalah yang bisa muncul saat memakai prepared statements pada PgBouncer mode `transaction` dan bagaimana `pgx` / PostgreSQL modern menanganinya.

<details>
<summary>Lihat solusi</summary>

Di mode `transaction`, koneksi server PostgreSQL yang melayani transaksi ke-1 bisa berbeda dari transaksi ke-2 milik client yang sama, sehingga prepared statement yang dibuat di koneksi pertama tidak dikenal di koneksi kedua. Solusinya: gunakan PgBouncer 1.21+ (`max_prepared_statements > 0`) atau aktifkan mode simple protocol (`QueryExecModeSimpleProtocol` di `pgx/v5`).

</details>

## Ringkasan

- **PgBouncer (`POOL_MODE=transaction`)** memungkinkan ribuan koneksi aplikasi dilayani secara efisien oleh puluhan koneksi PostgreSQL saja.
- Gunakan `pg_dump -Fc` dan rutin uji `pg_restore` ke database uji untuk menjamin backup benar-benar bisa dipulihkan.
- Pantau **`pg_stat_statements`**, **`pg_stat_user_indexes`**, **Cache Hit Ratio (>= 99%)**, dan biarkan **autovacuum** tetap sehat agar performa PostgreSQL selalu prima di produksi.
