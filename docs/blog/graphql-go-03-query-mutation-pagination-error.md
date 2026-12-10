---
title: "Query, Mutation, Input Validation, Cursor Pagination (Relay Connection), & Structured Error Handling"
---

# Query, Mutation, Input Validation, Cursor Pagination (Relay Connection), & Structured Error Handling

Setelah `gqlgen` berjalan dengan data in-memory, sekarang kita naik kelas ke standar API produksi: **menghubungkan resolver ke PostgreSQL/Repository**, menerapkan **Cursor-Based Pagination (Relay Connection)** yang anti-duplikat saat data berubah, serta menangani **Structured GraphQL Errors** dengan kode error jelas!

## 1. Kenapa Cursor Pagination (Relay Connection) Menjadi Standar GraphQL?

Pagination klasik `OFFSET 1000 LIMIT 20` punya 2 cacat besar di produksi:
1. **Lambat di halaman dalam**: PostgreSQL tetap harus memindai & membuang 1.000 baris pertama (`O(offset)`).
2. **Item terduplikasi / terlewat**: jika ada 1 todo baru masuk saat user berpindah dari halaman 1 ke halaman 2, baris terakhir halaman 1 muncul ulang di halaman 2!

**Cursor-Based Pagination (Relay Specification)** memakai pointer `cursor` (biasanya Base64 dari `created_at + id`) dan query `WHERE (created_at, id) < ($cursorTime, $cursorID) LIMIT first + 1`: cepat **`O(log n)`** dengan composite index dan **tidak pernah duplikat**!

### Schema SDL Relay Connection (`graph/schema.graphqls`)

```graphql
type PageInfo {
  hasNextPage: Boolean!
  endCursor: String
}

type TodoEdge {
  cursor: String!
  node: Todo!
}

type TodoConnection {
  edges: [TodoEdge!]!
  pageInfo: PageInfo!
  totalCount: Int!
}

extend type Query {
  todosConnection(first: Int = 10, after: String, completed: Boolean): TodoConnection!
}
```

### Implementasi Cursor Encode/Decode & Query di Go

```go
package pagination

import (
	"encoding/base64"
	"fmt"
	"strings"
	"time"
)

func EncodeCursor(createdAt time.Time, id string) string {
	raw := fmt.Sprintf("%s|%s", createdAt.UTC().Format(time.RFC3339Nano), id)
	return base64.StdEncoding.EncodeToString([]byte(raw))
}

func DecodeCursor(cursor string) (time.Time, string, error) {
	b, err := base64.StdEncoding.DecodeString(cursor)
	if err != nil {
		return time.Time{}, "", fmt.Errorf("cursor tidak valid")
	}
	parts := strings.SplitN(string(b), "|", 2)
	if len(parts) != 2 {
		return time.Time{}, "", fmt.Errorf("format cursor salah")
	}
	ts, err := time.Parse(time.RFC3339Nano, parts[0])
	if err != nil {
		return time.Time{}, "", fmt.Errorf("timestamp cursor salah")
	}
	return ts, parts[1], nil
}
```

Di resolver `TodosConnection`:
1. Batasi `first` antara `1` hingga `50` (cegah client meminta `first: 1000000`!).
2. Query ke PostgreSQL mengambil **`first + 1` baris** (trik `LIMIT first + 1` untuk mengetahui `hasNextPage` tanpa query ekstra!).
3. Jika baris yang kembali `> first`, set `hasNextPage = true` dan potong slice menjadi `rows[:first]`.

## 2. Structured Error Handling di `gqlgen` (`gqlerror.Error`)

Di GraphQL, respon HTTP biasanya tetap `200 OK`, sementara detail kegagalan dikirim di array `errors`. Agar client Vue/React/Flutter bisa membedakan error validasi vs not found vs unauthenticated, selalu sertakan **`extensions.code`**!

Buat helper error terpusat (`graph/gqlerr/errors.go`):

```go
package gqlerr

import (
	"context"

	"github.com/99designs/gqlgen/graphql"
	"github.com/vektah/gqlparser/v2/gqlerror"
)

func BadInput(ctx context.Context, msg string, field string) *gqlerror.Error {
	return &gqlerror.Error{
		Path:    graphql.GetPath(ctx),
		Message: msg,
		Extensions: map[string]any{
			"code":  "BAD_USER_INPUT",
			"field": field,
		},
	}
}

func NotFound(ctx context.Context, resource string) *gqlerror.Error {
	return &gqlerror.Error{
		Path:    graphql.GetPath(ctx),
		Message: resource + " tidak ditemukan",
		Extensions: map[string]any{
			"code": "NOT_FOUND",
		},
	}
}

func Unauthenticated(ctx context.Context) *gqlerror.Error {
	return &gqlerror.Error{
		Path:    graphql.GetPath(ctx),
		Message: "Silakan login terlebih dahulu",
		Extensions: map[string]any{
			"code": "UNAUTHENTICATED",
		},
	}
}
```

Pemakaiannya di resolver sangat bersih:

```go
func (r *mutationResolver) CreateTodo(ctx context.Context, input model.CreateTodoInput) (*model.Todo, error) {
	title := strings.TrimSpace(input.Title)
	if len(title) < 3 || len(title) > 120 {
		return nil, gqlerr.BadInput(ctx, "Judul todo harus antara 3 hingga 120 karakter", "title")
	}
	return r.todoService.Create(ctx, title, input.Priority)
}
```

### Menyembunyikan Error Internal SQL di `SetErrorPresenter`

Pasang custom Error Presenter pada server `gqlgen` agar error internal tak terduga (seperti pesan koneksi Postgres) **tidak pernah bocor ke klien**, melainkan hanya dicatat di log server:

```go
srv.SetErrorPresenter(func(ctx context.Context, e error) *gqlerror.Error {
	err := graphql.DefaultErrorPresenter(ctx, e)
	if err.Extensions == nil || err.Extensions["code"] == nil {
		// Error tak dikenal (misal SQL error) -> log internal, samarkan pesan untuk klien!
		log.Printf("[GraphQL Internal Error] path=%v err=%v", err.Path, e)
		err.Message = "Terjadi kesalahan internal server"
		err.Extensions = map[string]any{"code": "INTERNAL_SERVER_ERROR"}
	}
	return err
})
```

## Referensi Dokumentasi Resmi

- [GraphQL Pagination Best Practices (Connections & Cursors)](https://graphql.org/learn/pagination/)
- [gqlgen Error Handling & Custom Error Presenter](https://gqlgen.com/reference/errors/)

## Challenge

### Challenge 1: Kenapa Kita Mengambil `LIMIT first + 1` pada Cursor Pagination?

Apa manfaat trik meminta `first + 1` baris dari PostgreSQL dibanding meminta `first` baris lalu menjalankan `SELECT COUNT(*)`?

<details>
<summary>Lihat solusi</summary>

Jika client meminta `first = 10`, kita query `LIMIT 11`: bila database mengembalikan 11 baris, kita langsung tahu 100% pasti masih ada halaman berikutnya (`hasNextPage = true`) lalu kita kembalikan 10 baris pertama saja! Trik ini menghindari `SELECT COUNT(*)` yang sangat mahal pada tabel berjuta-juta baris.

</details>

### Challenge 2: Tambahkan Batas Maksimum `first` pada Resolver `TodosConnection`

Apa risiko jika `todosConnection(first: 999999)` dibiarkan tanpa validasi, dan bagaimana memperbaikinya?

<details>
<summary>Lihat solusi</summary>

Client bisa menarik seluruh isi tabel sekaligus dan menyebabkan CPU/RAM spike (DoS). Selalu validasi dan batasi `first`:

```go
limit := 10
if first != nil {
	if *first < 1 || *first > 50 {
		return nil, gqlerr.BadInput(ctx, "Parameter first harus antara 1 sampai 50", "first")
	}
	limit = *first
}
```

</details>

## Ringkasan

- Terapkan **Cursor Pagination (Relay Connection)** dengan trik `LIMIT first + 1` untuk pagination cepat `O(log n)` tanpa duplikasi item.
- Gunakan **`gqlerror.Error`** dengan `extensions.code` dan pasang **`SetErrorPresenter`** agar error SQL internal tidak pernah bocor ke klien.

Lanjut ke [Masalah N+1 Query di GraphQL & Solusi Produksi dengan DataLoader (Batching + Caching per Request)](/blog/graphql-go-04-n-plus-one-dataloader-optimasi).
