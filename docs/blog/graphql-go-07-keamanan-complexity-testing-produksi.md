---
title: "Keamanan GraphQL Produksi (Query Depth & Complexity Limit, Persisted Queries, Testing, & Checklist Deploy)"
---

# Keamanan GraphQL Produksi (Query Depth & Complexity Limit, Persisted Queries, Testing, & Checklist Deploy)

Karena GraphQL memberi klien kebebasan menyusun bentuk query sendiri, **kebebasan ini juga membuka vektor serangan DoS khusus GraphQL** yang tidak ada di REST! Di bagian penutup ini kita memasang benteng keamanan produksi pada server `gqlgen` serta menulis unit/integration test otomatis yang cepat.

## 1. Mencegah Serangan Deep Nested Query DoS dengan `FixedComplexityLimit`

Bayangkan penyerang mengirim 1 request query siklik sedalam 15 level seperti ini:

```graphql
query Attack {
  todos {
    author {
      todos {
        author {
          todos { id title } # berulang 15x -> jutaan objek dalam 1 request!
        }
      }
    }
  }
}
```

Di `gqlgen`, aktifkan **`extension.FixedComplexityLimit`** dan bobot kompleksitas kustom agar query eksponensial langsung ditolak **sebelum 1 resolver pun sempat dijalankan**:

```go
import "github.com/99designs/gqlgen/graphql/handler/extension"

// 1. Batasi skor kompleksitas total maksimal 100 per query!
srv.Use(extension.FixedComplexityLimit(100))

// 2. Beri bobot dinamis berdasarkan argumen `first` (pagination) di gqlgen Config!
cfg.Complexity.Query.TodosConnection = func(childComplexity int, first *int, after *string, completed *bool) int {
	limit := 10
	if first != nil && *first > 0 {
		limit = *first
	}
	return limit * childComplexity
}
```

Jika client meminta `todosConnection(first: 50)` dengan 5 sub-field (`50 * 5 = 250 > 100`), `gqlgen` langsung menolak seketika: `operation has complexity 250, which exceeds the limit of 100`!

## 2. Automatic Persisted Queries (APQ) & Mematikan Introspection di Produksi

- **Matikan Introspection di Produksi**: jangan biarkan publik mengunduh seluruh peta schema internalmu! Hanya aktifkan `extension.Introspection{}` saat `APP_ENV != "production"`.
- **Automatic Persisted Queries (APQ)**: mengizinkan client mengirim hash SHA-256 query (sangat kecil, ~64 byte!) alih-alih string query 5 KB berulang-ulang, sekaligus membuka peluang HTTP GET caching di CDN:

```go
if os.Getenv("APP_ENV") != "production" {
	srv.Use(extension.Introspection{})
}

srv.Use(extension.AutomaticPersistedQuery{
	Cache: lru.New[string](500),
})
```

## 3. Testing GraphQL Resolver & Full Schema dengan `gqlgen/client`

`gqlgen` menyediakan package **`github.com/99designs/gqlgen/client`** sehingga kamu bisa mengetes seluruh pipeline (parsing SDL, validasi tipe, `@auth` directive, hingga resolver!) langsung in-memory dalam milidetik:

```go
package graph_test

import (
	"testing"

	"github.com/99designs/gqlgen/client"
	"github.com/99designs/gqlgen/graphql/handler"
	"graphql-go-todo/graph"
	"graphql-go-todo/graph/generated"
)

func TestCreateAndListTodos(t *testing.T) {
	srv := handler.NewDefaultServer(
		generated.NewExecutableSchema(generated.Config{Resolvers: graph.NewResolver()}),
	)
	c := client.New(srv)

	// 1. Jalankan Mutation createTodo
	var createResp struct {
		CreateTodo struct {
			ID    string
			Title string
		}
	}
	c.MustPost(`
		mutation($title: String!) {
			createTodo(input: { title: $title, authorId: "u1" }) {
				id
				title
			}
		}
	`, &createResp, client.Var("title", "Tulis test gqlgen"))

	if createResp.CreateTodo.Title != "Tulis test gqlgen" {
		t.Fatalf("judul tidak cocok: %+v", createResp.CreateTodo)
	}

	// 2. Verifikasi Query todos + nested author
	var listResp struct {
		Todos []struct {
			Title  string
			Author struct{ Name string }
		}
	}
	c.MustPost(`query { todos { title author { name } } }`, &listResp)

	if len(listResp.Todos) < 2 {
		t.Fatalf("expected >= 2 todos, got %d", len(listResp.Todos))
	}
}
```

Jalankan bersama race detector:

```bash
go test -v -race ./...
```

## 4. Checklist Produksi GraphQL di Go

- **DataLoader per-request** terpasang pada semua relasi 1-to-N / N-to-1 (nol N+1 query).
- **`FixedComplexityLimit`** & batas `first` pagination aktif (anti Deep Query DoS).
- **Introspection & Playground** dimatikan saat `APP_ENV=production`.
- **`SetErrorPresenter`** menyamarkan pesan error SQL internal.
- **`HttpOnly` Cookie + `@auth` Directive + Ownership Check** terverifikasi lewat unit test.
- **Monitoring**: catat durasi per nama operasi (`graphql.GetOperationContext(ctx).OperationName`) ke Prometheus agar query yang lambat langsung terlacak!

## Referensi Dokumentasi Resmi

- [gqlgen Query Complexity Analysis](https://gqlgen.com/reference/complexity/)
- [OWASP GraphQL Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/GraphQL_Cheat_Sheet.html)

## Challenge

### Challenge 1: Kenapa Mematikan GraphQL Playground & Introspection di Produksi Sangat Direkomendasikan?

Apa informasi sensitif yang diekspos jika `extension.Introspection{}` tetap menyala di server produksi publik?

<details>
<summary>Lihat solusi</summary>

Introspection (`__schema`) memungkinkan siapa saja mengunduh daftar lengkap seluruh tipe, field internal, argumen, dan mutation admin (misal `forceDeleteUser`, `exportAllBilling`) dalam 1 request, mempermudah penyerang memetakan permukaan serangan API kamu.

</details>

### Challenge 2: Bagaimana Cara Menguji Directive `@auth` di `gqlgen/client`?

Jika mutation `createTodo` dilindungi `@auth` yang membaca `CurrentUser` dari `context.Context`, bagaimana menyuntikkan user palsu dalam unit test `client.New(srv)`?

<details>
<summary>Lihat solusi</summary>

Gunakan **`client.AddHeader`** (untuk cookie/header) atau bungkus `srv` dengan middleware test kecil yang menyisipkan `CurrentUser` ke `r.Context()` sebelum diserahkan ke `client.New(testHandler)`, lalu tulis 2 test case: satu tanpa user (harus mengembalikan error `UNAUTHENTICATED`) dan satu dengan user sah (harus sukses).

</details>

## Ringkasan Seri Belajar GraphQL dengan Golang

Selamat! Kamu telah menuntaskan seluruh 7 bagian **Belajar GraphQL Zero to Hero & Implementasi Golang (`gqlgen`)**:
- **Fondasi & Setup**: SDL, perbandingan REST/GraphQL/gRPC, `gqlgen` schema-first codegen, & lazy field resolvers.
- **Produksi & Performa**: Relay Cursor Pagination, Structured Errors (`gqlerror`), solusi N+1 Query dengan **DataLoader per-request**, **`HttpOnly` Cookie + `@auth` Directive**, real-time **Subscriptions WebSocket**, serta **Query Complexity Limit** dan testing `gqlgen/client`.

Kembali ke [Daftar Artikel Blog](/blog/).
