---
title: "gRPC Middleware: Unary & Stream Interceptors (Logging, Recovery, JWT Metadata Auth), & mTLS Security"
---

# gRPC Middleware: Unary & Stream Interceptors (Logging, Recovery, JWT Metadata Auth), & mTLS Security

In REST (Gin/Echo), cross-cutting concerns like logging, panic recovery, and JWT auth live in HTTP Middleware. In gRPC, the exact equivalent is **Interceptors (`UnaryServerInterceptor` & `StreamServerInterceptor`)**, and HTTP headers become **gRPC Metadata**!

## 1. Structured Logging & Panic Recovery Interceptor (`internal/interceptor/logging.go`)

Without a recovery interceptor, a single `nil pointer` panic inside one RPC crashes the **entire gRPC server process** and drops every active client!

```go
package interceptor

import (
	"context"
	"log/slog"
	"runtime/debug"
	"time"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

func LoggingAndRecoveryUnary() grpc.UnaryServerInterceptor {
	return func(
		ctx context.Context,
		req any,
		info *grpc.UnaryServerInfo,
		handler grpc.UnaryHandler,
	) (resp any, err error) {
		start := time.Now()

		// 1. Catch panics so the process never dies!
		defer func() {
			if r := recover(); r != nil {
				slog.Error("gRPC panic recovered",
					"method", info.FullMethod,
					"panic", r,
					"stack", string(debug.Stack()),
				)
				err = status.Error(codes.Internal, "internal server error")
			}
		}()

		// 2. Execute the actual RPC handler
		resp, err = handler(ctx, req)

		// 3. Log method, gRPC status code, and latency
		slog.Info("gRPC unary request",
			"method", info.FullMethod,
			"code", status.Code(err).String(),
			"duration_ms", time.Since(start).Milliseconds(),
		)
		return resp, err
	}
}
```

## 2. JWT Auth Interceptor via gRPC Metadata (`internal/interceptor/auth.go`)

Clients attach tokens via `metadata.AppendToOutgoingContext(ctx, "authorization", "Bearer <jwt>")`, and servers read them with **`metadata.FromIncomingContext(ctx)`**:

```go
package interceptor

import (
	"context"
	"strings"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

type ctxKey string

const UserIDKey ctxKey = "user_id"

// Public methods that bypass JWT checks (e.g. Health Check & Login)
var publicMethods = map[string]bool{
	"/grpc.health.v1.Health/Check": true,
	"/auth.v1.AuthService/Login":   true,
}

func AuthUnary(verifyJWT func(token string) (string, error)) grpc.UnaryServerInterceptor {
	return func(
		ctx context.Context,
		req any,
		info *grpc.UnaryServerInfo,
		handler grpc.UnaryHandler,
	) (any, error) {
		if publicMethods[info.FullMethod] {
			return handler(ctx, req)
		}

		md, ok := metadata.FromIncomingContext(ctx)
		if !ok {
			return nil, status.Error(codes.Unauthenticated, "missing metadata")
		}

		// gRPC metadata keys are ALWAYS normalized to lowercase!
		authVals := md.Get("authorization")
		if len(authVals) == 0 || !strings.HasPrefix(authVals[0], "Bearer ") {
			return nil, status.Error(codes.Unauthenticated, "missing Bearer authorization metadata")
		}

		token := strings.TrimPrefix(authVals[0], "Bearer ")
		userID, err := verifyJWT(token)
		if err != nil {
			return nil, status.Error(codes.Unauthenticated, "invalid or expired token")
		}

		ctxWithUser := context.WithValue(ctx, UserIDKey, userID)
		return handler(ctxWithUser, req)
	}
}
```

### Chaining Multiple Interceptors with `grpc.ChainUnaryInterceptor`

```go
grpcServer := grpc.NewServer(
	grpc.ChainUnaryInterceptor(
		interceptor.LoggingAndRecoveryUnary(), // outermost: catches panics & logs every call
		interceptor.AuthUnary(verifyJWT),      // verifies JWT before entering service logic
	),
)
```

## 3. Enabling TLS 1.3 & Mutual TLS (mTLS) Between Microservices

Never ship `insecure.NewCredentials()` to production! For sensitive service-to-service traffic (Order Service -> Payment Service), enable **mTLS** so both server and client verify each other's X.509 certificates:

```go
cert, err := tls.LoadX509KeyPair("certs/server.crt", "certs/server.key")
caPem, err := os.ReadFile("certs/ca.crt")
certPool := x509.NewCertPool()
certPool.AppendCertsFromPEM(caPem)

tlsCfg := &tls.Config{
	Certificates: []tls.Certificate{cert},
	ClientAuth:   tls.RequireAndVerifyClientCert, // enforce valid client certificate!
	ClientCAs:    certPool,
	MinVersion:   tls.VersionTLS13,
}

grpcServer := grpc.NewServer(
	grpc.Creds(credentials.NewTLS(tlsCfg)),
	grpc.ChainUnaryInterceptor(
		interceptor.LoggingAndRecoveryUnary(),
		interceptor.AuthUnary(verifyJWT),
	),
)
```

## Official Documentation References

- [gRPC Go Interceptors & `go-grpc-middleware`](https://github.com/grpc-ecosystem/go-grpc-middleware)
- [gRPC Authentication & TLS/mTLS Guide](https://grpc.io/docs/guides/auth/)

## Challenges

### Challenge 1: Why Does Interceptor Order in `grpc.ChainUnaryInterceptor` Matter?

What goes wrong if `AuthUnary` runs **before** `LoggingAndRecoveryUnary`?

<details>
<summary>Show solution</summary>

1. When `AuthUnary` rejects an unauthorized request, `LoggingAndRecoveryUnary` never runs, leaving **unauthorized access attempts unlogged**!
2. Any panic inside `AuthUnary` goes unrecovered and crashes the whole process! Always put **Logging & Recovery first (outermost)** in the chain.

</details>

### Challenge 2: Why Always Use `md.Get("authorization")` Instead of Direct Map Access `md["Authorization"]`?

What happens if a client sends `"Authorization"` and the server reads `md["Authorization"]` directly?

<details>
<summary>Show solution</summary>

HTTP/2 mandates **lowercase** header/metadata keys (`"authorization"`). Direct map indexing `md["Authorization"]` always returns an empty slice! Calling **`md.Get("authorization")`** automatically lowercases the lookup key.

</details>

## Summary

- Wire Logging, Panic Recovery, and JWT Metadata Auth cleanly via **`grpc.ChainUnaryInterceptor`** (and `ChainStreamInterceptor`).
- Replace `insecure` with **TLS 1.3 / mTLS (`tls.RequireAndVerifyClientCert`)** for zero-trust microservice communication.

Next: [Bridging Browsers & Production: gRPC-Gateway (REST + OpenAPI), Health Checks, Reflection, & Docker Compose](/en/blog/grpc-go-06-grpc-gateway-healthcheck-reflection-docker).
