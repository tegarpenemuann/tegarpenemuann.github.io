---
title: "Integrasi Redis di Go (go-redis/v9): Cache-Aside, Cache Invalidation, dan Cache Stampede"
---

# Integrasi Redis di Go (`go-redis/v9`): Cache-Aside, Cache Invalidation, dan Cache Stampede

Setelah menguasai Redis lewat CLI dan Docker Compose, sekarang kita menghubungkan aplikasi backend Go menggunakan library resmi **`github.com/redis/go-redis/v9`**. Kita tidak hanya belajar `Get`/`Set`, tetapi juga menerapkan pola **Cache-Aside**, **Cache Invalidation**, serta mencegah bencana produksi bernama **Cache Stampede** menggunakan `singleflight`.

## Setup Client `go-redis/v9` dengan Connection Pool

Pasang package resmi `go-redis/v9` dan `singleflight`:

```bash
go get github.com/redis/go-redis/v9
go get golang.org/x/sync/singleflight
```

Buat helper koneksi `internal/cache/redis.go`. Satu `*redis.Client` bersifat **thread-safe** dan sudah mengelola connection pool secara otomatis (buat sekali di `main.go` dan inject ke seluruh service):

```go
package cache

import (
	"context"
	"fmt"
	"time"

	"github.com/redis/go-redis/v9"
)

func NewRedisClient(addr, password string, db int) (*redis.Client, error) {
	rdb := redis.NewClient(&redis.Options{
		Addr:         addr,
		Password:     password,
		DB:           db,
		PoolSize:     20,
		MinIdleConns: 5,
		DialTimeout:  5 * time.Second,
		ReadTimeout:  2 * time.Second,
		WriteTimeout: 2 * time.Second,
	})

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := rdb.Ping(ctx).Err(); err != nil {
		return nil, fmt.Errorf("gagal konek Redis: %w", err)
	}
	return rdb, nil
}
```

## Pola Cache-Aside (Lazy Loading) + Graceful Fallback

Alur standar **Cache-Aside** saat membaca detail produk `GET /api/v1/products/:id`:

```text
1. Cek Redis key "product:detail:<id>"
      |-- HIT  --> langsung kembalikan JSON (~0.5 ms)
      |-- MISS --> Query PostgreSQL (~15 ms)
                     --> Simpan hasil ke Redis dengan TTL + Jitter
                     --> Kembalikan hasil ke client
```

> **Best Practice Resiliensi**: jika server Redis sedang down sementara, layanan katalog sebaiknya **tetap melayani dari PostgreSQL** (log warning, jangan langsung return `500` ke pengguna!).

## Mencegah Cache Stampede dengan `singleflight` dan TTL Jitter

Bayangkan produk populer (iPhone/Laptop flash sale) diakses 2.000 request per detik. Tepat pada detik ke-300 saat TTL cache habis, **seluruh 2.000 request mengalami cache miss secara bersamaan** dan menghantam PostgreSQL secara serentak (**Cache Stampede / Thundering Herd**)!

Dua langkah ampuh mencegahnya:

1. **`golang.org/x/sync/singleflight`**: memastikan hanya **1 goroutine** per key yang menembak PostgreSQL, sementara 1.999 goroutine lainnya menunggu hasil yang sama di memori!
2. **TTL Jitter**: tambahkan durasi acak kecil (misal 5 menit + acak 0 sampai 60 detik) agar ribuan key katalog tidak pernah kedaluwarsa di detik yang persis sama.

Implementasi lengkap di Go:

```go
package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math/rand/v2"
	"time"

	"github.com/redis/go-redis/v9"
	"golang.org/x/sync/singleflight"
)

const notFoundSentinel = "__NOT_FOUND__"

type Product struct {
	ID    int64  `json:"id"`
	SKU   string `json:"sku"`
	Name  string `json:"name"`
	Price int64  `json:"price"`
	Stock int    `json:"stock"`
}

type ProductRepository interface {
	FindByID(ctx context.Context, id int64) (*Product, error)
	UpdatePrice(ctx context.Context, id int64, price int64) (*Product, error)
}

var ErrProductNotFound = errors.New("produk tidak ditemukan")

type ProductService struct {
	repo ProductRepository
	rdb  *redis.Client
	sf   singleflight.Group
}

func NewProductService(repo ProductRepository, rdb *redis.Client) *ProductService {
	return &ProductService{repo: repo, rdb: rdb}
}

func productCacheKey(id int64) string {
	return fmt.Sprintf("product:detail:%d", id)
}

func (s *ProductService) GetByID(ctx context.Context, id int64) (*Product, error) {
	key := productCacheKey(id)

	// 1. Cek cache di Redis
	cached, err := s.rdb.Get(ctx, key).Result()
	if err == nil {
		if cached == notFoundSentinel {
			return nil, ErrProductNotFound // cegah Cache Penetration!
		}
		var p Product
		if unmarshalErr := json.Unmarshal([]byte(cached), &p); unmarshalErr == nil {
			return &p, nil
		}
	} else if !errors.Is(err, redis.Nil) {
		log.Printf("[Cache] Redis error pada key=%s, fallback ke DB: %v", key, err)
	}

	// 2. Cache miss -> gunakan singleflight agar hanya 1 query DB per key
	val, err, _ := s.sf.Do(key, func() (any, error) {
		product, dbErr := s.repo.FindByID(ctx, id)
		if errors.Is(dbErr, ErrProductNotFound) {
			// Simpan sentinel singkat (60 detik) untuk menahan serangan ID palsu
			_ = s.rdb.Set(ctx, key, notFoundSentinel, 60*time.Second).Err()
			return nil, ErrProductNotFound
		}
		if dbErr != nil {
			return nil, dbErr
		}

		if bytes, mErr := json.Marshal(product); mErr == nil {
			ttl := 5*time.Minute + time.Duration(rand.IntN(60))*time.Second
			_ = s.rdb.Set(ctx, key, bytes, ttl).Err()
		}
		return product, nil
	})
	if err != nil {
		return nil, err
	}
	return val.(*Product), nil
}

// Cache Invalidation: update DB dulu, baru hapus key cache
func (s *ProductService) UpdatePrice(ctx context.Context, id int64, price int64) (*Product, error) {
	updated, err := s.repo.UpdatePrice(ctx, id, price)
	if err != nil {
		return nil, err
	}
	if delErr := s.rdb.Del(ctx, productCacheKey(id)).Err(); delErr != nil {
		log.Printf("[Cache] gagal invalidasi key=%s: %v", productCacheKey(id), delErr)
	}
	return updated, nil
}
```

## Referensi Dokumentasi Resmi

- [Dokumentasi Resmi `go-redis/v9`](https://redis.uptrace.dev/)
- [Go `golang.org/x/sync/singleflight`](https://pkg.go.dev/golang.org/x/sync/singleflight)

## Challenge

### Challenge 1: Kenapa Update DB Dulu Baru Hapus Cache (Bukan Sebaliknya)?

Di method `UpdatePrice`, mengapa kita memanggil `s.repo.UpdatePrice(...)` terlebih dahulu lalu `s.rdb.Del(...)`, bukan menghapus cache sebelum update database?

<details>
<summary>Lihat solusi</summary>

Jika kita menghapus cache **sebelum** update database:
1. Request A menghapus cache.
2. Sebelum Request A selesai menulis ke DB, Request B membaca cache (MISS), membaca nilai **lama** dari DB, lalu menyimpannya kembali ke Redis.
3. Request A selesai update DB -> hasil akhirnya cache berisi data lama (stale) sampai TTL habis!
Dengan meng-update DB lebih dulu lalu menghapus cache, peluang data stale jauh lebih kecil.

</details>

### Challenge 2: Apa Itu Cache Penetration dan Bagaimana Kode di Atas Mengatasinya?

Jelaskan serangan **Cache Penetration** dan peran konstanta `notFoundSentinel` pada kode `GetByID`.

<details>
<summary>Lihat solusi</summary>

**Cache Penetration** terjadi saat attacker terus-menerus menembak ribuan request dengan ID yang tidak ada di database (misal `/products/99999999`). Karena tidak pernah ada di cache maupun DB, setiap request lolos menembus PostgreSQL. Dengan menyimpan sentinel `"__NOT_FOUND__"` di Redis ber-TTL singkat (60 detik), request ulang untuk ID palsu tersebut langsung ditolak dari Redis tanpa menyentuh PostgreSQL.

</details>

## Ringkasan

- Satu `*redis.Client` di `go-redis/v9` aman dipakai paralel di seluruh goroutine karena sudah dilengkapi connection pool.
- Pola **Cache-Aside** + **`singleflight`** + **TTL jitter** + **not-found sentinel** melindungi PostgreSQL dari lonjakan traffic, Cache Stampede, dan Cache Penetration.
- Saat data berubah (`PUT`/`DELETE`), selalu update database terlebih dahulu baru lakukan `DEL` pada key cache terkait.

Lanjut ke [Rate Limiting, Pipeline, Transaction, dan Atomic Lua Script di Redis](/blog/redis-dasar-05-rate-limiting-pipeline-lua).
