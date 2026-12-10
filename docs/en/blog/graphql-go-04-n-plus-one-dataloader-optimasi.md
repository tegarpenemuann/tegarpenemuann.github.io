---
title: "The GraphQL N+1 Query Problem & Production DataLoader Optimization (Batching + Per-Request Caching)"
---

# The GraphQL N+1 Query Problem & Production DataLoader Optimization (Batching + Per-Request Caching)

If there is one performance skill every GraphQL engineer **must master** before shipping to production, it is eliminating the **N+1 Query Problem**. Without DataLoader, fetching 100 todos with their authors silently fires **101 separate SQL queries** at PostgreSQL!

## 1. How N+1 Queries Happen in GraphQL

Consider this innocent client query:

```graphql
query {
  todos {        # 1 query: SELECT * FROM todos LIMIT 100
    id
    title
    author {     # Invoked 100 times by gqlgen!
      id
      name       # 100 queries: SELECT * FROM users WHERE id = $1 !!
    }
  }
}
```

Each `todoResolver.Author(ctx, todo)` executes independently for its own `Todo` row, unaware that 99 sibling `Todo` rows in the same request also need `User` rows!

## 2. How DataLoader Solves It (Batching + Per-Request Memoization)

**DataLoader** fixes N+1 with two mechanisms scoped to a single HTTP request:
1. **Batching**: collects all `loaders.UserByID.Load(ctx, todo.AuthorID)` calls inside a tiny window (e.g. `2 ms`) into one unique slice `["u1", "u2", "u3"]` and runs **one batch SQL query**: `SELECT * FROM users WHERE id = ANY($1)`!
2. **Per-Request Memoization**: if 40 todos share author `"u1"`, DataLoader fetches `"u1"` **once** and returns the cached result for the other 39!

> **CRITICAL RULE**: **Create a fresh DataLoader per HTTP request (via middleware into `context.Context`)**! **NEVER** make a DataLoader a global singleton, or you will leak data across users and serve stale rows forever!

## 3. Production Go DataLoader (`graph/dataloader/loaders.go`)

Install the modern Go Generics DataLoader (`vikstrous/dataloadgen`):

```bash
go get github.com/vikstrous/dataloadgen
```

Implement `graph/dataloader/loaders.go`:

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
		// 1 batch SQL query: SELECT id, name, email FROM users WHERE id = ANY($1)
		users, err := userRepo.FindByIDs(ctx, keys)
		if err != nil {
			errs := make([]error, len(keys))
			for i := range errs {
				errs[i] = err
			}
			return nil, errs
		}

		// CRITICAL: returned slice MUST match the exact index order of `keys`!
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
			dataloadgen.WithWait(2*time.Millisecond),
		),
	}
}

// Middleware injects a FRESH Loaders instance per HTTP request!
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

## 4. Calling DataLoader in the `Author()` Field Resolver

```go
func (r *todoResolver) Author(ctx context.Context, obj *model.Todo) (*model.User, error) {
	return dataloader.For(ctx).UserByID.Load(ctx, obj.AuthorID)
}
```

Wrap `/query` in `server.go`:

```go
http.Handle("/query", dataloader.Middleware(userRepo, srv))
```

SQL query count drops instantly:
- **Before DataLoader**: `101 queries` (`~180 ms`)
- **After DataLoader**: **`2 queries`** (`SELECT * FROM todos` + `SELECT * FROM users WHERE id = ANY($1)` -> `~4 ms`!)

## Official Documentation References

- [gqlgen Official Guide: Optimizing N+1 Queries Using Dataloaders](https://gqlgen.com/reference/dataloaders/)
- [vikstrous/dataloadgen (Generic Go DataLoader)](https://github.com/vikstrous/dataloadgen)

## Challenges

### Challenge 1: Why Must `userBatcher` Return Results in the Exact Order of `keys`?

What bug occurs if PostgreSQL returns rows in order `[u3, u1, u2]` for `keys = ["u1", "u2", "u3"]` and we return them unsorted?

<details>
<summary>Show solution</summary>

DataLoader maps batched results back to callers strictly by **slice index** (`keys[0] -> results[0]`). Returning unsorted SQL rows assigns `u3`'s profile to `u1`'s todo! Mapping via `map[string]*model.User` and rebuilding `ordered[i] = userByID[id]` guarantees exact 1:1 alignment in `O(k)`.

</details>

### Challenge 2: Why Is a Global Singleton DataLoader in `main()` Dangerous?

Give two critical failures caused by sharing one DataLoader across all HTTP requests.

<details>
<summary>Show solution</summary>

1. **Stale data & unbounded memory leak**: entries stay cached in RAM forever even after users update their profiles!
2. **Cross-user data leakage (Security)**: private rows loaded under User A's permissions could be served out of cache to User B.

</details>

## Summary

- N+1 Queries are the #1 performance trap on nested GraphQL resolvers.
- Always inject a **per-request DataLoader** via HTTP middleware to collapse N queries into **1 batch `WHERE id = ANY($1)`** aligned 1:1 with `keys`.

Next: [GraphQL Auth & Authorization in Go: Custom `@auth` Directive, `HttpOnly` Cookie Middleware, & RBAC](/en/blog/graphql-go-05-auth-directives-httponly-cookie).
