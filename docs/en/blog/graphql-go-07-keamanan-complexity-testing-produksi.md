---
title: "Production GraphQL Security (Query Complexity Limits, Persisted Queries, Testing, & Deployment Checklist)"
---

# Production GraphQL Security (Query Complexity Limits, Persisted Queries, Testing, & Deployment Checklist)

Because GraphQL lets clients craft arbitrary nested queries, **it introduces GraphQL-specific DoS attack vectors** absent in REST! In this final part we harden our `gqlgen` server for production and write fast automated schema tests.

## 1. Blocking Deep Nested Query DoS with `FixedComplexityLimit`

Imagine an attacker firing one 15-level cyclic query:

```graphql
query Attack {
  todos {
    author {
      todos {
        author {
          todos { id title } # repeated 15 levels deep -> millions of objects!
        }
      }
    }
  }
}
```

Enable **`extension.FixedComplexityLimit`** and dynamic pagination weights in `gqlgen` so abusive queries are rejected **before a single resolver executes**:

```go
import "github.com/99designs/gqlgen/graphql/handler/extension"

// 1. Cap total query complexity score at 100 per operation!
srv.Use(extension.FixedComplexityLimit(100))

// 2. Multiply child complexity dynamically by the pagination `first` argument!
cfg.Complexity.Query.TodosConnection = func(childComplexity int, first *int, after *string, completed *bool) int {
	limit := 10
	if first != nil && *first > 0 {
		limit = *first
	}
	return limit * childComplexity
}
```

If someone requests `todosConnection(first: 50)` with 5 sub-fields (`50 * 5 = 250 > 100`), `gqlgen` rejects it immediately: `operation has complexity 250, which exceeds the limit of 100`!

## 2. Automatic Persisted Queries (APQ) & Disabling Introspection in Production

- **Disable Introspection in Production**: never expose your complete internal schema map publicly! Only attach `extension.Introspection{}` when `APP_ENV != "production"`.
- **Automatic Persisted Queries (APQ)**: lets clients send a tiny ~64-byte SHA-256 query hash instead of full 5 KB query strings and enables CDN GET caching:

```go
if os.Getenv("APP_ENV") != "production" {
	srv.Use(extension.Introspection{})
}

srv.Use(extension.AutomaticPersistedQuery{
	Cache: lru.New[string](500),
})
```

## 3. Fast End-to-End Schema Tests with `gqlgen/client`

`gqlgen` includes **`github.com/99designs/gqlgen/client`** to test SDL parsing, type validation, `@auth` directives, and resolvers in-memory in milliseconds:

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

	// 1. Run createTodo Mutation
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
	`, &createResp, client.Var("title", "Write gqlgen tests"))

	if createResp.CreateTodo.Title != "Write gqlgen tests" {
		t.Fatalf("unexpected title: %+v", createResp.CreateTodo)
	}

	// 2. Verify Query todos + nested author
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

Run with the Go race detector:

```bash
go test -v -race ./...
```

## 4. Production Go GraphQL Checklist

- **Per-request DataLoader** wired on every relational field (zero N+1 queries).
- **`FixedComplexityLimit`** & bounded pagination `first` caps active (anti Deep Query DoS).
- **Introspection & Playground** disabled when `APP_ENV=production`.
- **`SetErrorPresenter`** masks raw SQL errors.
- **`HttpOnly` Cookie + `@auth` Directive + Ownership Checks** verified by automated tests.
- **Observability**: export latency per operation name (`graphql.GetOperationContext(ctx).OperationName`) to Prometheus!

## Official Documentation References

- [gqlgen Query Complexity Analysis](https://gqlgen.com/reference/complexity/)
- [OWASP GraphQL Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/GraphQL_Cheat_Sheet.html)

## Challenges

### Challenge 1: Why Disable Introspection & Playground in Production?

What sensitive intelligence does leaving `extension.Introspection{}` enabled hand to attackers?

<details>
<summary>Show solution</summary>

Introspection (`__schema`) allows anyone to download your entire API graph, internal fields, arguments, and sensitive admin mutations (e.g., `forceDeleteUser`, `exportBilling`) in a single request, accelerating reconnaissance.

</details>

### Challenge 2: How Do You Test `@auth`-Protected Mutations with `gqlgen/client`?

If `createTodo` requires `@auth` reading `CurrentUser` from `context.Context`, how do you inject test auth state into `client.New(srv)`?

<details>
<summary>Show solution</summary>

Use **`client.AddHeader`** (passing a test cookie/header) or wrap `srv` in a small test middleware that injects `CurrentUser` into `r.Context()` before calling `client.New(testHandler)`, testing both unauthenticated (`UNAUTHENTICATED` error) and authenticated (success) paths.

</details>

## Series Wrap-Up

Congratulations! You have completed all 7 parts of **GraphQL Zero to Hero & Production Golang (`gqlgen`)**:
- **Foundations & Setup**: SDL, REST/GraphQL/gRPC comparison, schema-first `gqlgen` codegen, & lazy field resolvers.
- **Production & Scale**: Relay Cursor Pagination, Structured Errors (`gqlerror`), **Per-Request DataLoader** eliminating N+1 queries, **`HttpOnly` Cookie + `@auth` Directive**, real-time **WebSocket Subscriptions**, plus **Query Complexity Limits** and `gqlgen/client` testing.

Back to [Blog Index](/en/blog/).
