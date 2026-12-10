---
title: "Bridging Browsers & Production: gRPC-Gateway (REST + OpenAPI), Health Checks, Reflection, & Docker Compose"
---

# Bridging Browsers & Production: gRPC-Gateway (REST + OpenAPI), Health Checks, Reflection, & Docker Compose

Two practical questions arise in every production gRPC rollout:
1. *"How can browser SPAs and public clients call our Go gRPC service without rewriting every REST handler?"* -> **`grpc-gateway`**!
2. *"How does Kubernetes probe a gRPC pod, and how do engineers debug RPCs locally?"* -> **gRPC Health Protocol** & **Server Reflection + `grpcurl`**!

## 1. One Go Codebase for Both gRPC & REST JSON with `grpc-gateway`

Annotate your `.proto` RPCs with `google.api.http` and **`grpc-gateway`** generates an HTTP/JSON reverse proxy translating `POST /api/v1/todos` straight into gRPC calls!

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

Run the REST Gateway right alongside your gRPC server:

```go
gwmux := runtime.NewServeMux()
opts := []grpc.DialOption{grpc.WithTransportCredentials(insecure.NewCredentials())}

if err := todov1.RegisterTodoServiceHandlerFromEndpoint(ctx, gwmux, "localhost:50051", opts); err != nil {
	log.Fatal(err)
}

log.Println("REST Gateway listening on http://localhost:8080 -> forwarding to gRPC :50051")
http.ListenAndServe(":8080", gwmux)
```

Bonus: add `protoc-gen-openapiv2` to auto-generate **Swagger / OpenAPI JSON** directly from the exact same `.proto`!

## 2. Standard gRPC Health Checking Protocol (For Kubernetes!)

Kubernetes 1.24+ natively probes gRPC containers with zero extra HTTP endpoints! Register `google.golang.org/grpc/health`:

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

// Server Reflection: enable only in dev/staging for grpcurl & Postman debugging!
if os.Getenv("APP_ENV") != "production" {
	reflection.Register(grpcServer)
}
```

Kubernetes Deployment manifest:

```yaml
readinessProbe:
  grpc:
    port: 50051
  initialDelaySeconds: 5
  periodSeconds: 10
```

## 3. Instant CLI Debugging with `grpcurl`

With Server Reflection enabled locally, inspect and invoke RPCs as easily as `curl`:

```bash
# List available services and RPC methods
grpcurl -plaintext localhost:50051 list
grpcurl -plaintext localhost:50051 list todo.v1.TodoService

# Invoke CreateTodo with JSON directly!
grpcurl -plaintext -d '{"title":"Test via grpcurl","priority":"PRIORITY_HIGH"}' \
  localhost:50051 todo.v1.TodoService/CreateTodo
```

## 4. Local gRPC + PostgreSQL Stack with Docker Compose (`docker-compose.yml`)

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

## Official Documentation References

- [grpc-gateway Official Documentation](https://grpc-ecosystem.github.io/grpc-gateway/)
- [Kubernetes Native gRPC Probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/#define-a-grpc-liveness-probe)
- [grpcurl CLI Tool](https://github.com/fullstorydev/grpcurl)

## Challenges

### Challenge 1: Why Flip Health Status to `NOT_SERVING` First During Graceful Shutdown?

What happens when you call `healthSrv.SetServingStatus("", healthpb.HealthCheckResponse_NOT_SERVING)` right before stopping the gRPC server?

<details>
<summary>Show solution</summary>

Load balancers and Kubernetes Readiness Probes immediately stop routing fresh RPC traffic to the shutting-down pod while existing in-flight calls drain cleanly (*zero-downtime rolling deploys*).

</details>

### Challenge 2: Why Disable Server Reflection (`reflection.Register`) on Public Production Servers?

How is gRPC Server Reflection similar to GraphQL Introspection from a security perspective?

<details>
<summary>Show solution</summary>

Both let anyone enumerate every service, internal method, and schema field (`grpcurl list`), handing attackers a complete API blueprint. Keep Reflection limited to local/staging or private internal networks.

</details>

## Summary

- Use **`grpc-gateway`** to serve gRPC, REST JSON, and OpenAPI docs from a single `.proto` file.
- Wire **`grpc.health.v1`** for Kubernetes native probes and **Server Reflection + `grpcurl`** for fast local debugging.

Next: [Fast In-Memory Testing (`bufconn`), Grafana k6 (`k6/net/grpc`) Load Testing, L7 Load Balancing, & Graceful Stop](/en/blog/grpc-go-07-testing-bufconn-loadtest-k6-tuning).
