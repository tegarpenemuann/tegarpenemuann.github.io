---
title: "Queries, Mutations, Input Validation, Cursor Pagination (Relay Connection), & Structured Error Handling"
---

# Queries, Mutations, Input Validation, Cursor Pagination (Relay Connection), & Structured Error Handling

Now let us level up our `gqlgen` server to production standards: **Relay Cursor-Based Pagination** (fast & duplicate-free as rows change) and **Structured GraphQL Error Handling** with machine-readable error codes and safe SQL error masking!

## 1. Why Cursor Pagination (Relay Connection) Is the GraphQL Standard

Classic `OFFSET 1000 LIMIT 20` pagination breaks down at scale:
1. **Slow on deep pages**: PostgreSQL still scans and discards the first 1,000 rows (`O(offset)`).
2. **Duplicates & skipped rows**: if a new todo arrives while moving from page 1 to page 2, the last row of page 1 shifts down and repeats on page 2!

**Cursor-Based Pagination (Relay Spec)** uses an opaque Base64 `cursor` (`created_at + id`) and `WHERE (created_at, id) < ($cursorTime, $cursorID) LIMIT first + 1`: **`O(log n)`** with a composite index and **zero drift**!

### Relay Connection SDL (`graph/schema.graphqls`)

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

### Cursor Encode/Decode Helpers in Go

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
		return time.Time{}, "", fmt.Errorf("invalid cursor")
	}
	parts := strings.SplitN(string(b), "|", 2)
	if len(parts) != 2 {
		return time.Time{}, "", fmt.Errorf("malformed cursor")
	}
	ts, err := time.Parse(time.RFC3339Nano, parts[0])
	if err != nil {
		return time.Time{}, "", fmt.Errorf("invalid cursor timestamp")
	}
	return ts, parts[1], nil
}
```

Inside `TodosConnection`:
1. Clamp `first` strictly between `1` and `50` (never allow `first: 1000000`!).
2. Fetch **`first + 1` rows** from PostgreSQL (`LIMIT first + 1` proves whether `hasNextPage` is true without an expensive `COUNT(*)`!).
3. If `len(rows) > first`, mark `hasNextPage = true` and slice `rows = rows[:first]`.

## 2. Structured Error Handling in `gqlgen` (`gqlerror.Error`)

GraphQL typically returns HTTP `200 OK` with an `errors` array. Always attach **`extensions.code`** so web and mobile clients can handle validation vs auth vs not-found cleanly!

Create centralized error helpers (`graph/gqlerr/errors.go`):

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
		Message: resource + " not found",
		Extensions: map[string]any{
			"code": "NOT_FOUND",
		},
	}
}

func Unauthenticated(ctx context.Context) *gqlerror.Error {
	return &gqlerror.Error{
		Path:    graphql.GetPath(ctx),
		Message: "Authentication required",
		Extensions: map[string]any{
			"code": "UNAUTHENTICATED",
		},
	}
}
```

Clean usage in a mutation resolver:

```go
func (r *mutationResolver) CreateTodo(ctx context.Context, input model.CreateTodoInput) (*model.Todo, error) {
	title := strings.TrimSpace(input.Title)
	if len(title) < 3 || len(title) > 120 {
		return nil, gqlerr.BadInput(ctx, "Todo title must be between 3 and 120 characters", "title")
	}
	return r.todoService.Create(ctx, title, input.Priority)
}
```

### Masking Internal SQL Errors with `SetErrorPresenter`

```go
srv.SetErrorPresenter(func(ctx context.Context, e error) *gqlerror.Error {
	err := graphql.DefaultErrorPresenter(ctx, e)
	if err.Extensions == nil || err.Extensions["code"] == nil {
		// Unknown internal error (e.g. Postgres driver error) -> log internally, mask for client!
		log.Printf("[GraphQL Internal Error] path=%v err=%v", err.Path, e)
		err.Message = "Internal server error"
		err.Extensions = map[string]any{"code": "INTERNAL_SERVER_ERROR"}
	}
	return err
})
```

## Official Documentation References

- [GraphQL Pagination Best Practices (Connections & Cursors)](https://graphql.org/learn/pagination/)
- [gqlgen Error Handling & Custom Error Presenter](https://gqlgen.com/reference/errors/)

## Challenges

### Challenge 1: Why Fetch `LIMIT first + 1` in Cursor Pagination?

How does querying `first + 1` rows avoid an expensive `SELECT COUNT(*)`?

<details>
<summary>Show solution</summary>

When the client requests `first = 10`, querying `LIMIT 11` lets us check `len(rows) > 10`: if 11 rows return, we know with certainty `hasNextPage = true` and return only the first 10 rows! This skips full-table `COUNT(*)` scans on multi-million-row tables.

</details>

### Challenge 2: Guard `TodosConnection` Against Unbounded `first` Values

What happens if a malicious client sends `todosConnection(first: 999999)` and how do you stop it?

<details>
<summary>Show solution</summary>

Without an upper cap, a client can dump an entire table in one request (DoS / OOM). Validate and cap `first`:

```go
limit := 10
if first != nil {
	if *first < 1 || *first > 50 {
		return nil, gqlerr.BadInput(ctx, "first must be between 1 and 50", "first")
	}
	limit = *first
}
```

</details>

## Summary

- Use **Relay Cursor Pagination** with `LIMIT first + 1` for `O(log n)` pages immune to insert/delete drift.
- Return structured **`gqlerror.Error`** codes and configure **`SetErrorPresenter`** so raw SQL errors never leak.

Next: [The GraphQL N+1 Query Problem & Production DataLoader Optimization (Batching + Per-Request Caching)](/en/blog/graphql-go-04-n-plus-one-dataloader-optimasi).
