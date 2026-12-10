---
title: "Testing Cepat (bufconn), Load Testing gRPC dengan Grafana k6 (k6/net/grpc), Keepalive, & Graceful Stop"
---

# Testing Cepat (`bufconn`), Load Testing gRPC dengan Grafana k6 (`k6/net/grpc`), Keepalive, & Graceful Stop

Di bagian penutup ini kita memastikan server gRPC Go kamu **100% siap tempur di produksi**: menulis integration test in-memory super cepat memakai **`bufconn`**, menguji ribuan RPS dengan **Grafana k6 (`k6/net/grpc`)**, memahami **jebakan L4 vs L7 Load Balancing pada HTTP/2**, serta memasang **Keepalive & GracefulStop**!

## 1. Integration Test gRPC Super Cepat In-Memory dengan `bufconn`

Mengapa membuka port TCP sungguhan di unit test sering flaky (*address already in use*)? Package resmi **`google.golang.org/grpc/test/bufconn`** menyimulasikan koneksi jaringan penuh **di dalam buffer RAM**! Seluruh pipeline (serialization Protobuf, interceptors, metadata, hingga service logic) teruji nyata dalam beberapa milidetik!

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
		t.Fatalf("gagal dial bufconn: %v", err)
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
		t.Fatalf("GetTodo tidak cocok: got=%+v err=%v", got, err)
	}

	// 2. Validation error path
	_, err = client.CreateTodo(ctx, &todov1.CreateTodoRequest{Title: "a"})
	if status.Code(err) != codes.InvalidArgument {
		t.Fatalf("expected InvalidArgument, got %v", status.Code(err))
	}
}
```

Jalankan dengan Race Detector:

```bash
go test -v -race ./...
```

## 2. Load Testing Server gRPC Go dengan Grafana k6 (`k6/net/grpc`)

Uji langsung performa throughput dan `p(95)` latency server gRPC Go kamu tanpa perlu menulis harness kustom:

```javascript
import grpc from 'k6/net/grpc';
import { check } from 'k6';

const client = new grpc.Client();
client.load(['./proto'], 'todo/v1/todo.proto');

export const options = {
  scenarios: {
    grpc_load: {
      executor: 'constant-arrival-rate',
      rate: 200, // target 200 RPC per detik!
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

## 3. Jebakan Paling Terkenal di Produksi: L4 vs L7 Load Balancing HTTP/2!

Banyak tim men-deploy 4 pod gRPC Go di belakang Kubernetes `Service` default (`ClusterIP`, yang bekerja di **Layer 4 / TCP**), lalu kaget melihat **95% traffic menumpuk di Pod #1 saja** sementara Pod #2, #3, #4 menganggur!

**Kenapa?** Karena gRPC memakai **1 koneksi TCP HTTP/2 jangka panjang** yang di-multiplex! Load Balancer Layer 4 hanya menyeimbangkan *koneksi TCP baru*, bukan *per-RPC request* di dalam koneksi yang sudah terbuka!

**3 Solusi Produksi**:
1. **Layer 7 Proxy / Service Mesh**: pakai **Envoy**, **Nginx gRPC**, **Istio**, atau **Linkerd** yang mengerti HTTP/2 dan membagi beban per-RPC!
2. **Client-Side Load Balancing + Headless Service Kubernetes**: pakai `dns:///todo-grpc-headless:50051` + `grpc.WithDefaultServiceConfig('{"loadBalancingPolicy":"round_robin"}')`.
3. **Server `MaxConnectionAge`**: memaksa koneksi panjang di-recycle secara sopan setiap beberapa menit agar client otomatis menyebar ulang ke pod baru saat autoscaling!

## 4. Keepalive & Graceful Shutdown Produksi (`cmd/server/main.go`)

```go
grpcServer := grpc.NewServer(
	grpc.KeepaliveParams(keepalive.ServerParameters{
		MaxConnectionIdle:     5 * time.Minute,
		MaxConnectionAge:      10 * time.Minute, // bantu rebalance saat autoscaling!
		MaxConnectionAgeGrace: 30 * time.Second,
		Time:                  2 * time.Minute,
		Timeout:               20 * time.Second,
	}),
)

// Graceful Shutdown saat menerima SIGINT / SIGTERM:
go func() {
	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
	<-sigCh

	log.Println("Menerima sinyal shutdown, menghentikan gRPC dengan rapi...")
	healthSrv.SetServingStatus("", healthpb.HealthCheckResponse_NOT_SERVING)

	// Selesaikan seluruh RPC aktif, atau paksa Stop() bila melewati 15 detik
	stopped := make(chan struct{})
	go func() {
		grpcServer.GracefulStop()
		close(stopped)
	}()

	select {
	case <-stopped:
		log.Println("gRPC GracefulStop selesai bersih.")
	case <-time.After(15 * time.Second):
		log.Println("Timeout graceful stop, memanggil Force Stop().")
		grpcServer.Stop()
	}
}()
```

## Referensi Dokumentasi Resmi

- [gRPC Blog: Load Balancing in Kubernetes (L4 vs L7)](https://grpc.io/blog/grpc-load-balancing/)
- [gRPC Go Keepalive Parameters](https://pkg.go.dev/google.golang.org/grpc/keepalive)
- [Grafana k6 gRPC Testing (`k6/net/grpc`)](https://grafana.com/docs/k6/latest/javascript-api/k6-net-grpc/)

## Challenge

### Challenge 1: Kenapa Kita Menggabungkan `GracefulStop()` dengan Fallback Timer `Stop()`?

Apa yang terjadi saat Kubernetes mengirim `SIGTERM` jika ada 1 koneksi **Bidirectional Streaming** yang tetap terbuka selama berjam-jam dan kita hanya memanggil `grpcServer.GracefulStop()` tanpa timeout fallback?

<details>
<summary>Lihat solusi</summary>

`GracefulStop()` akan terus menunggu sampai **semua RPC (termasuk stream panjang)** selesai. Akibatnya pod bisa menggantung hingga Kubernetes membunuhnya secara paksa dengan `SIGKILL` setelah `terminationGracePeriodSeconds`! Menambahkan fallback `time.After(15 * time.Second)` -> `grpcServer.Stop()` menjamin proses keluar dengan terkendali.

</details>

### Challenge 2: Kenapa `MaxConnectionAge: 10 * time.Minute` Membantu Autoscaling Kubernetes?

Jelaskan bagaimana `MaxConnectionAge` membantu menyebarkan traffic ke pod baru yang baru saja lahir akibat HPA (Horizontal Pod Autoscaler).

<details>
<summary>Lihat solusi</summary>

Ketika `MaxConnectionAge` tercapai, server gRPC mengirim frame HTTP/2 **`GOAWAY`** secara sopan ke client. Client gRPC otomatis membuka koneksi baru tanpa error, dan koneksi baru tersebut akan diarahkan ke pod-pod baru yang baru di-scale up oleh HPA!

</details>

## Ringkasan Seri Belajar gRPC dengan Golang

Selamat! Kamu telah menuntaskan seluruh 7 bagian **Belajar gRPC Zero to Hero & Implementasi Golang**:
- **Fondasi & Kontrak**: HTTP/2 + Protobuf vs REST/GraphQL, `proto3` + `reserved` backward compatibility, dan `protoc` codegen.
- **RPC & Keamanan**: Unary CRUD + `codes.*` + Context Deadlines, 3 Mode Streaming (Server, Client Upload 64 KB, Bidirectional), Unary/Stream Interceptors (Logging, Recovery, JWT Metadata), dan **mTLS**.
- **Produksi & Scale**: **`grpc-gateway`** (REST + OpenAPI), Kubernetes gRPC Health Check, Reflection + `grpcurl`, unit test **`bufconn`**, load test **Grafana k6 (`k6/net/grpc`)**, L7 Load Balancing + `MaxConnectionAge`, dan `GracefulStop`.

Kembali ke [Daftar Artikel Blog](/blog/).
