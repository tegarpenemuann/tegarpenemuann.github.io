---
title: "Studi Kasus 1: Centralized Logging dari Go Clean Architecture (Gin + log/slog JSON + Request ID -> Filebeat -> Kibana)"
---

# Studi Kasus 1: Centralized Logging dari Go Clean Architecture (Gin + `log/slog` JSON + Request ID -> Filebeat -> Kibana)

Di Bagian 2-5 kita baru menguji log dummy dengan `echo`. Sekarang kita hubungkan **aplikasi Go Clean Architecture (Gin + `log/slog` + Viper)** langsung ke stack ELK kita!

Tujuannya: setiap HTTP request otomatis mendapat **`request_id` unik**, menulis log **JSON terstruktur** ke stdout + file `logs/go-order.log` (dipanen otomatis oleh Filebeat -> Logstash -> Elasticsearch), lengkap dengan simulasi endpoint lambat & error 500 agar grafik **Kibana Lens** langsung hidup!

## 1. Step 1: Struktur Folder & Instalasi Go

Di dalam folder proyek `elk-go-lab/` yang sudah kita buat di Bagian 2, tambahkan folder aplikasi Go:

```bash
# macOS / Linux / Git Bash
mkdir -p cmd/api internal/{config,logger,middleware,handler}
go mod init github.com/username/elk-go-lab
go get github.com/gin-gonic/gin github.com/google/uuid github.com/spf13/viper
```

## 2. Step 2: Setup Logger JSON Multi-Output (`internal/logger/logger.go`)

Menggunakan **`io.MultiWriter(os.Stdout, logFile)`** agar setiap baris `slog` tampil di terminal sekaligus tersimpan ke `logs/go-order.log` untuk dibaca **Filebeat** dalam milidetik!

```go
package logger

import (
	"io"
	"log/slog"
	"os"
	"path/filepath"
)

func Init(serviceName, logFilePath string) (*slog.Logger, func() error, error) {
	if err := os.MkdirAll(filepath.Dir(logFilePath), 0o755); err != nil {
		return nil, nil, err
	}

	f, err := os.OpenFile(logFilePath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
	if err != nil {
		return nil, nil, err
	}

	writer := io.MultiWriter(os.Stdout, f)
	handler := slog.NewJSONHandler(writer, &slog.HandlerOptions{
		Level: slog.LevelInfo,
	})

	// Sematkan field "service" secara otomatis di SETIAP baris log!
	l := slog.New(handler).With(slog.String("service", serviceName))
	slog.SetDefault(l)
	return l, f.Close, nil
}
```

## 3. Step 3: Gin Structured Access Log Middleware (`internal/middleware/request_logger.go`)

Middleware ini menyuntikkan **`X-Request-ID`** ke header response & `context.Context`, lalu mencatat 1 ringkasan log terstruktur (`method`, `path`, `status`, `latency_ms`, `client_ip`, `request_id`) pada setiap request selesai!

```go
package middleware

import (
	"context"
	"log/slog"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type ctxKey string

const RequestIDKey ctxKey = "request_id"

func GetRequestID(ctx context.Context) string {
	if v, ok := ctx.Value(RequestIDKey).(string); ok {
		return v
	}
	return ""
}

func StructuredLogger() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()

		reqID := c.GetHeader("X-Request-ID")
		if reqID == "" {
			reqID = "req-" + uuid.NewString()[:8]
		}
		c.Header("X-Request-ID", reqID)

		// Simpan request_id ke standard context.Context agar terbawa ke Usecase & Repository!
		ctx := context.WithValue(c.Request.Context(), RequestIDKey, reqID)
		c.Request = c.Request.WithContext(ctx)

		c.Next()

		latencyMs := float64(time.Since(start).Microseconds()) / 1000.0
		status := c.Writer.Status()
		route := c.FullPath()
		if route == "" {
			route = c.Request.URL.Path
		}

		attrs := []any{
			slog.String("request_id", reqID),
			slog.String("method", c.Request.Method),
			slog.String("path", route),
			slog.Int("status", status),
			slog.Float64("latency_ms", latencyMs),
			slog.String("client_ip", c.ClientIP()),
		}

		switch {
		case status >= 500:
			slog.ErrorContext(ctx, "http request failed", attrs...)
		case status >= 400:
			slog.WarnContext(ctx, "http client error", attrs...)
		default:
			slog.InfoContext(ctx, "http request completed", attrs...)
		}
	}
}
```

## 4. Step 4: Entrypoint API dengan Simulasi Skenario Nyata (`cmd/api/main.go`)

```go
package main

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/username/elk-go-lab/internal/logger"
	"github.com/username/elk-go-lab/internal/middleware"
)

func main() {
	_, closeLog, err := logger.Init("order-api", "logs/go-order.log")
	if err != nil {
		panic(err)
	}
	defer closeLog()

	r := gin.New()
	r.Use(gin.Recovery(), middleware.StructuredLogger())

	r.POST("/api/v1/orders", func(c *gin.Context) {
		ctx := c.Request.Context()
		reqID := middleware.GetRequestID(ctx)

		var body struct {
			SKU string `json:"sku" binding:"required"`
		}
		if err := c.ShouldBindJSON(&body); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error(), "request_id": reqID})
			return
		}

		switch body.SKU {
		case "SLOW":
			slog.WarnContext(ctx, "slow inventory check detected",
				slog.String("request_id", reqID),
				slog.String("sku", body.SKU),
			)
			time.Sleep(950 * time.Millisecond)
		case "FAIL":
			slog.ErrorContext(ctx, "payment gateway connection refused",
				slog.String("request_id", reqID),
				slog.String("sku", body.SKU),
				slog.String("error", "dial tcp 10.0.4.12:443: i/o timeout"),
			)
			c.JSON(http.StatusBadGateway, gin.H{"error": "payment timeout", "request_id": reqID})
			return
		}

		slog.InfoContext(ctx, "order created",
			slog.String("request_id", reqID),
			slog.String("sku", body.SKU),
		)
		c.JSON(http.StatusCreated, gin.H{"status": "created", "request_id": reqID})
	})

	slog.Info("order-api listening on :8080")
	_ = r.Run(":8080")
}
```

## 5. Step 5: Jalankan & Uji Live ke Kibana!

```bash
go mod tidy
go run ./cmd/api
```

Di terminal kedua, kirim 3 request simulasi:

```bash
# 1. Normal (201 Created)
curl -X POST http://localhost:8080/api/v1/orders -H "Content-Type: application/json" -d '{"sku":"KOP-001"}'

# 2. Slow (950ms -> muncul di grafik p95 Latency Kibana!)
curl -X POST http://localhost:8080/api/v1/orders -H "Content-Type: application/json" -d '{"sku":"SLOW"}'

# 3. Error 502 (kembalikan request_id -> tempel di KQL Discover Kibana!)
curl -i -X POST http://localhost:8080/api/v1/orders -H "Content-Type: application/json" -d '{"sku":"FAIL"}'
```

Buka **Kibana Discover (`http://localhost:5601`)**, tempel `request_id: "req-..."` dari response error #3 -> kamu akan langsung melihat kronologi lengkap dari `payment gateway connection refused` hingga `http request failed` dengan status `502`!

## 6. Referensi Dokumentasi Resmi

- [Go Standard Library `log/slog` JSONHandler](https://pkg.go.dev/log/slog)
- [Elastic Common Schema (ECS) Logging Reference](https://www.elastic.co/guide/en/ecs/current/ecs-reference.html)

---

## Tantangan Mini

### Tantangan 1: Rotasi File Log (`lumberjack`) di Produksi
Jika aplikasi Go menulis terus-menerus ke `logs/go-order.log` selama 6 bulan, file log akan membengkak hingga puluhan GB dan memenuhi disk server! Bagaimana cara mencegahnya?

<details>
<summary>Lihat solusi</summary>

Ada 2 praktik standar produksi:
1. **Di Docker / Kubernetes (Paling Disarankan):** Tulis log JSON **hanya ke `os.Stdout`**, lalu biarkan runtime Docker/containerd menangani rotasi log (`max-size: 50m`, `max-file: 3`) sementara **Filebeat DaemonSet** memanen log kontainer dari `/var/log/containers/*.log`!
2. **Di VM / Bare Metal:** Bungkus file writer dengan **`gopkg.in/natefinch/lumberjack.v2`** (auto-rotate tiap `100 MB`, simpan maks 5 backup, kompresi gzip).

</details>

### Tantangan 2: Mengapa Kita Mencatat `c.FullPath()` dan Bukan `c.Request.URL.Path` di Field `path`?
Apa manfaatnya saat kamu membuat tabel **Top 10 Slowest Endpoints** di Kibana Lens?

<details>
<summary>Lihat solusi</summary>

Dengan `c.FullPath()`, ribuan request ke `/api/v1/orders/1`, `/api/v1/orders/2`, hingga `/api/v1/orders/99999` tergabung rapi ke dalam satu bucket **`/api/v1/orders/:id`** sehingga perhitungan rata-rata & p95 latensi per endpoint di Kibana Lens akurat dan hemat memori agregasi!

</details>

---

**Bagian sebelumnya:** [Bagian 5 - Kibana Mastery: Data Views, KQL, & Lens Dashboard](/blog/elk-dasar-05-kibana-mastery-data-views-kql-lens-dashboard) | **Bagian berikutnya:** [Bagian 7 - Studi Kasus 2: Search Engine E-Commerce di Go (`go-elasticsearch/v8`: Autocomplete, Fuzzy Search, & Faceted Filter)](/blog/elk-dasar-07-studi-kasus-search-engine-ecommerce-go-elasticsearch-v8)
