---
title: "First Golang Practice: Building a Full Unary gRPC Server & Client with Status Codes & Deadlines"
---

# First Golang Practice: Building a Full Unary gRPC Server & Client with Status Codes & Deadlines

With our generated Go stubs ready, let us build a complete **Unary gRPC Server & Client** applying two mandatory production habits right away: structured **gRPC Status Codes (`codes.*`)** and **Context Deadlines (`context.WithTimeout`)**.

## 1. Implementing `TodoServiceServer` (`internal/service/todo_server.go`)

Always embed **`todov1.UnimplementedTodoServiceServer`** so your struct stays forward-compatible whenever new RPCs are added to `.proto`!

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
	// Stop immediately if the client canceled or deadline expired
	if err := ctx.Err(); err != nil {
		return nil, status.FromContextError(err).Err()
	}

	title := strings.TrimSpace(req.GetTitle())
	if len(title) < 3 {
		return nil, status.Error(codes.InvalidArgument, "title must be at least 3 characters")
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
		return nil, status.Error(codes.InvalidArgument, "id is required")
	}

	s.mu.RLock()
	todo, ok := s.items[req.GetId()]
	s.mu.RUnlock()

	if !ok {
		return nil, status.Errorf(codes.NotFound, "todo %q not found", req.GetId())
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

## 2. Starting the gRPC Server (`cmd/server/main.go`)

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
		log.Fatalf("failed to listen on :50051: %v", err)
	}

	grpcServer := grpc.NewServer()
	todov1.RegisterTodoServiceServer(grpcServer, service.NewTodoServer())

	log.Println("gRPC Server listening on :50051")
	if err := grpcServer.Serve(lis); err != nil {
		log.Fatalf("server failed: %v", err)
	}
}
```

## 3. Modern Go gRPC Client with `grpc.NewClient` & Deadlines (`cmd/client/main.go`)

> **Modern Go gRPC Note**: as of `google.golang.org/grpc v1.63+`, **`grpc.NewClient`** replaces the deprecated `grpc.Dial`!

**Golden production rule**: **ALWAYS attach `context.WithTimeout` (a Deadline)** to every client RPC! gRPC automatically propagates remaining time over HTTP/2 (`grpc-timeout`) down the entire microservice call chain (`Service A -> Service B -> Service C`), preventing runaway cascading timeouts!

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
	// Use insecure ONLY for local dev; production MUST use TLS/mTLS!
	conn, err := grpc.NewClient(
		"localhost:50051",
		grpc.WithTransportCredentials(insecure.NewCredentials()),
	)
	if err != nil {
		log.Fatalf("failed creating client: %v", err)
	}
	defer conn.Close()

	client := todov1.NewTodoServiceClient(conn)

	// REQUIRED: set a deadline on every RPC call!
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	// 1. CreateTodo
	created, err := client.CreateTodo(ctx, &todov1.CreateTodoRequest{
		Title:    "Master gRPC Deadlines in Go",
		Priority: todov1.Priority_PRIORITY_HIGH,
		Tags:     []string{"golang", "grpc"},
	})
	if err != nil {
		log.Fatalf("CreateTodo failed: %v", err)
	}
	log.Printf("Created: ID=%s Title=%q", created.GetTodo().GetId(), created.GetTodo().GetTitle())

	// 2. Structured error handling (codes.NotFound)
	_, err = client.GetTodo(ctx, &todov1.GetTodoRequest{Id: "missing-id"})
	if err != nil {
		st, ok := status.FromError(err)
		if ok && st.Code() == codes.NotFound {
			log.Printf("Handled cleanly [NotFound]: %s", st.Message())
		} else {
			log.Fatalf("Unexpected error: %v", err)
		}
	}
}
```

Run in two terminals:

```bash
# Terminal 1
go run ./cmd/server

# Terminal 2
go run ./cmd/client
```

## 4. Essential gRPC Status Codes Reference

| gRPC Code | HTTP Equivalent | When to Return |
|---|---|---|
| `codes.OK` | 200 | Success |
| `codes.InvalidArgument` | 400 | Invalid client input |
| `codes.Unauthenticated` | 401 | Missing / invalid / expired JWT |
| `codes.PermissionDenied` | 403 | Authenticated, but lacks permission |
| `codes.NotFound` | 404 | Resource ID does not exist |
| `codes.AlreadyExists` | 409 | Duplicate unique key / conflict |
| `codes.DeadlineExceeded` | 504 | Context deadline expired |
| `codes.Internal` | 500 | Internal server / DB error |

## Official Documentation References

- [gRPC Status Codes & Error Handling](https://grpc.io/docs/guides/status-codes/)
- [gRPC Deadlines & Context Propagation](https://grpc.io/docs/guides/deadlines/)

## Challenges

### Challenge 1: Why Prefer Generated Getters (`req.GetTitle()`) Over Direct Field Access (`req.Title`)?

What runtime crash do Protobuf getters protect you from?

<details>
<summary>Show solution</summary>

Generated Protobuf getters are **nil-safe**! If `created` or `created.Todo` is `nil`, reading `created.Todo.Id` triggers a **nil pointer dereference panic**, whereas `created.GetTodo().GetId()` safely returns the zero value `""` without crashing!

</details>

### Challenge 2: Why Must `*grpc.ClientConn` Be Created Once and Reused Across Requests?

What happens if an HTTP handler opens `grpc.NewClient(...)` and closes it inside every incoming request?

<details>
<summary>Show solution</summary>

Creating a connection per request throws away **HTTP/2 Multiplexing**, wastes repeated TCP + TLS handshakes, and quickly exhausts ephemeral ports! One `*grpc.ClientConn` is **concurrency-safe** and built to be shared across thousands of goroutines simultaneously.

</details>

## Summary

- Embed `Unimplemented*Server`, use nil-safe `Get*()` getters, and return typed **`status.Error(codes.*, ...)`** errors.
- Reuse one **`grpc.NewClient`** across goroutines and always pass **`context.WithTimeout`** so deadlines propagate across downstream microservices.

Next: [Mastering All 3 gRPC Streaming Modes in Go: Server Streaming, Client Streaming (File Upload), & Bidirectional Streaming](/en/blog/grpc-go-04-streaming-rpc-server-client-bidi).
