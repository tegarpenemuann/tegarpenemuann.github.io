---
title: "Setting Up GraphQL in Golang with gqlgen (Schema-First, Code Generation, & GraphQL Playground)"
---

# Setting Up GraphQL in Golang with `gqlgen` (Schema-First, Code Generation, & GraphQL Playground)

In the Go ecosystem, **`gqlgen`** (`github.com/99designs/gqlgen`) is the gold standard for production GraphQL servers. Unlike reflection-heavy libraries filled with `map[string]any`, **`gqlgen` is Schema-First with compile-time Code Generation**: you define your contract in `.graphqls` and `gqlgen` generates 100% **type-safe Go code** verified by the Go compiler!

## 1. Initialize the Go Module & Scaffold `gqlgen`

```bash
mkdir graphql-go-todo
cd graphql-go-todo
go mod init graphql-go-todo

go get github.com/99designs/gqlgen
go run github.com/99designs/gqlgen init
```

`gqlgen init` generates a clean project layout:

```text
graphql-go-todo/
├── gqlgen.yml                   # Codegen config & custom Go model bindings
├── server.go                    # HTTP server entry point + Playground
└── graph/
    ├── schema.graphqls          # GraphQL SDL contract (single source of truth!)
    ├── generated.go             # Generated execution engine (NEVER edit manually!)
    ├── model/
    │   └── models_gen.go        # Generated Go structs from SDL
    ├── resolver.go              # Dependency Injection root struct (DB, Services)
    └── schema.resolvers.go      # Your business resolver implementations!
```

## 2. Defining the Schema (`graph/schema.graphqls`)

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

## 3. Custom Domain Struct for Lazy Field Resolution (`graph/model/todo.go`)

Pro `gqlgen` trick: resolve `author: User!` lazily (only when the client actually asks for `author { name }`) instead of eagerly populating it on every `Todo`! Define a custom `Todo` struct holding `AuthorID string` and bind it in `gqlgen.yml`:

```go
// graph/model/todo.go
package model

type Todo struct {
	ID        string   `json:"id"`
	Title     string   `json:"title"`
	Completed bool     `json:"completed"`
	Priority  Priority `json:"priority"`
	AuthorID  string   `json:"authorId"` // internal FK used by the lazy Author() resolver!
}
```

Bind it in `gqlgen.yml`:

```yaml
models:
  Todo:
    model: graphql-go-todo/graph/model.Todo
```

Re-run codegen whenever `.graphqls` or `gqlgen.yml` changes:

```bash
go run github.com/99designs/gqlgen generate
```

`gqlgen` sees that `model.Todo` has no `Author` field and automatically generates **`func (r *todoResolver) Author(ctx, obj *model.Todo) (*model.User, error)`**, which runs **only when a query selects `author`**!

## 4. Dependency Injection & Resolvers (`graph/resolver.go` & `schema.resolvers.go`)

In `graph/resolver.go`:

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

In `graph/schema.resolvers.go`:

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

// Lazy Field Resolver: executes ONLY if the query asks for `author`!
func (r *todoResolver) Author(ctx context.Context, obj *model.Todo) (*model.User, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.users[obj.AuthorID], nil
}
```

## 5. Run & Explore in GraphQL Playground

```bash
go run server.go
```

Open **`http://localhost:8080`** to launch GraphQL Playground and test `todos { id title author { name } }` and `createTodo` live!

## Official Documentation References

- [gqlgen Official Getting Started Guide](https://gqlgen.com/getting-started/)
- [gqlgen Configuration (`gqlgen.yml` & Custom Models)](https://gqlgen.com/config/)

## Challenges

### Challenge 1: Why Does Keeping `AuthorID` on `Todo` with a Lazy `Author()` Resolver Save DB Work?

What happens in the database when a client queries `{ todos { id title } }` (omitting `author`) compared to always joining `users`?

<details>
<summary>Show solution</summary>

When the client requests only `id` and `title`, `gqlgen` **never invokes `todoResolver.Author()` at all**! The database skips querying or joining the `users` table completely, saving CPU, I/O, and network bytes.

</details>

### Challenge 2: Why Should You Never Edit `graph/generated.go` by Hand?

What happens to manual edits in `graph/generated.go` the next time `gqlgen generate` runs?

<details>
<summary>Show solution</summary>

`graph/generated.go` and `graph/model/models_gen.go` are **completely overwritten** on every `gqlgen generate`. Keep all handwritten code inside `graph/resolver.go`, `graph/schema.resolvers.go`, or custom model files wired via `gqlgen.yml`.

</details>

## Summary

- `gqlgen` compiles `.graphqls` schemas into zero-reflection, compiler-checked Go code.
- Bind custom Go models (`AuthorID`) to unlock lazy field resolvers that only run when selected.

Next: [Queries, Mutations, Input Validation, Cursor Pagination (Relay Connection), & Structured Error Handling](/en/blog/graphql-go-03-query-mutation-pagination-error).
