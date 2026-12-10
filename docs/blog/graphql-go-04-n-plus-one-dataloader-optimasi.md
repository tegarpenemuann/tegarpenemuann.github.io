---
title: "Masalah N+1 Query di GraphQL & Solusi Produksi dengan DataLoader (Batching + Caching per Request)"
---

# Masalah N+1 Query di GraphQL & Solusi Produksi dengan DataLoader (Batching + Caching per Request)

Jika ada satu masalah performa yang **wajib dikuasai** setiap developer GraphQL sebelum naik ke produksi, itu adalah **N+1 Query Problem**. Tanpa DataLoader, sebuah query GraphQL sederhana yang mengambil 100 todo beserta penulisnya akan menembak **101 query SQL terpisah** ke PostgreSQL dan melumpuhkan database!

## 1. Membedah Terjadinya N+1 Query di GraphQL

Lihat query client berikut:

```graphql
query {
  todos {        # 1 query: SELECT * FROM todos LIMIT 100
    id
    title
    author {     # Dipanggil 100x oleh gqlgen!
      id
      name       # 100 query: SELECT * FROM users WHERE id = $1 !!
    }
  }
}
```

Kenapa itu terjadi? Karena setiap field resolver `todoResolver.Author(ctx, todo)` berjalan **independen** untuk masing-masing objek `Todo` tanpa tahu bahwa ada 99 objek `Todo` lain di request yang sama yang juga butuh data `User`!

## 2. Cara Kerja DataLoader (Batching + Per-Request Memoization)

**DataLoader** memecahkan N+1 dengan 2 mekanisme jenius dalam satu request HTTP:
1. **Batching (Penggabungan)**: semua pemanggilan `loaders.UserByID.Load(ctx, todo.AuthorID)` dalam jeda waktu sangat singkat (misal `1-2 ms`) dikumpulkan menjadi 1 array ID unik `["u1", "u2", "u3"]`, lalu dieksekusi dengan **1 query SQL tunggal**: `SELECT * FROM users WHERE id = ANY($1)`!
2. **Per-Request Caching**: jika 40 todo ditulis oleh `"u1"`, DataLoader hanya meminta `"u1"` **1 kali** ke database dan langsung mengembalikan hasil dari cache request untuk 39 todo lainnya!

> **Peringatan KRUSIAL**: **DataLoader WAJIB dibuat baru di setiap HTTP request (via middleware `context.Context`)**, **TIDAK BOLEH** disimpan sebagai singleton global! DataLoader global akan membocorkan data rahasia antar user dan menyajikan data basi (*stale cache*) selamanya!

## 3. Implementasi DataLoader di Go (`graph/dataloader/loaders.go`)

Install library DataLoader generasi modern dengan Go Generics (`vikstrous/dataloadgen`):

```bash
go get github.com/vikstrous/dataloadgen
```

Buat `graph/dataloader/loaders.go`:

```go
package dataloader

import (
	"context"
	"net/http"
	"time"

	"github.com/vikstrous/dataloadgen"
	"graphql-go-todo/graph/model"
)

type ctxKey string

const loadersKey ctxKey = "dataloaders"

type UserRepo interface {
	FindByIDs(ctx context.Context, ids []string) ([]*model.User, error)
}

type Loaders struct {
	UserByID *dataloadgen.Loader[string, *model.User]
}

func NewLoaders(userRepo UserRepo) *Loaders {
	userBatcher := func(ctx context.Context, keys []string) ([]*model.User, []error) {
		// 1 query batch tunggal: SELECT id, name, email FROM users WHERE id = ANY($1)
		users, err := userRepo.FindByIDs(ctx, keys)
		if err != nil {
			errs := make([]error, len(keys))
			for i := range errs {
				errs[i] = err
			}
			return nil, errs
		}

		// PENTING: hasil slice HARUS urut 1-ke-1 persis mengikuti urutan `keys`!
		userByID := make(map[string]*model.User, len(users))
		for _, u := range users {
			userByID[u.ID] = u
		}

		ordered := make([]*model.User, len(keys))
		for i, id := range keys {
			ordered[i] = userByID[id]
		}
		return ordered, nil
	}

	return &Loaders{
		UserByID: dataloadgen.NewLoader(
			userBatcher,
			dataloadgen.WithWait(2*time.Millisecond), // tunggu 2ms kumpulkan semua ID di level yang sama
		),
	}
}

// Middleware menyuntikkan instance Loaders BARU ke context tiap HTTP request!
func Middleware(userRepo UserRepo, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		loaders := NewLoaders(userRepo)
		ctx := context.WithValue(r.Context(), loadersKey, loaders)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func For(ctx context.Context) *Loaders {
	return ctx.Value(loadersKey).(*Loaders)
}
```

## 4. Memakai DataLoader di Field Resolver `Author()`

Di `graph/schema.resolvers.go`, resolver berubah menjadi cuma 1 baris super bersih:

```go
func (r *todoResolver) Author(ctx context.Context, obj *model.Todo) (*model.User, error) {
	return dataloader.For(ctx).UserByID.Load(ctx, obj.AuthorID)
}
```

Dan di `server.go`, bungkus handler GraphQL dengan `dataloader.Middleware`:

```go
http.Handle("/query", dataloader.Middleware(userRepo, srv))
```

Hasilnya langsung terlihat di log SQL PostgreSQL:
- **Sebelum DataLoader**: `101 queries` (`~180 ms`)
- **Sesudah DataLoader**: **`2 queries`** (`SELECT * FROM todos` + `SELECT * FROM users WHERE id = ANY($1)` -> `~4 ms`!)

## Referensi Dokumentasi Resmi

- [gqlgen Official Guide: Optimizing N+1 Database Queries Using Dataloaders](https://gqlgen.com/reference/dataloaders/)
- [vikstrous/dataloadgen (Generic Go DataLoader)](https://github.com/vikstrous/dataloadgen)

## Challenge

### Challenge 1: Kenapa Urutan Slice Return dari `userBatcher` Wajib Persis Sama dengan Urutan `keys`?

Apa bug aneh yang terjadi jika PostgreSQL mengembalikan baris dalam urutan `[u3, u1, u2]` sementara `keys` adalah `["u1", "u2", "u3"]`, lalu kita langsung mengembalikan hasil query tanpa menyusunnya ulang lewat `map[string]*model.User`?

<details>
<summary>Lihat solusi</summary>

DataLoader memetakan hasil ke masing-masing pemanggil berdasarkan **indeks posisi** (`keys[0] -> results[0]`). Jika urutan tidak dicocokkan dengan `keys`, maka Todo milik `u1` akan salah menampilkan nama `u3` sebagai penulisnya! Inilah alasan kita selalu membangun `map[string]*model.User` lalu mengisi `ordered[i] = userByID[id]` dalam `O(k)`.

</details>

### Challenge 2: Kenapa DataLoader Tidak Boleh Dibuat Sekali di `main()` (Global Singleton)?

Sebutkan 2 masalah fatal bila `loaders := NewLoaders(userRepo)` dibuat sekali di `main()` dan dipakai bersama oleh seluruh request HTTP.

<details>
<summary>Lihat solusi</summary>

1. **Stale data & memory leak**: cache internal DataLoader akan menyimpan data user selamanya di RAM tanpa pernah kedaluwarsa meski user sudah mengubah nama/emailnya!
2. **Kebocoran data lintas user (Security)**: jika sebuah loader memuat data sensitif berbasis hak akses User A, User B bisa ikut menerima data dari cache yang sama.

</details>

## Ringkasan

- N+1 Query adalah musuh nomor 1 performa GraphQL pada field relasi.
- Gunakan **DataLoader per-request** (via HTTP middleware + `context.Context`) untuk menggabungkan puluhan lookup menjadi **1 query batch `WHERE id = ANY($1)`** dan memastikan urutan hasil cocok 1:1 dengan `keys`.

Lanjut ke [Autentikasi & Otorisasi GraphQL di Go: Custom `@auth` Directive, `HttpOnly` Cookie Middleware, & Role-Based Access](/blog/graphql-go-05-auth-directives-httponly-cookie).
