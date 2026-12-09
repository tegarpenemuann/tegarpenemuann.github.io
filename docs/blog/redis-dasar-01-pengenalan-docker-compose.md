---
title: "Pengenalan Redis: In-Memory Data Store, Arsitektur, dan Setup Docker Compose"
---

# Pengenalan Redis: In-Memory Data Store, Arsitektur, dan Setup Docker Compose

Saat traffic aplikasi melonjak, database relasional seperti PostgreSQL atau MySQL sering menjadi bottleneck karena operasi baca-tulis disk yang mahal. Di seri 8 bagian zero to hero ini, kita belajar **Redis** dijalankan dengan **Docker Compose**, mulai dari struktur data inti, TTL, persistensi, integrasi Go (`go-redis/v9`), hingga membangun **studi kasus nyata sistem Flash Sale E-Commerce** (Product Catalog Cache + `singleflight`, API Rate Limiter, Anti-Overselling dengan Lua Script atomik, dan Leaderboard Real-Time).

## Apa Itu Redis dan Kenapa Sangat Cepat?

**Redis (Remote Dictionary Server)** adalah **in-memory data structure store** open-source yang biasa dipakai sebagai cache, session store, rate limiter, distributed lock, leaderboard, hingga message broker ringan.

Kenapa Redis mampu menembus **100.000+ operasi per detik** dengan latensi di bawah 1 milidetik?

1. **Disimpan di RAM (In-Memory)**: membaca RAM ratusan kali lebih cepat dibanding membaca disk SSD/HDD.
2. **Single-Threaded Event Loop + I/O Multiplexing**: eksekusi perintah berjalan berurutan dalam satu thread utama sehingga **tidak ada overhead lock/context-switching** antar thread, dan setiap perintah dijamin atomik.
3. **Struktur Data Kaya di Sisi Server**: bukan sekadar key-value string biasa, melainkan mendukung Hash, List, Set, Sorted Set, Stream, hingga skrip Lua.

Perbandingan kapan memakai Redis vs PostgreSQL:

| Kebutuhan | PostgreSQL | Redis |
|---|---|---|
| Sumber kebenaran utama (Source of Truth) & relasi kompleks | Ideal | Tidak disarankan sebagai satu-satunya DB |
| Cache halaman / katalog produk sering dibaca | Lambat di ribuan RPS | Ideal (sub-ms) |
| Rate limiter, OTP TTL, counter flash sale, leaderboard | Berat di row lock | Ideal (atomik & cepat) |

## Menjalankan Redis dan RedisInsight dengan Docker Compose

Gunakan image resmi `redis:7-alpine` lengkap dengan **RedisInsight** (GUI web resmi dari Redis untuk melihat key, memori, dan menjalankan perintah secara visual).

Buat file `docker-compose.yml`:

```yaml
services:
  redis:
    image: redis:7-alpine
    container_name: learn_redis
    restart: unless-stopped
    command: >
      redis-server
      --requirepass ${REDIS_PASSWORD:-secret123}
      --appendonly yes
      --maxmemory 256mb
      --maxmemory-policy allkeys-lru
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "-a", "${REDIS_PASSWORD:-secret123}", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

  redisinsight:
    image: redis/redisinsight:latest
    container_name: learn_redisinsight
    restart: unless-stopped
    ports:
      - "5540:5540"
    depends_on:
      redis:
        condition: service_healthy
    volumes:
      - redisinsight_data:/data

volumes:
  redis_data:
  redisinsight_data:
```

Jalankan container dan pastikan statusnya `healthy`:

```bash
docker compose up -d
docker compose ps
```

Buka **RedisInsight** di `http://localhost:5540`, lalu tambah koneksi baru dengan host `redis` (nama service Docker), port `6379`, dan password `secret123`.

## Perintah Dasar `redis-cli`

Masuk ke shell interaktif `redis-cli` di dalam container:

```bash
docker exec -it learn_redis redis-cli -a secret123
```

Uji perintah dasar pertama:

```text
127.0.0.1:6379> PING
PONG
127.0.0.1:6379> SET app:greeting "Halo Redis!" EX 60
OK
127.0.0.1:6379> GET app:greeting
"Halo Redis!"
127.0.0.1:6379> TTL app:greeting
(integer) 54
127.0.0.1:6379> INFO memory
```

Beberapa perintah diagnostik penting:

- `PING`: mengecek apakah server hidup.
- `INFO memory` / `INFO stats`: melihat penggunaan RAM, `keyspace_hits`, dan `keyspace_misses`.
- `DBSIZE`: melihat jumlah total key aktif di database saat ini.
- `MONITOR`: memantau seluruh perintah yang masuk secara real-time (hanya untuk debugging lokal, **jangan jalankan lama di produksi** karena menurunkan throughput!).

## Referensi Dokumentasi Resmi

- [Dokumentasi Resmi Redis](https://redis.io/docs/latest/)
- [Redis Official Docker Image](https://hub.docker.com/_/redis)
- [RedisInsight Documentation](https://redis.io/docs/latest/operate/redisinsight/)

## Challenge

### Challenge 1: Uji Key dengan TTL di `redis-cli`

Simpan key `otp:user:42` dengan nilai `"849201"` yang otomatis kedaluwarsa dalam `30` detik, lalu cek sisa waktunya memakai `TTL`.

<details>
<summary>Lihat solusi</summary>

```text
SET otp:user:42 "849201" EX 30
GET otp:user:42
TTL otp:user:42
```

Setelah 30 detik berlalu, `GET otp:user:42` akan mengembalikan `(nil)` dan `TTL otp:user:42` mengembalikan `-2` (key sudah tidak ada).

</details>

### Challenge 2: Hitung Cache Hit Ratio dari `INFO stats`

Jalankan perintah untuk melihat `keyspace_hits` dan `keyspace_misses` langsung dari terminal host tanpa masuk mode interaktif `redis-cli`.

<details>
<summary>Lihat solusi</summary>

```bash
docker exec -it learn_redis redis-cli -a secret123 INFO stats
```

Cari baris `keyspace_hits` dan `keyspace_misses`. Rumus cache hit ratio adalah `hits / (hits + misses) * 100%`; untuk sistem cache yang sehat, target umumnya berada di atas 85%.

</details>

## Ringkasan

- Redis adalah in-memory data store berlatensi sub-milidetik yang ideal sebagai pelengkap (bukan pengganti mutlak) database relasional.
- Docker Compose memudahkan kita menjalankan `redis:7-alpine` (dengan password, AOF, dan limit memori) bersama GUI **RedisInsight** di port `5540`.
- Perintah `PING`, `SET ... EX`, `TTL`, `DBSIZE`, dan `INFO` adalah fondasi harian saat bekerja dengan Redis.

Lanjut ke [Struktur Data Inti Redis: String, Hash, List, Set, dan Sorted Set (ZSET)](/blog/redis-dasar-02-struktur-data-inti).
