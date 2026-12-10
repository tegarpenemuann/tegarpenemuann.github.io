---
title: "Menjembatani Browser & Produksi: gRPC-Gateway (REST + OpenAPI), gRPC Health Check, Reflection, & Docker Compose"
---

# Menjembatani Browser & Produksi: gRPC-Gateway (REST + OpenAPI), gRPC Health Check, Reflection, & Docker Compose

Dua pertanyaan yang selalu muncul saat tim mengadopsi gRPC di produksi:
1. *"Bagaimana frontend web browser / mobile memanggil server gRPC kita tanpa kita menulis ulang semua handler REST?"* -> Jawabannya **`grpc-gateway`**!
2. *"Bagaimana Kubernetes mengecek apakah pod gRPC sehat, dan bagaimana developer men-debug endpoint gRPC di lokal?"* -> Jawabannya **gRPC Health Protocol** & **Server Reflection + `grpcurl`**!

## 1. Satu Kode Go untuk gRPC + REST JSON Sekaligus dengan `grpc-gateway`

Dengan menambahkan anotasi `google.api.http` langsung di `.proto`, **`grpc-gateway`** men-generate reverse-proxy HTTP/JSON otomatis yang menerjemahkan request REST (`POST /api/v1/todos`) langsung ke server gRPC Go kamu!

```protobuf
import "google/api/annotations.proto";

service TodoService {
  rpc CreateTodo(CreateTodoRequest) returns (CreateTodoResponse) {
    option (google.api.http) = {
      post: "/api/v1/todos"
      body: "*"
    };
  }

  rpc GetTodo(GetTodoRequest) returns (GetTodoResponse) {
    option (google.api.http) = {
      get: "/api/v1/todos/{id}"
    };
  }

  rpc ListTodos(ListTodosRequest) returns (ListTodosResponse) {
    option (google.api.http) = {
      get: "/api/v1/todos"
    };
  }
}
```

Menjalankan HTTP REST Gateway berdampingan dengan gRPC Server di Go:

```go
gwmux := runtime.NewServeMux()
opts := []grpc.DialOption{grpc.WithTransportCredentials(insecure.NewCredentials())}

if err := todov1.RegisterTodoServiceHandlerFromEndpoint(ctx, gwmux, "localhost:50051", opts); err != nil {
	log.Fatal(err)
}

log.Println("REST Gateway berjalan di http://localhost:8080 -> diteruskan ke gRPC :50051")
http.ListenAndServe(":8080", gwmux)
```

Bonus luar biasa: tambahkan plugin `protoc-gen-openapiv2` untuk langsung men-generate file **Swagger / OpenAPI JSON** dari `.proto` yang sama!

## 2. Standard gRPC Health Checking Protocol (Untuk Kubernetes!)

Sejak Kubernetes 1.24+, Kubernetes mendukung **`grpc` probe bawaan** tanpa perlu endpoint HTTP `/health` terpisah! Cukup daftarkan service resmi `google.golang.org/grpc/health`:

```go
import (
	"google.golang.org/grpc/health"
	healthpb "google.golang.org/grpc/health/grpc_health_v1"
	"google.golang.org/grpc/reflection"
)

healthSrv := health.NewServer()
healthpb.RegisterHealthServer(grpcServer, healthSrv)
healthSrv.SetServingStatus("", healthpb.HealthCheckResponse_SERVING)
healthSrv.SetServingStatus("todo.v1.TodoService", healthpb.HealthCheckResponse_SERVING)

// Server Reflection: hanya aktifkan di dev/staging untuk debugging pakai grpcurl / Postman!
if os.Getenv("APP_ENV") != "production" {
	reflection.Register(grpcServer)
}
```

Lalu di manifest Kubernetes Deployment cukup tulis:

```yaml
readinessProbe:
  grpc:
    port: 50051
  initialDelaySeconds: 5
  periodSeconds: 10
```

## 3. Debugging Instan di Terminal dengan `grpcurl`

Dengan Server Reflection aktif di lokal, kamu bisa memanggil gRPC semudah `curl` tanpa perlu membawa file `.proto`:

```bash
# Lihat semua service & method yang tersedia
grpcurl -plaintext localhost:50051 list
grpcurl -plaintext localhost:50051 list todo.v1.TodoService

# Panggil RPC CreateTodo langsung dengan payload JSON!
grpcurl -plaintext -d '{"title":"Tes dari grpcurl","priority":"PRIORITY_HIGH"}' \
  localhost:50051 todo.v1.TodoService/CreateTodo
```

## 4. Menjalankan Stack gRPC + Postgres dengan Docker Compose (`docker-compose.yml`)

```yaml
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: app
      POSTGRES_PASSWORD: secret
      POSTGRES_DB: todo_grpc
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app -d todo_grpc"]
      interval: 5s
      timeout: 3s
      retries: 5

  todo-grpc:
    build: .
    ports:
      - "50051:50051" # gRPC HTTP/2
      - "8080:8080"   # grpc-gateway REST JSON
    environment:
      APP_ENV: development
      DATABASE_URL: postgres://app:secret@postgres:5432/todo_grpc?sslmode=disable
    depends_on:
      postgres:
        condition: service_healthy
```

## Referensi Dokumentasi Resmi

- [grpc-gateway Official Documentation](https://grpc-ecosystem.github.io/grpc-gateway/)
- [Kubernetes Native gRPC Liveness & Readiness Probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/#define-a-grpc-liveness-probe)
- [grpcurl CLI Tool](https://github.com/fullstorydev/grpcurl)

## Challenge

### Challenge 1: Kenapa Saat Graceful Shutdown Kita Mengubah Status Health ke `NOT_SERVING` Terlebih Dahulu?

Apa manfaat memanggil `healthSrv.SetServingStatus("", healthpb.HealthCheckResponse_NOT_SERVING)` sesaat sebelum mematikan server gRPC?

<details>
<summary>Lihat solusi</summary>

Load balancer dan Kubernetes Readiness Probe segera mengetahui bahwa pod ini sedang bersiap mati, sehingga mereka **berhenti mengarahkan traffic baru** ke pod tersebut sementara request yang sedang berjalan diselesaikan dengan mulus (*zero-downtime deployment*).

</details>

### Challenge 2: Kenapa Server Reflection (`reflection.Register`) Sebaiknya Dimatikan pada Server gRPC Publik?

Apa kesamaan risiko keamanan antara gRPC Server Reflection dan GraphQL Introspection?

<details>
<summary>Lihat solusi</summary>

Keduanya mengekspos seluruh daftar service, method internal, dan struktur field proto kepada siapa pun yang bisa terhubung (`grpcurl list`), mempermudah penyerang memetakan seluruh permukaan API. Nyalakan Reflection di lokal/staging atau hanya pada jaringan internal privat.

</details>

## Ringkasan

- Gunakan **`grpc-gateway`** agar 1 definisi `.proto` langsung menghasilkan gRPC, REST JSON, dan dokumentasi OpenAPI sekaligus.
- Daftarkan **`grpc.health.v1`** untuk Kubernetes native probe dan gunakan **Server Reflection + `grpcurl`** untuk debugging lokal yang super cepat.

Lanjut ke [Testing Cepat (`bufconn`), Load Testing gRPC dengan Grafana k6 (`k6/net/grpc`), Keepalive, & Graceful Stop](/blog/grpc-go-07-testing-bufconn-loadtest-k6-tuning).
