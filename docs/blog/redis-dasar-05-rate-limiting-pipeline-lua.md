---
title: "Rate Limiting, Pipeline, Transaction, dan Atomic Lua Script di Redis"
---

# Rate Limiting, Pipeline, Transaction, dan Atomic Lua Script di Redis

Ketika aplikasi mengirim banyak perintah Redis sekaligus atau butuh logika *read-check-write* tanpa race condition (seperti rate limiting atau pemotongan stok flash sale), memanggil `GET` lalu `SET` secara terpisah dari Go akan bocor oleh race condition. Di bagian ini kita menguasai **Pipelining**, **Transaction (`MULTI`/`EXEC`)**, **Atomic Lua Scripts (`redis.NewScript`)**, dan membangun **API Rate Limiter Middleware** di Gin.

## 1. Memangkas Latensi Jaringan dengan Pipelining

Jika kamu mengeksekusi 100 perintah Redis satu per satu, aplikasi membayar 100 kali Network Round-Trip Time (RTT). Dengan **Pipeline**, Go mengirim seluruh batch dalam **1 kali perjalanan TCP**:

```go
pipe := rdb.Pipeline()
for _, sku := range []string{"SKU-1", "SKU-2", "SKU-3"} {
	pipe.Incr(ctx, "views:"+sku)
	pipe.Expire(ctx, "views:"+sku, 24*time.Hour)
}
if _, err := pipe.Exec(ctx); err != nil {
	log.Printf("pipeline gagal: %v", err)
}
```

Catatan: Pipeline **bukan** transaksi atomik (perintah klien lain bisa menyela di tengah batch).

## 2. Transaction (`MULTI`/`EXEC`) vs Atomic Lua Script

Di Redis, `MULTI`/`EXEC` menjalankan antrean perintah secara berurutan tanpa disela, tetapi kamu **tidak bisa memakai hasil bacaan perintah pertama sebagai kondisi `if` untuk perintah kedua** di dalam satu blok `MULTI`.

Solusi standar industri di Redis adalah **Lua Script (`EVAL` / `EVALSHA`)**:

- Seluruh skrip Lua dijalankan secara **100% atomik** oleh single-threaded engine Redis (tidak mungkin ada race condition!).
- `go-redis` menyediakan `redis.NewScript(...)` yang otomatis memakai `EVALSHA` (hanya mengirim hash SHA-1 skrip agar hemat bandwidth) dan otomatis fallback ke `EVAL` bila skrip belum ter-cache di Redis.

## 3. Studi Implementasi: Sliding Window Rate Limiter dengan Lua Script

Bayangkan kita membatasi setiap IP maksimal **60 request per 60 detik**. Jika memakai `INCR` + `EXPIRE` terpisah, aplikasi bisa crash di antara keduanya sehingga key hidup selamanya! Dengan Lua Script + **Sorted Set (`ZSET`)**, kita membuat **Sliding Window Rate Limiter** yang akurat dan atomik dalam 1 panggilan Redis:

```go
package middleware

import (
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
)

// Sliding Window Rate Limiter (100% atomik di sisi Redis)
var slidingWindowScript = redis.NewScript(`
local key = KEYS[1]
local now_ms = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]

-- 1. Hapus request yang sudah keluar dari jendela waktu
redis.call("ZREMRANGEBYSCORE", key, 0, now_ms - window_ms)

-- 2. Hitung jumlah request aktif saat ini
local current = redis.call("ZCARD", key)
if current >= limit then
    return {0, 0}
end

-- 3. Catat request baru dan perbarui TTL key
redis.call("ZADD", key, now_ms, member)
redis.call("PEXPIRE", key, window_ms)

return {1, limit - current - 1}
`)

func RateLimiter(rdb *redis.Client, limit int, window time.Duration) gin.HandlerFunc {
	return func(c *gin.Context) {
		key := fmt.Sprintf("ratelimit:%s:%s", c.FullPath(), c.ClientIP())
		nowMs := time.Now().UnixMilli()
		windowMs := window.Milliseconds()
		member := fmt.Sprintf("%d-%s", nowMs, uuid.NewString()[:8])

		res, err := slidingWindowScript.Run(
			c.Request.Context(),
			rdb,
			[]string{key},
			nowMs,
			windowMs,
			limit,
			member,
		).Int64Slice()

		if err != nil {
			// Fail-open agar gangguan Redis sementara tidak mematikan seluruh API
			c.Next()
			return
		}

		allowed, remaining := res[0] == 1, res[1]
		c.Header("X-RateLimit-Limit", strconv.Itoa(limit))
		c.Header("X-RateLimit-Remaining", strconv.FormatInt(remaining, 10))

		if !allowed {
			c.Header("Retry-After", strconv.Itoa(int(window.Seconds())))
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"success": false,
				"message": "terlalu banyak request, silakan coba beberapa saat lagi",
			})
			return
		}

		c.Next()
	}
}
```

## Referensi Dokumentasi Resmi

- [Redis Pipelining](https://redis.io/docs/latest/develop/use/pipelining/)
- [Redis Scripting with Lua](https://redis.io/docs/latest/develop/interact/programmability/eval-intro/)
- [Redis Pattern: Rate Limiter](https://redis.io/glossary/rate-limiting/)

## Challenge

### Challenge 1: Kenapa `member` di `ZADD` Harus Unik (`nowMs + uuid`)?

Apa bug yang terjadi pada Sliding Window Rate Limiter di atas jika kita hanya memakai `nowMs` (timestamp milidetik saja) sebagai member `ZADD`?

<details>
<summary>Lihat solusi</summary>

Karena anggota Sorted Set bersifat **unik**, jika satu IP mengirim 2 request bersamaan dalam 1 milidetik yang sama, `ZADD` dengan member `nowMs` yang identik akan **menimpa** entry sebelumnya alih-alih menambah jumlah elemen, sehingga request kedua tidak terhitung di `ZCARD`! Menambahkan suffix unik (seperti potongan UUID) menjamin setiap request selalu tercatat sebagai elemen terpisah.

</details>

### Challenge 2: Fail-Open vs Fail-Closed pada Rate Limiter

Di kode middleware di atas, saat Redis error kita memilih **fail-open** (`c.Next()`). Untuk endpoint apa sebaiknya kita justru memilih **fail-closed** (menolak request dengan `503 Service Unavailable`) saat Redis mati?

<details>
<summary>Lihat solusi</summary>

Gunakan **fail-open** untuk endpoint baca publik (katalog produk, artikel) agar UX tidak lumpuh saat cache gangguan, dan gunakan **fail-closed** untuk endpoint sensitif keamanan (seperti `POST /auth/login`, kirim SMS OTP, atau checkout flash sale) agar attacker tidak bisa memanfaatkan downtime Redis untuk brute-force atau menguras biaya SMS/stok.

</details>

## Ringkasan

- **Pipeline** mengirim banyak perintah dalam satu TCP round-trip untuk memangkas latensi jaringan.
- **Lua Script (`redis.NewScript`)** mengeksekusi logika `read -> validate -> write` secara 100% atomik di dalam engine Redis tanpa race condition.
- Kombinasi **Sorted Set + Lua Script** menghasilkan Sliding Window API Rate Limiter yang presisi dan siap pakai di Gin.

Lanjut ke [Studi Kasus Nyata (Bagian 1): Arsitektur Flash Sale E-Commerce, Product Cache, dan Rate Limiter](/blog/redis-dasar-06-studi-kasus-katalog-rate-limiter).
