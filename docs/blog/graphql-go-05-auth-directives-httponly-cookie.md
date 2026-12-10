---
title: "Autentikasi & Otorisasi GraphQL di Go: Custom @auth Directive, HttpOnly Cookie Middleware, & Role-Based Access"
---

# Autentikasi & Otorisasi GraphQL di Go: Custom `@auth` Directive, `HttpOnly` Cookie Middleware, & Role-Based Access

Karena seluruh request GraphQL masuk melalui **1 endpoint (`POST /query`)**, kita tidak bisa memisahkan proteksi route per URL seperti di REST (`/public/*` vs `/admin/*`). Sebagian query (seperti `login`, `register`, `publicPosts`) harus bisa diakses tamu, sementara `me`, `createTodo`, dan `deleteUser` wajib login atau butuh role `ADMIN`!

Solusi paling bersih di `gqlgen` adalah menggabungkan **HTTP Auth Middleware (`HttpOnly` Cookie)** + **Schema Directive `@auth`**!

## 1. HTTP Auth Middleware: Baca `HttpOnly` Cookie ke `context.Context`

Middleware ini **TIDAK langsung menolak request dengan `401`** jika cookie kosong (agar query publik seperti `login` tetap bisa jalan!). Ia hanya memverifikasi cookie jika ada, lalu menyisipkan `CurrentUser` ke dalam `context.Context` (dan menyisipkan `http.ResponseWriter` agar mutation `login`/`logout` bisa memasang `Set-Cookie`!):

```go
// internal/auth/middleware.go
package auth

import (
	"context"
	"net/http"
)

type ctxKey string

const (
	userCtxKey   ctxKey = "current_user"
	writerCtxKey ctxKey = "http_response_writer"
)

type CurrentUser struct {
	ID   string
	Role string // "MEMBER" | "ADMIN"
}

func Middleware(verifyJWT func(token string) (*CurrentUser, error), next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx := context.WithValue(r.Context(), writerCtxKey, w)

		if cookie, err := r.Cookie("access_token"); err == nil && cookie.Value != "" {
			if user, err := verifyJWT(cookie.Value); err == nil {
				ctx = context.WithValue(ctx, userCtxKey, user)
			}
		}

		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func UserFromContext(ctx context.Context) *CurrentUser {
	u, _ := ctx.Value(userCtxKey).(*CurrentUser)
	return u
}

func ResponseWriterFromContext(ctx context.Context) http.ResponseWriter {
	w, _ := ctx.Value(writerCtxKey).(http.ResponseWriter)
	return w
}
```

Saat mutation `login` berhasil di resolver, pasang `HttpOnly` Cookie dengan bersih:

```go
w := auth.ResponseWriterFromContext(ctx)
http.SetCookie(w, &http.Cookie{
	Name:     "access_token",
	Value:    signedJWT,
	Path:     "/",
	HttpOnly: true,
	Secure:   true, // set false hanya saat localhost HTTP dev
	SameSite: http.SameSiteLaxMode,
	MaxAge:   900, // 15 menit
})
```

## 2. Proteksi Deklaratif dengan Custom `@auth` Directive di `schema.graphqls`

Dengan `@auth`, cukup melihat file `.graphqls` saja seluruh tim langsung tahu field mana yang publik, mana yang butuh login, dan mana yang khusus `ADMIN`!

```graphql
enum Role {
  MEMBER
  ADMIN
}

# Deklarasi directive kustom pada level field!
directive @auth(role: Role = MEMBER) on FIELD_DEFINITION

type Query {
  health: String!                         # Publik (tanpa @auth)
  me: User! @auth                         # Wajib login (minimal MEMBER)
  allUsers: [User!]! @auth(role: ADMIN)   # Khusus ADMIN!
}

type Mutation {
  login(email: String!, password: String!): User! # Publik
  createTodo(input: CreateTodoInput!): Todo! @auth
  deleteUser(id: ID!): Boolean! @auth(role: ADMIN)
}
```

Jalankan `go run github.com/99designs/gqlgen generate`, lalu implementasikan logika directive `@auth` satu kali di `server.go`:

```go
cfg := generated.Config{Resolvers: resolver}
cfg.Directives.Auth = func(
	ctx context.Context,
	obj any,
	next graphql.Resolver,
	role *model.Role,
) (any, error) {
	user := auth.UserFromContext(ctx)
	if user == nil {
		return nil, gqlerr.Unauthenticated(ctx)
	}

	if role != nil && *role == model.RoleAdmin && user.Role != "ADMIN" {
		return nil, &gqlerror.Error{
			Path:    graphql.GetPath(ctx),
			Message: "Akses ditolak: butuh hak akses ADMIN",
			Extensions: map[string]any{"code": "FORBIDDEN"},
		}
	}

	// Lolos autentikasi & role -> lanjutkan eksekusi resolver asli!
	return next(ctx)
}

srv := handler.NewDefaultServer(generated.NewExecutableSchema(cfg))
```

## 3. Jangan Lupa Ownership Check (Anti-IDOR) di Service Layer!

`@auth` memastikan user sudah login dan memiliki role yang benar, **tetapi kepemilikan resource (object-level authorization)** tetap wajib diperiksa di usecase/repository:

```go
// Pastikan user hanya bisa toggle/delete todo miliknya sendiri!
func (r *mutationResolver) ToggleTodo(ctx context.Context, id string) (*model.Todo, error) {
	user := auth.UserFromContext(ctx) // dijamin non-nil karena @auth!
	return r.todoService.ToggleByOwner(ctx, id, user.ID)
}
```

## Referensi Dokumentasi Resmi

- [gqlgen Schema Directives (`@auth`)](https://gqlgen.com/reference/directives/)
- [GraphQL Authorization Best Practices](https://graphql.org/learn/authorization/)

## Challenge

### Challenge 1: Kenapa Auth Middleware GraphQL Tidak Boleh Langsung Mengembalikan HTTP `401` Saat Cookie Tidak Ada?

Apa yang terjadi pada mutation `login` dan `register` jika middleware HTTP langsung menolak setiap request tanpa cookie di `/query`?

<details>
<summary>Lihat solusi</summary>

Karena `login` dan `register` masuk melalui **endpoint `/query` yang sama**, menolak semua request tanpa cookie di HTTP middleware akan membuat tidak ada satu pun pengguna yang bisa mendaftar atau login! Auth Middleware GraphQL harus bersikap *permissive* (mengisi `CurrentUser` bila valid, membiarkan `nil` bila tamu) dan menyerahkan penolakan secara granular ke **`@auth` directive** pada field yang memang terproteksi.

</details>

### Challenge 2: Pasang Directive `@auth` pada Field Sensitif di Dalam Type `User`

Kamu ingin `User.name` boleh dibaca semua orang di komentar publik, tetapi `User.email` hanya boleh dibaca oleh user yang sudah login. Bagaimana menulisnya di `schema.graphqls`?

<details>
<summary>Lihat solusi</summary>

```graphql
type User {
  id: ID!
  name: String!
  email: String! @auth
}
```

Karena `@auth` dideklarasikan `on FIELD_DEFINITION`, kamu bisa memasangnya langsung pada field spesifik di dalam tipe objek mana pun!

</details>

## Ringkasan

- Gunakan **HTTP Auth Middleware** untuk membaca **`HttpOnly` Cookie** ke `context.Context` secara non-blocking.
- Gunakan **Custom `@auth(role: ...)` Directive** di `schema.graphqls` untuk otorisasi deklaratif dan bersih, lalu lengkapi dengan **ownership check (`user.ID`)** di service layer.

Lanjut ke [Real-Time GraphQL Subscriptions di Go (WebSocket `graphql-transport-ws`, Channels, & Broadcast Event)](/blog/graphql-go-06-subscriptions-realtime-websocket).
