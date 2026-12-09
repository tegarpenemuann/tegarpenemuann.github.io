---
title: "Studi Kasus Nyata (Bagian 2): Anti-Overselling Flash Sale dengan Lua Script, Distributed Lock, dan Leaderboard Real-Time"
---

# Studi Kasus Nyata (Bagian 2): Anti-Overselling Flash Sale dengan Lua Script, Distributed Lock, dan Leaderboard Real-Time

Di skenario flash sale nyata, 500 pembeli menekan tombol **Beli Sekarang** di milidetik yang sama untuk 10 unit laptop promo. Jika kita hanya mengecek `SELECT stock` lalu `UPDATE` biasa tanpa koordinasi, sistem akan mengalami **overselling** (stok jadi minus atau 25 orang sukses checkout padahal barang cuma 10!). Di bagian ini kita menyelesaikan masalah tersebut secara **100% atomik** dengan **Lua Script Redis**, menambahkan pola **Distributed Lock (`SET NX PX`)**, dan menyajikan **Leaderboard Produk Terlaris Real-Time**.

## 1. Lua Script Anti-Overselling (`internal/service/flashsale_service.go`)

Satu eksekusi Lua Script berikut menggabungkan 5 langkah kritis dalam **satu operasi atomik** di dalam Redis:

1. Cek apakah `user_id` sudah pernah membeli SKU ini (`SISMEMBER`).
2. Cek apakah stok SKU di Redis masih ada dan `>= qty`.
3. Kurangi stok secara atomik (`DECRBY`).
4. Catat `user_id` ke Set pembeli (`SADD`).
5. Tambah skor penjualan produk di **Leaderboard ZSET** (`ZINCRBY`).

```go
package service

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
	"github.com/username/ecommerce-redis-flashsale/internal/repository"
)

var (
	ErrOutOfStock     = errors.New("stok flash sale sudah habis")
	ErrAlreadyBought  = errors.New("akun ini sudah membeli produk flash sale ini")
	ErrStockNotLoaded = errors.New("stok flash sale belum dimuat")
)

const leaderboardKey = "leaderboard:products:sold"

// Return codes:
//  1  = sukses reservasi stok
// -1  = user sudah pernah membeli
// -2  = stok tidak mencukupi / habis
// -3  = key stok belum diinisialisasi
var reserveStockScript = redis.NewScript(`
local stockKey = KEYS[1]
local buyersKey = KEYS[2]
local leaderboardKey = KEYS[3]

local userId = ARGV[1]
local sku = ARGV[2]
local qty = tonumber(ARGV[3])

if redis.call("SISMEMBER", buyersKey, userId) == 1 then
    return -1
end

local stockStr = redis.call("GET", stockKey)
if not stockStr then
    return -3
end

local stock = tonumber(stockStr)
if stock < qty then
    return -2
end

redis.call("DECRBY", stockKey, qty)
redis.call("SADD", buyersKey, userId)
redis.call("ZINCRBY", leaderboardKey, qty, sku)
return 1
`)

// Rollback atomik jika insert order ke PostgreSQL gagal
var rollbackStockScript = redis.NewScript(`
local stockKey = KEYS[1]
local buyersKey = KEYS[2]
local leaderboardKey = KEYS[3]

local userId = ARGV[1]
local sku = ARGV[2]
local qty = tonumber(ARGV[3])

redis.call("INCRBY", stockKey, qty)
redis.call("SREM", buyersKey, userId)
redis.call("ZINCRBY", leaderboardKey, -qty, sku)
return 1
`)

type FlashSaleService struct {
	rdb  *redis.Client
	repo *repository.ProductRepo
}

func NewFlashSaleService(rdb *redis.Client, repo *repository.ProductRepo) *FlashSaleService {
	return &FlashSaleService{rdb: rdb, repo: repo}
}

// WarmupStock menyalin stok awal dari PostgreSQL ke Redis sebelum flash sale dimulai
func (s *FlashSaleService) WarmupStock(ctx context.Context) error {
	products, err := s.repo.ListAll(ctx)
	if err != nil {
		return err
	}
	pipe := s.rdb.Pipeline()
	for _, p := range products {
		pipe.Set(ctx, "flashsale:stock:"+p.SKU, p.Stock, 24*time.Hour)
	}
	_, err = pipe.Exec(ctx)
	return err
}

func (s *FlashSaleService) Checkout(ctx context.Context, userID, sku string, qty int) (string, error) {
	stockKey := "flashsale:stock:" + sku
	buyersKey := "flashsale:buyers:" + sku

	code, err := reserveStockScript.Run(
		ctx,
		s.rdb,
		[]string{stockKey, buyersKey, leaderboardKey},
		userID, sku, qty,
	).Int()
	if err != nil {
		return "", err
	}

	switch code {
	case -1:
		return "", ErrAlreadyBought
	case -2:
		return "", ErrOutOfStock
	case -3:
		return "", ErrStockNotLoaded
	}

	orderCode := "FS-" + uuid.NewString()[:8]
	if err := s.repo.InsertOrder(ctx, orderCode, userID, sku, qty); err != nil {
		// Kompensasi: kembalikan stok & hapus user dari Set jika DB gagal!
		_ = rollbackStockScript.Run(
			ctx,
			s.rdb,
			[]string{stockKey, buyersKey, leaderboardKey},
			userID, sku, qty,
		).Err()
		return "", fmt.Errorf("gagal menyimpan order ke DB: %w", err)
	}

	return orderCode, nil
}
```

## 2. Leaderboard Produk Terlaris Real-Time (`ZREVRANGE`)

Karena Lua Script di atas otomatis memanggil `ZINCRBY leaderboard:products:sold qty sku` di setiap checkout sukses, menampilkan Top 10 produk terlaris hanya butuh satu query `O(log N)` yang selesai di bawah 1 milidetik:

```go
type LeaderboardItem struct {
	Rank int     `json:"rank"`
	SKU  string  `json:"sku"`
	Sold float64 `json:"sold"`
}

func (s *FlashSaleService) TopProducts(ctx context.Context, limit int64) ([]LeaderboardItem, error) {
	results, err := s.rdb.ZRevRangeWithScores(ctx, leaderboardKey, 0, limit-1).Result()
	if err != nil {
		return nil, err
	}
	items := make([]LeaderboardItem, 0, len(results))
	for i, z := range results {
		items = append(items, LeaderboardItem{
			Rank: i + 1,
			SKU:  fmt.Sprintf("%v", z.Member),
			Sold: z.Score,
		})
	}
	return items, nil
}
```

## 3. Pola Distributed Lock Aman (`SET NX PX` + Lua Unlock)

Untuk tugas periodik lintas banyak replika server (misalnya cron rekonsiliasi pembayaran agar tidak dijalankan dua container secara bersamaan), gunakan **Distributed Lock** dengan token pemilik unik dan **Lua Unlock** (agar worker A tidak pernah menghapus lock yang sudah berpindah milik ke worker B setelah TTL habis):

```go
var unlockScript = redis.NewScript(`
if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("DEL", KEYS[1])
end
return 0
`)

func AcquireLock(ctx context.Context, rdb *redis.Client, key string, ttl time.Duration) (string, bool, error) {
	token := uuid.NewString()
	ok, err := rdb.SetNX(ctx, key, token, ttl).Result()
	return token, ok, err
}

func ReleaseLock(ctx context.Context, rdb *redis.Client, key, token string) error {
	return unlockScript.Run(ctx, rdb, []string{key}, token).Err()
}
```

## 4. Wiring Endpoint di `cmd/api/main.go`

```go
r.GET("/api/v1/products/:id", middleware.RateLimiter(rdb, 100, time.Minute), func(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "id tidak valid"})
		return
	}
	product, hit, err := catalogSvc.GetProduct(c.Request.Context(), id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	if hit {
		c.Header("X-Cache", "HIT")
	} else {
		c.Header("X-Cache", "MISS")
	}
	c.JSON(http.StatusOK, gin.H{"data": product})
})

r.POST("/api/v1/flash-sale/checkout", middleware.RateLimiter(rdb, 20, time.Minute), func(c *gin.Context) {
	var req struct {
		UserID string `json:"user_id" binding:"required"`
		SKU    string `json:"sku" binding:"required"`
		Qty    int    `json:"quantity" binding:"required,min=1,max=1"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	orderCode, err := flashSaleSvc.Checkout(c.Request.Context(), req.UserID, req.SKU, req.Qty)
	if err != nil {
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"order_code": orderCode, "status": "RESERVED"})
})

r.GET("/api/v1/leaderboard/top-products", func(c *gin.Context) {
	items, err := flashSaleSvc.TopProducts(c.Request.Context(), 10)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": items})
})
```

## Referensi Dokumentasi Resmi

- [Redis Distributed Locks with Redis](https://redis.io/docs/latest/develop/use/patterns/distributed-locks/)
- [Redis Sorted Sets (`ZREVRANGE` & `ZINCRBY`)](https://redis.io/docs/latest/develop/data-types/sorted-sets/)

## Challenge

### Challenge 1: Kenapa `ReleaseLock` Wajib Memakai Lua Script, Bukan `rdb.Del(ctx, key)` Biasa?

Jelaskan skenario race condition jika Worker A hanya memanggil `DEL lock:job` biasa setelah pekerjaan selesai.

<details>
<summary>Lihat solusi</summary>

Misalkan lock punya TTL 10 detik:
1. Worker A memegang lock, tetapi prosesnya lambat (12 detik).
2. Di detik ke-10, TTL habis dan Worker B berhasil mengambil lock baru.
3. Di detik ke-12, Worker A selesai lalu memanggil `DEL lock:job` -> Worker A tanpa sengaja **menghapus lock milik Worker B**, sehingga Worker C ikut masuk secara bersamaan!
Dengan mengecek `GET KEYS[1] == ARGV[1]` secara atomik di Lua Script, Worker A hanya menghapus lock jika token pemiliknya masih miliknya sendiri.

</details>

### Challenge 2: Sinkronisasi Stok Redis ke PostgreSQL Secara Asinkron

Pada trafik 10.000 checkout/detik, memanggil `repo.InsertOrder` langsung secara sinkron ke PostgreSQL masih bisa membuat DB kewalahan. Bagaimana cara meningkatkan skalabilitas langkah setelah Lua Script sukses?

<details>
<summary>Lihat solusi</summary>

Setelah Lua Script reservasi stok di Redis mengembalikan `1`, API cukup menerbitkan event `flashsale.order_reserved` ke **RabbitMQ** (atau **Redis Streams**) lalu langsung membalas `202 Accepted` ke pembeli. Worker di belakang layar kemudian menulis order secara batch ke PostgreSQL sesuai kapasitas DB.

</details>

## Ringkasan

- **Lua Script** menyatukan cek duplikat pembeli (`SISMEMBER`), cek stok, pengurangan stok (`DECRBY`), dan pembaruan leaderboard (`ZINCRBY`) menjadi satu operasi atomik tanpa overselling.
- Pola kompensasi (`rollbackStockScript`) menjaga konsistensi antara Redis dan PostgreSQL saat insert DB gagal.
- **Distributed Lock** yang aman selalu memakai `SET NX PX` dengan token unik + **Lua Unlock**.

Lanjut ke [Menjalankan Full Stack di Docker Compose, Benchmark, Monitoring, dan Best Practices Produksi](/blog/redis-dasar-08-docker-compose-monitoring-produksi).
