---
title: "Real-Time GraphQL Subscriptions di Go (WebSocket graphql-transport-ws, Channels, & Broadcast Event)"
---

# Real-Time GraphQL Subscriptions di Go (WebSocket `graphql-transport-ws`, Channels, & Broadcast Event)

Selain `Query` dan `Mutation`, GraphQL memiliki operasi ketiga yang sangat ampuh untuk fitur live: **`Subscription`**. Di belakang layar, `gqlgen` menjalankan Subscription di atas **WebSocket (`graphql-transport-ws`)**, sementara di sisi Go kamu cukup mengembalikan sebuah **Go channel (`<-chan *model.Todo`)**!

## 1. Mendefinisikan Subscription di `graph/schema.graphqls`

```graphql
type Subscription {
  todoAdded(room: String!): Todo!
}
```

Setelah menjalankan `go run github.com/99designs/gqlgen generate`, `gqlgen` menghasilkan signature idiomatik Go yang sangat cantik:

```go
TodoAdded(ctx context.Context, room string) (<-chan *model.Todo, error)
```

## 2. Mengaktifkan Transport WebSocket di `gqlgen` (`server.go`)

Konfigurasi eksplisit `handler.New(...)` memberikan kontrol penuh atas **`CheckOrigin`** (whitelist domain), **`KeepAlivePingInterval`** (anti proxy timeout!), dan autentikasi saat koneksi WebSocket dimulai (`InitFunc`):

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

## 3. Broker Event In-Memory Aman Concurrency (`internal/pubsub/broker.go`)

Sama seperti server WebSocket murni, kita wajib membersihkan subscriber begitu **`ctx.Done()`** terpanggil (saat user menutup tab browser) agar **tidak terjadi goroutine & memory leak**!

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

	// Cleanup otomatis begitu client memutus Subscription!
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
			// Non-blocking: lewati subscriber yang sangat lambat agar publisher tidak macet
		}
	}
}
```

## 4. Menghubungkan Mutation & Subscription di Resolver

```go
// Saat Mutation createTodo dijalankan -> langsung Publish event!
func (r *mutationResolver) CreateTodo(ctx context.Context, input model.CreateTodoInput) (*model.Todo, error) {
	todo, err := r.todoService.Create(ctx, input)
	if err != nil {
		return nil, err
	}
	r.broker.Publish(input.Room, todo)
	return todo, nil
}

// Client yang subscribe menerima event Todo secara real-time!
func (r *subscriptionResolver) TodoAdded(ctx context.Context, room string) (<-chan *model.Todo, error) {
	return r.broker.Subscribe(ctx, room), nil
}
```

### Menguji Langsung di GraphQL Playground

Buka 2 tab Playground di `http://localhost:8080`:
- **Tab 1**: jalankan `subscription { todoAdded(room: "team-alpha") { id title priority } }` (tab akan terus mendengarkan secara live!).
- **Tab 2**: jalankan `mutation { createTodo(input: { room: "team-alpha", title: "Deploy v1.5" }) { id } }`.
- Seketika, Tab 1 langsung menampilkan data JSON todo baru secara real-time!

> **Scaling Multi-Instance**: sama seperti seri WebSocket Go, jika server `gqlgen` dijalankan di 2+ instance Docker/Kubernetes, cukup ganti implementasi `TodoBroker` dengan **Redis Pub/Sub (`go-redis`)** sehingga `Publish` dari instance #1 ikut diterima subscriber di instance #2!

## Referensi Dokumentasi Resmi

- [gqlgen Subscriptions & WebSocket Transport](https://gqlgen.com/reference/subscriptions/)
- [GraphQL over WebSocket Protocol (`graphql-transport-ws`)](https://github.com/enisdenjo/graphql-ws/blob/master/PROTOCOL.md)

## Challenge

### Challenge 1: Kenapa Channel `ch` Wajib Diberi Buffer (`make(chan *model.Todo, 16)`) dan Non-Blocking `select`?

Apa yang terjadi saat `Publish()` dipanggil jika `ch` tidak ber-buffer dan 1 subscriber sedang berhenti membaca?

<details>
<summary>Lihat solusi</summary>

Dengan unbuffered channel tanpa `select { default: }`, `Publish()` akan memblokir sambil memegang `b.mu.RLock()`! Akibatnya `Subscribe()` dan proses cleanup `b.mu.Lock()` ikut deadlock dan seluruh Mutation `CreateTodo` macet total. Buffered channel + non-blocking `select` menjamin `Publish()` selalu selesai dalam mikrodetik.

</details>

### Challenge 2: Kenapa Goroutine Cleanup `<-ctx.Done()` Sangat Penting pada `Subscribe()`?

Apa yang terjadi di RAM jika user membuka dan menutup halaman dashboard 10.000 kali tanpa goroutine cleanup `<-ctx.Done()`?

<details>
<summary>Lihat solusi</summary>

10.000 channel mati tetap tersimpan di dalam map `b.subs[room]` selamanya, membuat memori terus membengkak dan `Publish()` membuang CPU mengirim pesan ke ribuan channel yang sudah tidak memiliki pendengar.

</details>

## Ringkasan

- `gqlgen` memetakan GraphQL `Subscription` secara alami ke **Go channel (`<-chan *T`)** di atas WebSocket.
- Selalu pasang `KeepAlivePingInterval`, whitelist `CheckOrigin`, non-blocking `Publish`, dan cleanup `<-ctx.Done()` untuk produksi yang stabil.

Lanjut ke [Keamanan GraphQL Produksi (Query Depth & Complexity Limit, Persisted Queries, Testing, & Checklist Deploy)](/blog/graphql-go-07-keamanan-complexity-testing-produksi).
