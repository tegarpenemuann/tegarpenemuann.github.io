---
title: "Setup GraphQL di Golang dengan gqlgen (Schema-First, Code Generation, & GraphQL Playground)"
---

# Setup GraphQL di Golang dengan `gqlgen` (Schema-First, Code Generation, & GraphQL Playground)

Di ekosistem Go, library standar emas untuk membangun server GraphQL adalah **`gqlgen`** (`github.com/99designs/gqlgen`). Berbeda dari library berbasis *runtime reflection* yang lambat dan penuh `map[string]any`, **`gqlgen` menganut pendekatan Schema-First + Code Generation**: kamu menulis kontrak di `.graphqls`, lalu `gqlgen` men-generate kode Go 100% **type-safe** yang langsung dicek oleh compiler Go!

## 1. Inisialisasi Proyek Go & Scaffold `gqlgen`

Buat folder proyek baru dan jalankan generator `gqlgen`:

```bash
mkdir graphql-go-todo
cd graphql-go-todo
go mod init graphql-go-todo

# Buat tools.go agar dependency CLI gqlgen terlacak di go.mod
go get github.com/99designs/gqlgen
go run github.com/99designs/gqlgen init
```

`gqlgen init` otomatis menciptakan struktur proyek rapi:

```text
graphql-go-todo/
├── gqlgen.yml                   # Konfigurasi code generator & model binding
├── server.go                    # Entry point HTTP server + Playground
└── graph/
    ├── schema.graphqls          # Kontrak GraphQL SDL (sumber kebenaran!)
    ├── generated.go             # Runtime eksekusi hasil generate (JANGAN diedit manual!)
    ├── model/
    │   └── models_gen.go        # Struct Go hasil generate dari SDL
    ├── resolver.go              # Dependency Injection struct (DB, Service, DataLoader)
    └── schema.resolvers.go      # Tempat kita menulis logika bisnis resolver!
```

## 2. Mendefinisikan Schema (`graph/schema.graphqls`)

Edit `graph/schema.graphqls`:

```graphql
enum Priority {
  LOW
  MEDIUM
  HIGH
}

type User {
  id: ID!
  name: String!
  email: String!
}

type Todo {
  id: ID!
  title: String!
  completed: Boolean!
  priority: Priority!
  author: User!
}

input CreateTodoInput {
  title: String!
  priority: Priority = MEDIUM
  authorId: ID!
}

type Query {
  todos(completed: Boolean): [Todo!]!
  todo(id: ID!): Todo
}

type Mutation {
  createTodo(input: CreateTodoInput!): Todo!
  toggleTodo(id: ID!): Todo!
}
```

## 3. Memisahkan Entity Model Domain (`graph/model/todo.go`)

Trik penting `gqlgen`: field `author: User!` di `Todo` sebaiknya di-resolve secara lazy (hanya jika client benar-benar meminta field `author { name }`!), bukan selalu diisi di struct `Todo`. Caranya: buat struct `Todo` sendiri berisi `AuthorID string` dan daftarkan di `gqlgen.yml`:

```go
// graph/model/todo.go
package model

type Todo struct {
	ID        string   `json:"id"`
	Title     string   `json:"title"`
	Completed bool     `json:"completed"`
	Priority  Priority `json:"priority"`
	AuthorID  string   `json:"authorId"` // disimpan internal, dipakai field resolver Author()!
}
```

Di `gqlgen.yml`:

```yaml
models:
  Todo:
    model: graphql-go-todo/graph/model.Todo
```

Jalankan ulang code generator setiap kali mengubah `.graphqls` atau `gqlgen.yml`:

```bash
go run github.com/99designs/gqlgen generate
```

`gqlgen` otomatis mendeteksi bahwa struct `model.Todo` tidak memiliki field `Author *User`, lalu men-generate **field resolver `func (r *todoResolver) Author(ctx, obj *model.Todo) (*model.User, error)`** yang **hanya dipanggil saat query meminta `author`**!

## 4. Menulis Dependency Injection & Resolver (`graph/resolver.go` & `schema.resolvers.go`)

Di `graph/resolver.go` (simpan DB/store/service di struct `Resolver`):

```go
package graph

import (
	"sync"
	"graphql-go-todo/graph/model"
)

type Resolver struct {
	mu    sync.RWMutex
	users map[string]*model.User
	todos []*model.Todo
}

func NewResolver() *Resolver {
	return &Resolver{
		users: map[string]*model.User{
			"u1": {ID: "u1", Name: "Alya Putri", Email: "alya@example.com"},
		},
		todos: []*model.Todo{
			{ID: "t1", Title: "Setup gqlgen Go", Completed: true, Priority: model.PriorityHigh, AuthorID: "u1"},
		},
	}
}
```

Di `graph/schema.resolvers.go`:

```go
func (r *mutationResolver) CreateTodo(ctx context.Context, input model.CreateTodoInput) (*model.Todo, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	prio := model.PriorityMedium
	if input.Priority != nil {
		prio = *input.Priority
	}

	todo := &model.Todo{
		ID:        fmt.Sprintf("t%d", len(r.todos)+1),
		Title:     strings.TrimSpace(input.Title),
		Completed: false,
		Priority:  prio,
		AuthorID:  input.AuthorID,
	}
	r.todos = append(r.todos, todo)
	return todo, nil
}

func (r *queryResolver) Todos(ctx context.Context, completed *bool) ([]*model.Todo, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	res := make([]*model.Todo, 0, len(r.todos))
	for _, t := range r.todos {
		if completed != nil && t.Completed != *completed {
			continue
		}
		res = append(res, t)
	}
	return res, nil
}

// Lazy Field Resolver: hanya terpanggil jika client meminta field `author`!
func (r *todoResolver) Author(ctx context.Context, obj *model.Todo) (*model.User, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.users[obj.AuthorID], nil
}
```

## 5. Menjalankan Server & Menguji di GraphQL Playground

```bash
go run server.go
```

Buka **`http://localhost:8080`** di browser -> GraphQL Playground langsung aktif! Coba jalankan query `todos { id title author { name } }` dan mutation `createTodo` untuk melihat hasilnya secara live.

## Referensi Dokumentasi Resmi

- [gqlgen Official Getting Started Guide](https://gqlgen.com/getting-started/)
- [gqlgen Configuration (`gqlgen.yml` & Custom Models)](https://gqlgen.com/config/)

## Challenge

### Challenge 1: Kenapa Memisahkan `AuthorID` ke Field Resolver `Author()` Menghemat Query Database?

Jelaskan apa yang terjadi di database ketika client mengirim query `{ todos { id title } }` (tanpa `author`) pada model dengan field resolver lazy dibanding selalu melakukan `JOIN users`.

<details>
<summary>Lihat solusi</summary>

Saat client hanya meminta `id` dan `title`, `gqlgen` **sama sekali tidak memanggil method `todoResolver.Author()`**! Jadi query ke tabel `users` otomatis dilewati 100%, menghemat CPU, I/O database, dan ukuran payload jaringan.

</details>

### Challenge 2: Kenapa File `graph/generated.go` Tidak Boleh Diedit Manual?

Apa yang terjadi pada perubahan manual di `graph/generated.go` saat perintah `gqlgen generate` dijalankan lagi?

<details>
<summary>Lihat solusi</summary>

`graph/generated.go` dan `graph/model/models_gen.go` akan **ditimpa ulang seluruhnya** setiap kali `gqlgen generate` dijalankan! Seluruh kode buatan kita harus ditempatkan di `graph/resolver.go`, `graph/schema.resolvers.go`, atau file model kustom tersendiri yang diikat lewat `gqlgen.yml`.

</details>

## Ringkasan

- `gqlgen` mengonversi kontrak `.graphqls` menjadi kode Go 100% type-safe tanpa runtime reflection lambat.
- Gunakan struct model kustom (`AuthorID`) agar relasi berat (`Author()`) di-resolve secara lazy hanya bila diminta client.

Lanjut ke [Query, Mutation, Input Validation, Cursor Pagination (Relay Connection), & Structured Error Handling](/blog/graphql-go-03-query-mutation-pagination-error).
