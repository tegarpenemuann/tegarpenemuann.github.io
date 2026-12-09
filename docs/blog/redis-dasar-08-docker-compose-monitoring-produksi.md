---
title: "Menjalankan Full Stack di Docker Compose, Benchmark, Monitoring, dan Best Practices Produksi"
---

# Menjalankan Full Stack di Docker Compose, Benchmark, Monitoring, dan Best Practices Produksi

Di bagian penutup seri **Redis Zero to Hero** ini, kita mengemas seluruh studi kasus **Flash Sale E-Commerce** (**Go API + PostgreSQL + Redis 7 + RedisInsight**) dalam satu `docker-compose.yml`, menguji langsung ketahanan anti-overselling di bawah 50 request paralel, serta membahas benchmark, monitoring (`SLOWLOG`, `MEMORY`), dan best practices produksi.

## Full-Stack `docker-compose.yml`

```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: flashsale_postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${DB_USER:-app}
      POSTGRES_PASSWORD: ${DB_PASS:-secret123}
      POSTGRES_DB: ${DB_NAME:-flashsale}
    volumes:
      - pg_data:/var/lib/postgresql/data
      - ./migrations/init.sql:/docker-entrypoint-initdb.d/init.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER:-app} -d ${DB_NAME:-flashsale}"]
      interval: 5s
      timeout: 5s
      retries: 10

  redis:
    image: redis:7-alpine
    container_name: flashsale_redis
    restart: unless-stopped
    command: ["redis-server", "/usr/local/etc/redis/redis.conf"]
    ports:
      - "6379:6379"
    volumes:
      - ./redis/redis.conf:/usr/local/etc/redis/redis.conf:ro
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "-a", "${REDIS_PASSWORD:-secret123}", "ping"]
      interval: 5s
      timeout: 5s
      retries: 10

  redisinsight:
    image: redis/redisinsight:latest
    container_name: flashsale_redisinsight
    restart: unless-stopped
    ports:
      - "5540:5540"
    depends_on:
      redis:
        condition: service_healthy

  api:
    build: .
    container_name: flashsale_api
    restart: unless-stopped
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    environment:
      DATABASE_URL: postgres://${DB_USER:-app}:${DB_PASS:-secret123}@postgres:5432/${DB_NAME:-flashsale}?sslmode=disable
      REDIS_ADDR: redis:6379
      REDIS_PASSWORD: ${REDIS_PASSWORD:-secret123}
    ports:
      - "8080:8080"

volumes:
  pg_data:
  redis_data:
```

Jalankan seluruh stack:

```bash
docker compose up -d --build
docker compose ps
```

## Uji Anti-Overselling di Bawah Request Paralel

Stok awal `LAPTOP-PRO-14` hanya **10 unit**. Mari tembak 30 pembeli berbeda secara paralel sekaligus:

```bash
for i in $(seq 1 30); do
  curl -s -o /dev/null -w "user-${i}: HTTP %{http_code}\n" \
    -X POST http://localhost:8080/api/v1/flash-sale/checkout \
    -H "Content-Type: application/json" \
    -d "{\"user_id\":\"user-${i}\",\"sku\":\"LAPTOP-PRO-14\",\"quantity\":1}" &
done
wait
```

Hasil yang terjamin:
- Tepat **10** pembeli menerima `HTTP 201` (berhasil reservasi).
- Tepat **20** pembeli menerima `HTTP 409` (`stok flash sale sudah habis`).
- Nilai `GET flashsale:stock:LAPTOP-PRO-14` di Redis tepat `0` (tidak pernah negatif!).
- `GET http://localhost:8080/api/v1/leaderboard/top-products` langsung menampilkan `LAPTOP-PRO-14` dengan `sold: 10`.

## Monitoring dan Diagnosa Performa Redis

Alat bawaan Redis yang wajib dikuasai engineer backend:

```bash
# 1. Cek perintah lambat (slowlog)
docker exec -it flashsale_redis redis-cli -a secret123 SLOWLOG GET 10

# 2. Cari key berukuran raksasa (Big Keys) tanpa memblokir lama
docker exec -it flashsale_redis redis-cli -a secret123 --bigkeys

# 3. Cek penggunaan memori satu key spesifik (dalam byte)
docker exec -it flashsale_redis redis-cli -a secret123 MEMORY USAGE leaderboard:products:sold

# 4. Uji throughput Redis di lingkungan kamu
docker exec -it flashsale_redis redis-cli -a secret123 --latency
docker exec -it flashsale_redis redis-benchmark -a secret123 -t set,get -n 100000 -q
```

## Best Practices Produksi Redis

1. **DILARANG Menjalankan `KEYS *` di Produksi**: `KEYS *` memindai seluruh keyspace dalam satu operasi blocking `O(N)` yang bisa membekukan seluruh aplikasi selama detik-detik kritis! Selalu gunakan **`SCAN 0 MATCH product:* COUNT 100`** secara bertahap.
2. **Hindari Big Keys & Hot Keys**: jangan menyimpan 1 juta elemen dalam satu Hash/List atau payload 10 MB dalam satu String; pecah key (*sharding*) atau simpan file besar di Object Storage (S3/MinIO).
3. **Pisahkan Instance Cache vs State Kritis**: jalankan instance cache dengan `allkeys-lru` terpisah dari instance lock/stok (`noeviction`) agar cache tidak pernah mengusir data bisnis penting.
4. **High Availability (Sentinel & Cluster)**:
   - **Redis Sentinel**: failover otomatis untuk arsitektur Primary + Replica.
   - **Redis Cluster**: sharding otomatis lintas banyak node saat kapasitas RAM atau throughput melewati batas 1 mesin.
5. **Keamanan Jaringan**: jangan pernah expose port `6379` langsung ke internet publik; ikat di private VPC/Docker network, aktifkan **TLS** dan **Redis ACL** (user khusus per layanan dengan hak akses perintah minimal).

## Referensi Dokumentasi Resmi

- [Redis Benchmarks](https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/benchmarks/)
- [Redis High Availability with Sentinel](https://redis.io/docs/latest/operate/oss_and_stack/management/sentinel/)
- [Redis Cluster Specification](https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/)
- [Redis Security & ACLs](https://redis.io/docs/latest/operate/oss_and_stack/management/security/acl/)

## Challenge

### Challenge 1: Ganti `KEYS product:*` dengan `SCAN` Aman

Tulis kode Go memakai `rdb.Scan(...)` untuk mencari seluruh key berawalan `product:detail:` tanpa memblokir Redis.

<details>
<summary>Lihat solusi</summary>

```go
var cursor uint64
var matched []string
for {
	keys, nextCursor, err := rdb.Scan(ctx, cursor, "product:detail:*", 100).Result()
	if err != nil {
		return err
	}
	matched = append(matched, keys...)
	cursor = nextCursor
	if cursor == 0 {
		break
	}
}
```

</details>

### Challenge 2: Pantau `SLOWLOG` dan `evicted_keys`

Jalankan perintah `redis-cli` untuk mengecek apakah ada key yang diusir (`evicted_keys`) karena memori penuh dan tampilkan 5 slow query terakhir.

<details>
<summary>Lihat solusi</summary>

```bash
docker exec -it flashsale_redis redis-cli -a secret123 INFO stats
docker exec -it flashsale_redis redis-cli -a secret123 SLOWLOG GET 5
```

Periksa baris `evicted_keys` pada output `INFO stats`. Jika nilainya terus naik di instance state/session, segera naikkan `maxmemory` atau pisahkan instance cache.

</details>

## Ringkasan

- Seluruh stack **Go API + PostgreSQL + Redis 7 + RedisInsight** berjalan rapi lewat satu `docker-compose.yml` dengan `service_healthy`.
- Uji paralel 30 pembeli untuk 10 stok membuktikan Lua Script Redis mencegah overselling 100% sekaligus memperbarui leaderboard real-time.
- Untuk skala produksi, selalu gunakan `SCAN` (bukan `KEYS *`), pantau `SLOWLOG` & `--bigkeys`, terapkan Redis Sentinel/Cluster, dan amankan dengan private network + TLS + ACL.
