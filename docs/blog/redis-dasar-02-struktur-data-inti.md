---
title: "Struktur Data Inti Redis: String, Hash, List, Set, dan Sorted Set (ZSET)"
---

# Struktur Data Inti Redis: String, Hash, List, Set, dan Sorted Set (ZSET)

Kesalahan paling umum pemula Redis adalah menyimpan **semuanya** sebagai JSON string biasa padahal Redis menyediakan struktur data khusus yang jauh lebih hemat memori dan mendukung operasi atomik kompleks di sisi server. Di bagian ini kita membedah 5 struktur data paling sering dipakai di sistem produksi beserta konvensi penamaan key.

## Konvensi Penamaan Key

Gunakan pemisah titik dua (`:`) dengan pola `<domain>:<entity>:<id>:<subkey>` agar rapi di RedisInsight dan mudah dicari:

- `product:detail:101`
- `session:user:42`
- `flashsale:stock:SKU-LAPTOP`
- `leaderboard:products:daily`

## 1. String (Cache, Counter, OTP, Distributed Lock)

String Redis bisa menyimpan teks, JSON, angka (integer/float), hingga biner sampai 512 MB. Operasi numerik `INCR` dan `DECR` berjalan **100% atomik**:

```text
# Cache JSON produk selama 5 menit
SET product:detail:101 '{"id":101,"name":"Mechanical Keyboard","price":750000}' EX 300

# Counter atomik (aman untuk ribuan request paralel!)
SET flashsale:stock:SKU-1 100
DECR flashsale:stock:SKU-1
INCRBY page:views:home 1

# Hanya set jika key belum ada (NX = Not Exists) -> fondasi Distributed Lock!
SET lock:order:999 "worker-1" NX PX 10000
```

## 2. Hash (Objek / Profil / Keranjang Belanja)

**Hash** menyimpan pasangan `field -> value` di dalam satu key (mirip map atau struct). Keunggulannya: kamu bisa membaca atau mengubah **satu field saja** tanpa serialize/deserialize seluruh JSON!

```text
HSET cart:user:42 SKU-LAPTOP 1 SKU-MOUSE 2
HINCRBY cart:user:42 SKU-MOUSE 1
HGET cart:user:42 SKU-MOUSE
HGETALL cart:user:42
HDEL cart:user:42 SKU-LAPTOP
```

## 3. List (Antrean Ringan / Feed Aktivitas Terbaru)

**List** adalah linked list terurut berdasarkan waktu masuk. Cocok untuk antrean job sederhana (`LPUSH` + `BRPOP`) atau menyimpan 20 aktivitas terakhir user (`LPUSH` + `LTRIM`):

```text
# Tambah aktivitas terbaru dan batasi hanya 50 item terakhir
LPUSH activity:user:42 "Checkout ORD-101" "Update avatar" "Login dari Jakarta"
LTRIM activity:user:42 0 49
LRANGE activity:user:42 0 9
```

## 4. Set (Data Unik, Tag, Cek Sudah Membeli di Flash Sale)

**Set** menyimpan koleksi string **unik** tanpa duplikasi dengan kompleksitas cek keanggotaan `O(1)`:

```text
# Catat user yang sudah membeli promo flash sale (1 akun = 1 unit)
SADD flashsale:buyers:SKU-1 "user:42" "user:88"
SISMEMBER flashsale:buyers:SKU-1 "user:42"   # 1 (sudah pernah beli)
SISMEMBER flashsale:buyers:SKU-1 "user:99"   # 0 (belum beli)
SCARD flashsale:buyers:SKU-1                 # total pembeli unik
```

## 5. Sorted Set / ZSET (Leaderboard & Sliding Window Rate Limiter)

**Sorted Set (`ZSET`)** adalah Set unik di mana setiap anggota memiliki **score** (angka float) sehingga selalu terurut otomatis dalam waktu `O(log N)`:

```text
# Catat jumlah penjualan tiap produk untuk leaderboard terlaris
ZINCRBY leaderboard:products 1 "SKU-LAPTOP"
ZINCRBY leaderboard:products 3 "SKU-KEYBOARD"
ZINCRBY leaderboard:products 2 "SKU-MOUSE"

# Ambil Top 3 produk terlaris beserta skornya (dari tertinggi ke terendah)
ZREVRANGE leaderboard:products 0 2 WITHSCORES

# Cek peringkat (0-based) satu produk
ZREVRANK leaderboard:products "SKU-MOUSE"
```

## Ringkasan Kapan Memakai Struktur Data yang Tepat

| Struktur Data | Operasi Andalan | Studi Kasus Nyata |
|---|---|---|
| **String** | `SET EX`, `INCR`, `SET NX PX` | Cache HTML/JSON, OTP, counter, lock |
| **Hash** | `HSET`, `HINCRBY`, `HGETALL` | Keranjang belanja, session metadata |
| **List** | `LPUSH`, `LTRIM`, `BRPOP` | Recent activity feed, queue sederhana |
| **Set** | `SADD`, `SISMEMBER`, `SINTER` | Anti-duplikat pembeli flash sale, online users |
| **Sorted Set** | `ZADD`, `ZINCRBY`, `ZREVRANGE` | Leaderboard produk/game, sliding window limiter |

## Referensi Dokumentasi Resmi

- [Redis Data Types Overview](https://redis.io/docs/latest/develop/data-types/)
- [Redis Commands Reference](https://redis.io/docs/latest/commands/)

## Challenge

### Challenge 1: Bangun Leaderboard Produk Terlaris

Gunakan `ZINCRBY` untuk menambahkan penjualan `5` untuk `SKU-A`, `12` untuk `SKU-B`, dan `8` untuk `SKU-C` pada key `leaderboard:daily`, lalu tampilkan Top 2 produk terlaris beserta jumlah penjualannya.

<details>
<summary>Lihat solusi</summary>

```text
ZINCRBY leaderboard:daily 5 "SKU-A"
ZINCRBY leaderboard:daily 12 "SKU-B"
ZINCRBY leaderboard:daily 8 "SKU-C"
ZREVRANGE leaderboard:daily 0 1 WITHSCORES
```

Hasilnya akan menampilkan `SKU-B` (`12`) di posisi pertama dan `SKU-C` (`8`) di posisi kedua.

</details>

### Challenge 2: Batasi Pembelian 1 Unit per User dengan Set

Bagaimana cara mengecek sekaligus mencatat secara atomik apakah `user:77` boleh membeli item promo di key `promo:buyers:1` hanya dengan **satu** perintah Set?

<details>
<summary>Lihat solusi</summary>

```text
SADD promo:buyers:1 "user:77"
```

Perintah `SADD` mengembalikan `1` jika elemen baru berhasil ditambahkan (artinya user belum pernah membeli), dan mengembalikan `0` jika elemen sudah ada sebelumnya (artinya user sudah pernah membeli).

</details>

## Ringkasan

- Memilih struktur data Redis yang tepat memangkas ukuran memori dan menghindari round-trip jaringan tambahan.
- **String** cocok untuk cache dan counter, **Hash** untuk objek/cart parsial, **Set** untuk keunikan `O(1)`, dan **Sorted Set** untuk leaderboard serta rate limiting.

Lanjut ke [TTL, Eviction Policy (LRU/LFU), dan Persistensi RDB vs AOF](/blog/redis-dasar-03-ttl-eviction-persistensi).
