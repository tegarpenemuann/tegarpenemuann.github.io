---
title: "Praktek Golang Pertama: Membangun Unary gRPC Server & Client CRUD Todo Lengkap dengan Error Status & Deadlines"
---

# Praktek Golang Pertama: Membangun Unary gRPC Server & Client CRUD Todo Lengkap dengan Error Status & Deadlines

Setelah menghasilkan kode Go dari `.proto`, saatnya membangun **Unary gRPC Server & Client** pertama kita secara penuh! Kita juga akan langsung menerapkan 2 kebiasaan wajib produksi gRPC: **gRPC Status Codes (`codes.*`)** dan **Context Deadlines (`context.WithTimeout`)**.

## 1. Mengimplementasikan `TodoServiceServer` (`internal/service/todo_server.go`)

Selalu embed **`todov1.UnimplementedTodoServiceServer`** di dalam struct service Go agar kode tetap *forward-compatible* ketika nanti ada RPC method baru ditambahkan di `.proto`!

```go
package service

import (
	"context"
	"fmt"
	"strings"
	"sync"

	todov1 "grpc-go-todo/proto/todo/v1"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
	"google.golang.org/protobuf/types/known/timestamppb"
)

type TodoServer struct {
	todov1.UnimplementedTodoServiceServer
	mu    sync.RWMutex
	items map[string]*todov1.Todo
	seq   int
}

func NewTodoServer() *TodoServer {
	return &TodoServer{
		items: make(map[string]*todov1.Todo),
	}
}

func (s *TodoServer) CreateTodo(ctx context.Context, req *todov1.CreateTodoRequest) (*todov1.CreateTodoResponse, error) {
	// Cek apakah client sudah membatalkan request atau deadline habis
	if err := ctx.Err(); err != nil {
		return nil, status.FromContextError(err).Err()
	}

	title := strings.TrimSpace(req.GetTitle())
	if len(title) < 3 {
		return nil, status.Error(codes.InvalidArgument, "title minimal 3 karakter")
	}

	prio := req.GetPriority()
	if prio == todov1.Priority_PRIORITY_UNSPECIFIED {
		prio = todov1.Priority_PRIORITY_MEDIUM
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	s.seq++
	id := fmt.Sprintf("todo-%d", s.seq)
	todo := &todov1.Todo{
		Id:        id,
		Title:     title,
		Completed: false,
		Priority:  prio,
		Tags:      req.GetTags(),
		CreatedAt: timestamppb.Now(),
	}
	s.items[id] = todo

	return &todov1.CreateTodoResponse{Todo: todo}, nil
}

func (s *TodoServer) GetTodo(ctx context.Context, req *todov1.GetTodoRequest) (*todov1.GetTodoResponse, error) {
	if req.GetId() == "" {
		return nil, status.Error(codes.InvalidArgument, "id wajib diisi")
	}

	s.mu.RLock()
	todo, ok := s.items[req.GetId()]
	s.mu.RUnlock()

	if !ok {
		return nil, status.Errorf(codes.NotFound, "todo %q tidak ditemukan", req.GetId())
	}
	return &todov1.GetTodoResponse{Todo: todo}, nil
}

func (s *TodoServer) ListTodos(ctx context.Context, req *todov1.ListTodosRequest) (*todov1.ListTodosResponse, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	res := make([]*todov1.Todo, 0, len(s.items))
	for _, t := range s.items {
		if req.GetOnlyCompleted() && !t.GetCompleted() {
			continue
		}
		res = append(res, t)
	}
	return &todov1.ListTodosResponse{Todos: res}, nil
}
```

## 2. Menjalankan gRPC Server (`cmd/server/main.go`)

```go
package main

import (
	"log"
	"net"

	"grpc-go-todo/internal/service"
	todov1 "grpc-go-todo/proto/todo/v1"
	"google.golang.org/grpc"
)

func main() {
	lis, err := net.Listen("tcp", ":50051")
	if err != nil {
		log.Fatalf("gagal listen port 50051: %v", err)
	}

	grpcServer := grpc.NewServer()
	todov1.RegisterTodoServiceServer(grpcServer, service.NewTodoServer())

	log.Println("gRPC Server berjalan di :50051")
	if err := grpcServer.Serve(lis); err != nil {
		log.Fatalf("gagal menjalankan server: %v", err)
	}
}
```

## 3. Menulis gRPC Client Modern dengan `grpc.NewClient` & Deadlines (`cmd/client/main.go`)

> **Update Modern Go gRPC**: sejak `google.golang.org/grpc v1.63+`, **`grpc.NewClient`** menggantikan `grpc.Dial` (yang kini deprecated!).

**Aturan emas produksi**: **SELALU pasang `context.WithTimeout` (Deadline)** pada setiap panggilan RPC client! Di gRPC, deadline otomatis dirambatkan lewat header HTTP/2 (`grpc-timeout`) lintas seluruh rantai microservice (`Service A -> Service B -> Service C`), sehingga jika batas waktu 2 detik habis, semua service di hilir langsung berhenti bekerja (mencegah *cascading timeout*)!

```go
package main

import (
	"context"
	"log"
	"time"

	todov1 "grpc-go-todo/proto/todo/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/status"
)

func main() {
	// Gunakan insecure hanya untuk localhost dev; di produksi wajib TLS/mTLS!
	conn, err := grpc.NewClient(
		"localhost:50051",
		grpc.WithTransportCredentials(insecure.NewCredentials()),
	)
	if err != nil {
		log.Fatalf("gagal membuat client: %v", err)
	}
	defer conn.Close()

	client := todov1.NewTodoServiceClient(conn)

	// WAJIB: pasang deadline/timeout pada setiap panggilan RPC!
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	// 1. CreateTodo
	created, err := client.CreateTodo(ctx, &todov1.CreateTodoRequest{
		Title:    "Pelajari gRPC Deadlines di Go",
		Priority: todov1.Priority_PRIORITY_HIGH,
		Tags:     []string{"golang", "grpc"},
	})
	if err != nil {
		log.Fatalf("CreateTodo gagal: %v", err)
	}
	log.Printf("Berhasil dibuat: ID=%s Title=%q", created.GetTodo().GetId(), created.GetTodo().GetTitle())

	// 2. Uji error handling terstruktur (codes.NotFound)
	_, err = client.GetTodo(ctx, &todov1.GetTodoRequest{Id: "tidak-ada"})
	if err != nil {
		st, ok := status.FromError(err)
		if ok && st.Code() == codes.NotFound {
			log.Printf("Tertangani rapi [NotFound]: %s", st.Message())
		} else {
			log.Fatalf("Error tak terduga: %v", err)
		}
	}
}
```

Jalankan di 2 terminal terpisah:

```bash
# Terminal 1
go run ./cmd/server

# Terminal 2
go run ./cmd/client
```

## 4. Pemetaan gRPC Status Codes yang Wajib Hafal

| gRPC Code | Padanan HTTP | Kapan Dipakai? |
|---|---|---|
| `codes.OK` | 200 | Sukses |
| `codes.InvalidArgument` | 400 | Input tidak valid (client salah kirim data) |
| `codes.Unauthenticated` | 401 | Token JWT kosong / tidak valid / kadaluwarsa |
| `codes.PermissionDenied` | 403 | Login sah, tetapi tidak berhak mengakses resource |
| `codes.NotFound` | 404 | Resource ID tidak ditemukan |
| `codes.AlreadyExists` | 409 | Email / data unik sudah ada |
| `codes.DeadlineExceeded` | 504 | Timeout deadline context terlampaui |
| `codes.Internal` | 500 | Error internal server/DB |

## Referensi Dokumentasi Resmi

- [gRPC Status Codes & Error Handling](https://grpc.io/docs/guides/status-codes/)
- [gRPC Deadlines & Context Propagation](https://grpc.io/docs/guides/deadlines/)

## Challenge

### Challenge 1: Kenapa Kita Memakai `req.GetTitle()` Alih-Alih `req.Title` di Kode Go Protobuf?

Apa keuntungan memanggil getter hasil generate (`req.GetTitle()`, `created.GetTodo().GetId()`) dibanding mengakses struct field langsung (`created.Todo.Id`)?

<details>
<summary>Lihat solusi</summary>

Getter hasil generate Protobuf bersifat **nil-safe**! Jika `created` atau `created.Todo` kebetulan `nil`, memanggil `created.Todo.Id` langsung menyebabkan **runtime panic (`nil pointer dereference`)**, sedangkan `created.GetTodo().GetId()` aman mengembalikan zero value `""` tanpa crash!

</details>

### Challenge 2: Kenapa `grpc.NewClient` Harus Dibuat Sekali dan Dipakai Ulang (Bukan per Request)?

Apa yang terjadi bila sebuah handler HTTP memanggil `grpc.NewClient(...)` dan `defer conn.Close()` di setiap incoming HTTP request?

<details>
<summary>Lihat solusi</summary>

Membuat koneksi baru di tiap request menghancurkan keuntungan utama **HTTP/2 Multiplexing**, memboroskan TCP + TLS handshake berulang-ulang, dan cepat menghabiskan ephemeral port! Satu `*grpc.ClientConn` bersifat **concurrency-safe** dan dirancang untuk dipakai bersama oleh ribuan goroutine sekaligus.

</details>

## Ringkasan

- Embed `Unimplemented*Server`, pakai getter nil-safe (`Get*()`), dan kembalikan error terstruktur dengan **`status.Error(codes.*, ...)`**.
- Gunakan **`grpc.NewClient`** (dipakai ulang lintas goroutine) dan selalu pasang **`context.WithTimeout`** agar deadline merambat otomatis ke seluruh microservice.

Lanjut ke [Menguasai 3 Mode Streaming gRPC di Go: Server Streaming, Client Streaming (Upload File), & Bidirectional Streaming](/blog/grpc-go-04-streaming-rpc-server-client-bidi).
