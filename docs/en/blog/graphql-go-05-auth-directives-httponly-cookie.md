---
title: "GraphQL Auth & Authorization in Go: Custom @auth Directive, HttpOnly Cookie Middleware, & RBAC"
---

# GraphQL Auth & Authorization in Go: Custom `@auth` Directive, `HttpOnly` Cookie Middleware, & RBAC

Because every GraphQL operation hits **one endpoint (`POST /query`)**, you cannot protect routes by URL prefix like REST (`/public/*` vs `/admin/*`). Public mutations (`login`, `register`) must remain open to guests, while `me`, `createTodo`, and `deleteUser` require authentication or an `ADMIN` role!

The cleanest `gqlgen` pattern pairs **Permissive HTTP Auth Middleware (`HttpOnly` Cookies)** with a declarative **`@auth` Schema Directive**!

## 1. HTTP Auth Middleware: Reading `HttpOnly` Cookies into `context.Context`

This middleware **does NOT immediately return `401`** when no cookie is present (so `login` still works!). It verifies valid cookies into `CurrentUser` on `context.Context` and passes `http.ResponseWriter` so `login`/`logout` mutations can emit `Set-Cookie`:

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

When `login` succeeds, issue an `HttpOnly` Cookie cleanly:

```go
w := auth.ResponseWriterFromContext(ctx)
http.SetCookie(w, &http.Cookie{
	Name:     "access_token",
	Value:    signedJWT,
	Path:     "/",
	HttpOnly: true,
	Secure:   true, // set false only on localhost HTTP dev
	SameSite: http.SameSiteLaxMode,
	MaxAge:   900, // 15 minutes
})
```

## 2. Declarative Field Protection with `@auth` Directive (`schema.graphqls`)

Anyone reading `.graphqls` immediately sees which fields are public, authenticated, or `ADMIN`-only:

```graphql
enum Role {
  MEMBER
  ADMIN
}

directive @auth(role: Role = MEMBER) on FIELD_DEFINITION

type Query {
  health: String!                         # Public
  me: User! @auth                         # Authenticated (MEMBER+)
  allUsers: [User!]! @auth(role: ADMIN)   # ADMIN only!
}

type Mutation {
  login(email: String!, password: String!): User! # Public
  createTodo(input: CreateTodoInput!): Todo! @auth
  deleteUser(id: ID!): Boolean! @auth(role: ADMIN)
}
```

Run `go run github.com/99designs/gqlgen generate`, then register the `@auth` directive once in `server.go`:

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
			Message: "Forbidden: ADMIN role required",
			Extensions: map[string]any{"code": "FORBIDDEN"},
		}
	}

	return next(ctx)
}

srv := handler.NewDefaultServer(generated.NewExecutableSchema(cfg))
```

## 3. Always Enforce Object Ownership (Anti-IDOR) in the Service Layer!

`@auth` checks authentication and role, while object-level ownership still belongs in your service/repository:

```go
func (r *mutationResolver) ToggleTodo(ctx context.Context, id string) (*model.Todo, error) {
	user := auth.UserFromContext(ctx) // guaranteed non-nil by @auth!
	return r.todoService.ToggleByOwner(ctx, id, user.ID)
}
```

## Official Documentation References

- [gqlgen Schema Directives (`@auth`)](https://gqlgen.com/reference/directives/)
- [GraphQL Authorization Best Practices](https://graphql.org/learn/authorization/)

## Challenges

### Challenge 1: Why Must GraphQL Auth Middleware Not Reject Missing Cookies with HTTP `401` Immediately?

What breaks for `login` and `register` if HTTP middleware rejects every unauthenticated request to `/query`?

<details>
<summary>Show solution</summary>

Since `login` and `register` travel through the **same `/query` endpoint**, rejecting unauthenticated HTTP requests blocks guests from ever logging in or signing up! Keep HTTP middleware permissive (populate `CurrentUser` when valid, leave `nil` otherwise) and let **`@auth`** enforce access per field.

</details>

### Challenge 2: Protect Only the `email` Field Inside `User` with `@auth`

You want `User.name` visible publicly on comments, while `User.email` requires authentication. How do you declare that in `schema.graphqls`?

<details>
<summary>Show solution</summary>

```graphql
type User {
  id: ID!
  name: String!
  email: String! @auth
}
```

Because `@auth` targets `FIELD_DEFINITION`, it works on individual fields of any GraphQL type!

</details>

## Summary

- Use permissive **HTTP Auth Middleware** to extract **`HttpOnly` Cookies** into `context.Context`.
- Declare role-based access cleanly in `.graphqls` with **`@auth(role: ...)`**, backed by **ownership checks (`user.ID`)** in the service layer.

Next: [Real-Time GraphQL Subscriptions in Go (WebSocket `graphql-transport-ws`, Channels, & Event Broadcasting)](/en/blog/graphql-go-06-subscriptions-realtime-websocket).
