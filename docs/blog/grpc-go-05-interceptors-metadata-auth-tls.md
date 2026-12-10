---
title: "Middleware gRPC: Unary & Stream Interceptors (Logging, Recovery, Auth JWT via Metadata), & Keamanan mTLS"
---

# Middleware gRPC: Unary & Stream Interceptors (Logging, Recovery, Auth JWT via Metadata), & Keamanan mTLS

Di REST (Gin/Echo), kita menaruh logging, panic recovery, dan verifikasi JWT di dalam HTTP Middleware agar tidak diulang di 50 handler. Di gRPC, padanan persisnya adalah **Interceptors (`UnaryServerInterceptor` & `StreamServerInterceptor`)**, sedangkan padanan HTTP Header adalah **gRPC Metadata**!

## 1. Logging & Panic Recovery Interceptor (`internal/interceptor/logging.go`)

Tanpa recovery interceptor, 1 panic `nil pointer` di satu RPC akan mematikan **seluruh proses server gRPC** beserta ribuan koneksi aktif lain!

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

		// 1. Panic recovery agar server tidak pernah crash!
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

		// 2. Jalankan handler RPC asli
		resp, err = handler(ctx, req)

		// 3. Structured logging durasi + status code
		slog.Info("gRPC unary request",
			"method", info.FullMethod,
			"code", status.Code(err).String(),
			"duration_ms", time.Since(start).Milliseconds(),
		)
		return resp, err
	}
}
```

## 2. Auth JWT Interceptor Membaca gRPC Metadata (`internal/interceptor/auth.go`)

Di gRPC, client mengirim token lewat `metadata.AppendToOutgoingContext(ctx, "authorization", "Bearer <jwt>")`, lalu server membacanya dengan **`metadata.FromIncomingContext(ctx)`**:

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

// Daftar method publik yang boleh dipanggil tanpa JWT (misal Health Check & Login)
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
			return nil, status.Error(codes.Unauthenticated, "metadata tidak ditemukan")
		}

		// Kunci metadata gRPC SELALU otomatis diubah menjadi huruf kecil (lowercase)!
		authVals := md.Get("authorization")
		if len(authVals) == 0 || !strings.HasPrefix(authVals[0], "Bearer ") {
			return nil, status.Error(codes.Unauthenticated, "header authorization Bearer wajib diisi")
		}

		token := strings.TrimPrefix(authVals[0], "Bearer ")
		userID, err := verifyJWT(token)
		if err != nil {
			return nil, status.Error(codes.Unauthenticated, "token tidak valid atau kadaluwarsa")
		}

		ctxWithUser := context.WithValue(ctx, UserIDKey, userID)
		return handler(ctxWithUser, req)
	}
}
```

### Merangkai Banyak Interceptor dengan `grpc.ChainUnaryInterceptor`

```go
grpcServer := grpc.NewServer(
	grpc.ChainUnaryInterceptor(
		interceptor.LoggingAndRecoveryUnary(), // paling luar: menangkap panic & log semua RPC
		interceptor.AuthUnary(verifyJWT),      // memverifikasi JWT sebelum masuk service
	),
)
```

## 3. Mengaktifkan Enkripsi TLS & Mutual TLS (mTLS) Antar Microservice

Di produksi, **jangan pernah gunakan `insecure.NewCredentials()`**! Untuk komunikasi antar microservice yang sangat sensitif (seperti Order Service -> Payment Service), gunakan **mTLS** agar server dan client saling memverifikasi sertifikat X.509 satu sama lain:

```go
// Server mTLS (memverifikasi sertifikat client menggunakan CA bersama)
cert, err := tls.LoadX509KeyPair("certs/server.crt", "certs/server.key")
caPem, err := os.ReadFile("certs/ca.crt")
certPool := x509.NewCertPool()
certPool.AppendCertsFromPEM(caPem)

tlsCfg := &tls.Config{
	Certificates: []tls.Certificate{cert},
	ClientAuth:   tls.RequireAndVerifyClientCert, // wajib client punya sertifikat sah dari CA!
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

## Referensi Dokumentasi Resmi

- [gRPC Go Interceptors & `go-grpc-middleware`](https://github.com/grpc-ecosystem/go-grpc-middleware)
- [gRPC Authentication & TLS/mTLS Guide](https://grpc.io/docs/guides/auth/)

## Challenge

### Challenge 1: Kenapa Urutan Interceptor di `grpc.ChainUnaryInterceptor` Sangat Berpengaruh?

Apa yang terjadi jika `AuthUnary` diletakkan **sebelum** `LoggingAndRecoveryUnary`?

<details>
<summary>Lihat solusi</summary>

1. Jika `AuthUnary` menolak request dengan `Unauthenticated`, `LoggingAndRecoveryUnary` tidak pernah terpanggil sehingga **percobaan akses ilegal tidak pernah tercatat di log**!
2. Jika terjadi panic di dalam `AuthUnary`, recovery belum aktif sehingga seluruh server gRPC crash! Itulah sebabnya **Logging & Recovery wajib selalu berada di posisi paling luar (pertama)** dalam chain.

</details>

### Challenge 2: Kenapa `md.Get("Authorization")` Harus Mengerti Bahwa Key Metadata Selalu Lowercase?

Apa yang terjadi di Go saat client mengirim metadata `"Authorization"` dan server memanggil `md["Authorization"]` langsung dibanding `md.Get("authorization")`?

<details>
<summary>Lihat solusi</summary>

HTTP/2 mewajibkan seluruh nama header/metadata dalam **huruf kecil (lowercase)** (`"authorization"`). Mengakses map langsung `md["Authorization"]` akan selalu mengembalikan slice kosong! Selalu gunakan method **`md.Get("authorization")`** yang otomatis menormalisasi key ke lowercase.

</details>

## Ringkasan

- Gunakan **`grpc.ChainUnaryInterceptor`** (dan `ChainStreamInterceptor`) untuk Logging, Panic Recovery, dan Auth JWT via `metadata.FromIncomingContext`.
- Di produksi, ganti `insecure` dengan **TLS 1.3 / mTLS (`tls.RequireAndVerifyClientCert`)** untuk keamanan *zero-trust* antar microservice.

Lanjut ke [Menjembatani Browser & Produksi: gRPC-Gateway (REST + OpenAPI), gRPC Health Check, Reflection, & Docker Compose](/blog/grpc-go-06-grpc-gateway-healthcheck-reflection-docker).
