---
title: "Real-Time GraphQL Subscriptions in Go (WebSocket graphql-transport-ws, Channels, & Event Broadcasting)"
---

# Real-Time GraphQL Subscriptions in Go (WebSocket `graphql-transport-ws`, Channels, & Event Broadcasting)

Beyond `Query` and `Mutation`, GraphQL supports real-time server pushes through **`Subscription`**. Under the hood, `gqlgen` runs Subscriptions over **WebSockets (`graphql-transport-ws`)**, while your Go resolver simply returns a native **Go channel (`<-chan *model.Todo`)**!

## 1. Declaring a Subscription in `graph/schema.graphqls`

```graphql
type Subscription {
  todoAdded(room: String!): Todo!
}
```

Running `go run github.com/99designs/gqlgen generate` produces an idiomatic Go method signature:

```go
TodoAdded(ctx context.Context, room string) (<-chan *model.Todo, error)
```

## 2. Configuring WebSocket Transport in `gqlgen` (`server.go`)

Explicit `handler.New(...)` gives full control over **`CheckOrigin`** (domain allowlist) and **`KeepAlivePingInterval`** (prevents proxy idle drops!):

```go
srv := handler.New(generated.NewExecutableSchema(cfg))

srv.AddTransport(transport.POST{})
srv.AddTransport(transport.GET{})
srv.AddTransport(transport.Websocket{
	KeepAlivePingInterval: 15 * time.Second,
	Upgrader: websocket.Upgrader{
		CheckOrigin: func(r *http.Request) bool {
			origin := r.Header.Get("Origin")
			return origin == "" || allowedOrigins[origin]
		},
		ReadBufferSize:  1024,
		WriteBufferSize: 1024,
	},
})
```

## 3. Concurrency-Safe Event Broker (`internal/pubsub/broker.go`)

Always clean up subscribers when **`ctx.Done()`** fires (when a user closes the browser tab) to prevent **goroutine and memory leaks**!

```go
package pubsub

import (
	"context"
	"sync"

	"graphql-go-todo/graph/model"
)

type TodoBroker struct {
	mu   sync.RWMutex
	subs map[string]map[chan *model.Todo]struct{}
}

func NewTodoBroker() *TodoBroker {
	return &TodoBroker{
		subs: make(map[string]map[chan *model.Todo]struct{}),
	}
}

func (b *TodoBroker) Subscribe(ctx context.Context, room string) <-chan *model.Todo {
	ch := make(chan *model.Todo, 16)

	b.mu.Lock()
	if b.subs[room] == nil {
		b.subs[room] = make(map[chan *model.Todo]struct{})
	}
	b.subs[room][ch] = struct{}{}
	b.mu.Unlock()

	// Automatic cleanup the moment the client disconnects!
	go func() {
		<-ctx.Done()
		b.mu.Lock()
		delete(b.subs[room], ch)
		if len(b.subs[room]) == 0 {
			delete(b.subs, room)
		}
		close(ch)
		b.mu.Unlock()
	}()

	return ch
}

func (b *TodoBroker) Publish(room string, todo *model.Todo) {
	b.mu.RLock()
	defer b.mu.RUnlock()

	for ch := range b.subs[room] {
		select {
		case ch <- todo:
		default:
			// Non-blocking: skip stalled subscribers so publishers never block
		}
	}
}
```

## 4. Wiring Mutation & Subscription Together

```go
func (r *mutationResolver) CreateTodo(ctx context.Context, input model.CreateTodoInput) (*model.Todo, error) {
	todo, err := r.todoService.Create(ctx, input)
	if err != nil {
		return nil, err
	}
	r.broker.Publish(input.Room, todo)
	return todo, nil
}

func (r *subscriptionResolver) TodoAdded(ctx context.Context, room string) (<-chan *model.Todo, error) {
	return r.broker.Subscribe(ctx, room), nil
}
```

### Live Test in GraphQL Playground

Open two Playground tabs at `http://localhost:8080`:
- **Tab 1**: run `subscription { todoAdded(room: "team-alpha") { id title priority } }`.
- **Tab 2**: run `mutation { createTodo(input: { room: "team-alpha", title: "Ship v1.5" }) { id } }`.
- Tab 1 immediately displays the newly created todo live!

> **Horizontal Scaling**: across multiple Go containers, swap `TodoBroker`'s in-memory map for **Redis Pub/Sub (`go-redis`)** so mutations on Server #1 push live to subscribers on Server #2!

## Official Documentation References

- [gqlgen Subscriptions & WebSocket Transport](https://gqlgen.com/reference/subscriptions/)
- [GraphQL over WebSocket Protocol (`graphql-transport-ws`)](https://github.com/enisdenjo/graphql-ws/blob/master/PROTOCOL.md)

## Challenges

### Challenge 1: Why Must `ch` Be Buffered (`make(chan *model.Todo, 16)`) with Non-Blocking `select`?

What breaks during `Publish()` if `ch` is unbuffered and one subscriber stops reading?

<details>
<summary>Show solution</summary>

An unbuffered send without `select { default: }` blocks `Publish()` indefinitely while holding `b.mu.RLock()`, deadlocking `Subscribe()` and cleanup `b.mu.Lock()` and stalling every `CreateTodo` mutation! Buffered channels + non-blocking `select` keep `Publish()` sub-microsecond.

</details>

### Challenge 2: Why Is the `<-ctx.Done()` Cleanup Goroutine Mandatory in `Subscribe()`?

What happens to RAM after 10,000 dashboard opens and closes without `<-ctx.Done()` cleanup?

<details>
<summary>Show solution</summary>

10,000 orphaned channels remain pinned inside `b.subs[room]` forever, leaking memory and wasting CPU on every `Publish()`.

</details>

## Summary

- `gqlgen` maps GraphQL `Subscription` fields directly to idiomatic **Go channels (`<-chan *T`)** over WebSockets.
- Always configure `KeepAlivePingInterval`, allowlisted `CheckOrigin`, non-blocking `Publish`, and `<-ctx.Done()` cleanup.

Next: [Production GraphQL Security (Query Complexity Limits, Persisted Queries, Testing, & Deployment Checklist)](/en/blog/graphql-go-07-keamanan-complexity-testing-produksi).
