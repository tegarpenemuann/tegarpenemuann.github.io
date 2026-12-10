---
title: "Fast In-Memory Testing (bufconn), Grafana k6 (k6/net/grpc) Load Testing, L7 Load Balancing, & Graceful Stop"
---

# Fast In-Memory Testing (`bufconn`), Grafana k6 (`k6/net/grpc`) Load Testing, L7 Load Balancing, & Graceful Stop

In this final part we make our Go gRPC service **battle-tested for production**: ultra-fast in-memory integration tests with **`bufconn`**, benchmarking thousands of RPCs/sec using **Grafana k6 (`k6/net/grpc`)**, solving the **L4 vs L7 HTTP/2 Load Balancing trap**, and implementing **Keepalive + GracefulStop**!

## 1. Fast In-Memory gRPC Integration Tests with `bufconn`

Binding real TCP ports in tests causes flaky port collisions. Go's official **`google.golang.org/grpc/test/bufconn`** runs a full gRPC client-server round trip (Protobuf encoding, interceptors, metadata, and service code) **entirely in RAM** in milliseconds!

```go
package service_test

import (
	"context"
	"net"
	"testing"

	"grpc-go-todo/internal/service"
	todov1 "grpc-go-todo/proto/todo/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/status"
	"google.golang.org/grpc/test/bufconn"
)

func setupTestClient(t *testing.T) todov1.TodoServiceClient {
	t.Helper()
	lis := bufconn.Listen(1024 * 1024)
	srv := grpc.NewServer()
	todov1.RegisterTodoServiceServer(srv, service.NewTodoServer())

	go srv.Serve(lis)
	t.Cleanup(func() {
		srv.GracefulStop()
		lis.Close()
	})

	conn, err := grpc.NewClient(
		"passthrough:///bufnet",
		grpc.WithContextDialer(func(ctx context.Context, _ string) (net.Conn, error) {
			return lis.DialContext(ctx)
		}),
		grpc.WithTransportCredentials(insecure.NewCredentials()),
	)
	if err != nil {
		t.Fatalf("bufconn dial failed: %v", err)
	}
	t.Cleanup(func() { conn.Close() })

	return todov1.NewTodoServiceClient(conn)
}

func TestCreateAndGetTodo(t *testing.T) {
	client := setupTestClient(t)
	ctx := context.Background()

	// 1. Happy path
	created, err := client.CreateTodo(ctx, &todov1.CreateTodoRequest{
		Title:    "Test bufconn gRPC",
		Priority: todov1.Priority_PRIORITY_HIGH,
	})
	if err != nil {
		t.Fatalf("CreateTodo error: %v", err)
	}

	got, err := client.GetTodo(ctx, &todov1.GetTodoRequest{Id: created.GetTodo().GetId()})
	if err != nil || got.GetTodo().GetTitle() != "Test bufconn gRPC" {
		t.Fatalf("GetTodo mismatch: got=%+v err=%v", got, err)
	}

	// 2. Validation error path
	_, err = client.CreateTodo(ctx, &todov1.CreateTodoRequest{Title: "a"})
	if status.Code(err) != codes.InvalidArgument {
		t.Fatalf("expected InvalidArgument, got %v", status.Code(err))
	}
}
```

Run with the Go Race Detector:

```bash
go test -v -race ./...
```

## 2. Load Testing gRPC with Grafana k6 (`k6/net/grpc`)

```javascript
import grpc from 'k6/net/grpc';
import { check } from 'k6';

const client = new grpc.Client();
client.load(['./proto'], 'todo/v1/todo.proto');

export const options = {
  scenarios: {
    grpc_load: {
      executor: 'constant-arrival-rate',
      rate: 200, // target 200 RPCs per second!
      timeUnit: '1s',
      duration: '30s',
      preAllocatedVUs: 30,
      maxVUs: 100,
    },
  },
  thresholds: {
    grpc_req_duration: ['p(95)<50', 'p(99)<120'],
    checks: ['rate>0.99'],
  },
};

export default function () {
  if (__ITER === 0) {
    client.connect('localhost:50051', { plaintext: true });
  }

  const res = client.invoke('todo.v1.TodoService/ListTodos', {
    only_completed: false,
  });

  check(res, {
    'gRPC status OK': (r) => r && r.status === grpc.StatusOK,
  });
}
```

## 3. The #1 Production Pitfall: L4 vs L7 Load Balancing on HTTP/2!

Many teams deploy 4 Go gRPC pods behind a default Kubernetes `ClusterIP` Service (**Layer 4 / TCP**), then wonder why **95% of traffic hits Pod #1** while Pods #2, #3, and #4 sit idle!

**Why?** Because gRPC multiplexes every RPC onto **one long-lived HTTP/2 TCP connection**! A Layer 4 load balancer only balances *new TCP connections*, not individual RPCs inside an open connection!

**3 Production Solutions**:
1. **Layer 7 Proxy / Service Mesh**: deploy **Envoy**, **Nginx gRPC**, **Istio**, or **Linkerd** to balance per-RPC at Layer 7!
2. **Client-Side Load Balancing + Kubernetes Headless Service**: target `dns:///todo-grpc-headless:50051` with `grpc.WithDefaultServiceConfig('{"loadBalancingPolicy":"round_robin"}')`.
3. **Server `MaxConnectionAge`**: periodically sends a polite HTTP/2 `GOAWAY` so clients reconnect and spread evenly onto newly scaled pods!

## 4. Keepalive & Graceful Shutdown (`cmd/server/main.go`)

```go
grpcServer := grpc.NewServer(
	grpc.KeepaliveParams(keepalive.ServerParameters{
		MaxConnectionIdle:     5 * time.Minute,
		MaxConnectionAge:      10 * time.Minute, // helps rebalance during autoscaling!
		MaxConnectionAgeGrace: 30 * time.Second,
		Time:                  2 * time.Minute,
		Timeout:               20 * time.Second,
	}),
)

// Graceful Shutdown on SIGINT / SIGTERM:
go func() {
	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
	<-sigCh

	log.Println("Shutdown signal received, draining gRPC server...")
	healthSrv.SetServingStatus("", healthpb.HealthCheckResponse_NOT_SERVING)

	// Drain active RPCs, falling back to Stop() after 15s
	stopped := make(chan struct{})
	go func() {
		grpcServer.GracefulStop()
		close(stopped)
	}()

	select {
	case <-stopped:
		log.Println("gRPC GracefulStop completed cleanly.")
	case <-time.After(15 * time.Second):
		log.Println("GracefulStop timed out, forcing Stop().")
		grpcServer.Stop()
	}
}()
```

## Official Documentation References

- [gRPC Blog: Load Balancing in Kubernetes (L4 vs L7)](https://grpc.io/blog/grpc-load-balancing/)
- [gRPC Go Keepalive Parameters](https://pkg.go.dev/google.golang.org/grpc/keepalive)
- [Grafana k6 gRPC Testing (`k6/net/grpc`)](https://grafana.com/docs/k6/latest/javascript-api/k6-net-grpc/)

## Challenges

### Challenge 1: Why Pair `GracefulStop()` with a Fallback `Stop()` Timeout?

What happens during a Kubernetes rolling update if one long-lived **Bidirectional Stream** stays open indefinitely and you call only `grpcServer.GracefulStop()`?

<details>
<summary>Show solution</summary>

`GracefulStop()` waits forever until **every open RPC (including endless streams)** finishes, causing Kubernetes to hard-kill the pod with `SIGKILL` after `terminationGracePeriodSeconds`! Adding a 15-second fallback to `grpcServer.Stop()` guarantees controlled exit.

</details>

### Challenge 2: How Does `MaxConnectionAge: 10 * time.Minute` Help Kubernetes Autoscaling (HPA)?

Explain how `MaxConnectionAge` redistributes load onto newly launched pods.

<details>
<summary>Show solution</summary>

When a connection reaches `MaxConnectionAge`, the server transmits a clean HTTP/2 **`GOAWAY`** frame. The gRPC client seamlessly opens a fresh connection with zero request errors, landing on newly scaled-up HPA pods!

</details>

## Series Wrap-Up

Congratulations! You have completed all 7 parts of **gRPC Zero to Hero & Production Golang**:
- **Foundations & Contracts**: HTTP/2 + Protobuf vs REST/GraphQL, `proto3` + `reserved` compatibility, and `protoc` codegen.
- **RPCs & Security**: Unary CRUD + `codes.*` + Context Deadlines, all 3 Streaming modes (Server, 64 KB Client Upload, Bidirectional), Unary/Stream Interceptors (Logging, Recovery, JWT Metadata), and **mTLS**.
- **Production & Scale**: **`grpc-gateway`** (REST + OpenAPI), Kubernetes gRPC Health Checks, Reflection + `grpcurl`, **`bufconn`** tests, **Grafana k6 (`k6/net/grpc`)** load testing, L7 Load Balancing + `MaxConnectionAge`, and `GracefulStop`.

Back to [Blog Index](/en/blog/).
