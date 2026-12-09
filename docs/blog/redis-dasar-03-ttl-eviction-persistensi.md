---
title: "TTL, Eviction Policy (LRU/LFU), dan Persistensi RDB vs AOF"
---

# TTL, Eviction Policy (LRU/LFU), dan Persistensi RDB vs AOF

Karena Redis menyimpan data di RAM yang kapasitasnya terbatas dan volatil, dua pertanyaan wajib yang harus dijawab sebelum masuk produksi adalah: **apa yang terjadi saat RAM Redis penuh?** dan **apakah data hilang jika container di-restart?** Di bagian ini kita membedah TTL, Eviction Policy, serta persistensi RDB dan AOF.

## Mengelola Masa Hidup Data dengan TTL

Setiap key cache idealnya selalu memiliki **TTL (Time-To-Live)** agar data usang otomatis terhapus:

```text
SET catalog:featured '[{"id":1}]' EX 600   # expired dalam 600 detik
EXPIRE session:user:42 3600                # tambahkan TTL ke key yang sudah ada
TTL session:user:42                        # cek sisa detik (-1 = tanpa TTL, -2 = tidak ada)
PERSIST session:user:42                    # hapus TTL agar permanen
```

Catatan penting: `SET key newValue` tanpa `EX`/`KEEPTTL` akan **menghapus TTL lama**! Jika ingin memperbarui nilai tanpa mereset TTL, tambahkan flag `KEEPTTL`:

```text
SET session:user:42 '{"role":"admin"}' KEEPTTL
```

## `maxmemory` dan Eviction Policy

Selalu atur `maxmemory` di konfigurasi Redis agar proses Redis tidak dibunuh paksa oleh OS Linux OOM Killer saat memori membengkak. Saat memori menyentuh batas `maxmemory`, Redis menjalankan **Eviction Policy**:

| Policy | Perilaku Saat RAM Penuh | Cocok Untuk |
|---|---|---|
| `noeviction` (default) | Menolak perintah tulis baru dengan error `OOM` | Data kritis (queue/lock/stok flash sale) yang tidak boleh terhapus diam-diam |
| `allkeys-lru` | Menghapus key yang paling lama tidak diakses (Least Recently Used) | Cache umum (katalog produk, halaman web) |
| `allkeys-lfu` | Menghapus key yang paling jarang diakses (Least Frequently Used) | Cache dengan distribusi akses sangat timpang (barang populer vs jarang dilihat) |
| `volatile-lru` | Hanya menghapus key yang memiliki TTL berdasarkan LRU | Campuran data cache (pakai TTL) + data permanen (tanpa TTL) dalam satu instance |

Tips arsitektur produksi: bila beban sudah besar, **pisahkan instance Redis untuk Cache (`allkeys-lru`)** dan **instance Redis untuk State/Queue/Lock (`noeviction`)** agar lonjakan cache tidak pernah mengusir key lock atau stok!

## Persistensi: RDB Snapshot vs AOF (Append-Only File)

Redis menyediakan dua mekanisme penyimpanan ke disk agar data selamat saat restart:

1. **RDB (Redis Database Snapshot)**:
   - Menyimpan potret seluruh dataset ke file biner `dump.rdb` secara berkala (misal setiap 5 menit jika ada >= 100 perubahan).
   - **Kelebihan**: file kecil, backup mudah, startup/recovery sangat cepat.
   - **Kekurangan**: bisa kehilangan data beberapa menit terakhir jika server mati mendadak di antara jadwal snapshot.
2. **AOF (Append-Only File)**:
   - Mencatat setiap perintah tulis (`SET`, `INCR`, `HSET`, dll.) ke file log `appendonly.aof`.
   - Dengan `appendfsync everysec` (default terbaik), risiko kehilangan data maksimal hanya **1 detik** saat crash!
   - **Kelebihan**: jauh lebih tahan kehilangan data (durable).
   - **Kekurangan**: ukuran file lebih besar daripada RDB (Redis melakukan *AOF rewrite* otomatis di background).

Di produksi modern (Redis 7+), praktik terbaik adalah mengaktifkan **keduanya (Hybrid RDB + AOF)** menggunakan `aof-use-rdb-preamble yes` sehingga durability AOF 1 detik tetap terjaga sementara proses restart tetap cepat!

## Konfigurasi `redis.conf` Kustom di Docker Compose

Buat file `redis/redis.conf`:

```text
# Keamanan dasar
requirepass secret123

# Batas memori dan strategi eviction
maxmemory 256mb
maxmemory-policy allkeys-lru

# Hybrid Persistence (RDB + AOF)
save 900 1
save 300 10
appendonly yes
appendfsync everysec
aof-use-rdb-preamble yes

# Logging slow query (> 10ms)
slowlog-log-slower-than 10000
slowlog-max-len 128
```

Mount file tersebut di `docker-compose.yml`:

```yaml
services:
  redis:
    image: redis:7-alpine
    container_name: learn_redis
    command: ["redis-server", "/usr/local/etc/redis/redis.conf"]
    ports:
      - "6379:6379"
    volumes:
      - ./redis/redis.conf:/usr/local/etc/redis/redis.conf:ro
      - redis_data:/data
```

## Referensi Dokumentasi Resmi

- [Redis Key Eviction Policies](https://redis.io/docs/latest/develop/reference/eviction/)
- [Redis Persistence (RDB & AOF)](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/)
- [Redis Configuration File Reference](https://redis.io/docs/latest/operate/oss_and_stack/management/config/)

## Challenge

### Challenge 1: Uji Ketahanan Data AOF Setelah Container Restart

Simpan satu key permanen `config:maintenance "off"`, lakukan `docker compose restart redis`, lalu verifikasi apakah key masih terbaca dan cek file persistensi di volume `/data`.

<details>
<summary>Lihat solusi</summary>

```bash
docker exec -it learn_redis redis-cli -a secret123 SET config:maintenance "off"
docker compose restart redis
docker exec -it learn_redis redis-cli -a secret123 GET config:maintenance
docker exec -it learn_redis ls -la /data
```

Nilai `"off"` tetap tersimpan dan folder `/data` memuat direktori `appendonlydir/` (format multi-part AOF di Redis 7) serta `dump.rdb`.

</details>

### Challenge 2: Pilih Eviction Policy untuk Skenario Campuran

Jika kamu hanya punya satu server Redis yang dipakai sekaligus untuk menyimpan **session login (tanpa TTL atau dikelola khusus)** dan **cache produk (pakai TTL 5 menit)**, eviction policy mana yang paling aman?

<details>
<summary>Lihat solusi</summary>

Gunakan **`volatile-lru`** (atau `volatile-lfu`), karena policy `volatile-*` hanya akan mengusir key yang memiliki TTL (cache produk) dan tidak akan pernah menyentuh key permanen tanpa TTL.

</details>

## Ringkasan

- Selalu pasang TTL pada data cache, dan gunakan `KEEPTTL` jika memperbarui nilai tanpa mereset waktu kedaluwarsa.
- Atur `maxmemory` dan pilih eviction policy sesuai fungsi instance (`allkeys-lru`/`allkeys-lfu` untuk cache, `noeviction` untuk lock/stok kritis).
- Kombinasi **RDB + AOF (`appendfsync everysec`)** memberi keseimbangan terbaik antara keamanan data dan kecepatan recovery.

Lanjut ke [Integrasi Redis di Go (`go-redis/v9`): Cache-Aside, Cache Invalidation, dan Cache Stampede](/blog/redis-dasar-04-go-redis-caching-pattern).
