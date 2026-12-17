---
title: "Case Study 1: Centralized Logging from Go Clean Architecture (Gin + log/slog JSON + Request ID -> Filebeat -> Kibana)"
---

# Case Study 1: Centralized Logging from Go Clean Architecture (Gin + `log/slog` JSON + Request ID -> Filebeat -> Kibana)

In Parts 2 through 5 we tested dummy logs with `echo`. Now let us wire a real **Go Clean Architecture API (Gin + `log/slog` + Viper)** straight into our ELK stack!

Every incoming HTTP request automatically gets a unique **`request_id`**, emits structured **JSON logs** to stdout + `logs/go-order.log` (tailed live by Filebeat -> Logstash -> Elasticsearch), and includes slow & `502` error simulations so your **Kibana Lens** charts come alive immediately!

## 1. Step 1: Project Folders & Go Dependencies

Inside your `elk-go-lab/` folder from Part 2, scaffold the Go API packages:

```bash
# macOS / Linux / Git Bash
mkdir -p cmd/api internal/{config,logger,middleware,handler}
go mod init github.com/username/elk-go-lab
go get github.com/gin-gonic/gin github.com/google/uuid github.com/spf13/viper
```

## 2. Step 2: Multi-Output JSON Logger (`internal/logger/logger.go`)

Using **`io.MultiWriter(os.Stdout, logFile)`** writes every `slog` record to your terminal while appending it to `logs/go-order.log` for **Filebeat** to harvest within milliseconds!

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

	// Attach "service" automatically to EVERY log line!
	l := slog.New(handler).With(slog.String("service", serviceName))
	slog.SetDefault(l)
	return l, f.Close, nil
}
```

## 3. Step 3: Gin Structured Access Log Middleware (`internal/middleware/request_logger.go`)

This middleware injects **`X-Request-ID`** into response headers & `context.Context`, and emits 1 structured summary line (`method`, `path`, `status`, `latency_ms`, `client_ip`, `request_id`) when each request completes!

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

		// Store request_id inside standard context.Context for Usecases & Repositories!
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

## 4. Step 4: API Entrypoint with Live Scenarios (`cmd/api/main.go`)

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

## 5. Step 5: Run & Inspect Live in Kibana!

```bash
go mod tidy
go run ./cmd/api
```

In a second terminal, fire 3 test requests:

```bash
# 1. Normal (201 Created)
curl -X POST http://localhost:8080/api/v1/orders -H "Content-Type: application/json" -d '{"sku":"KOP-001"}'

# 2. Slow (950ms -> spikes Kibana p95 Latency!)
curl -X POST http://localhost:8080/api/v1/orders -H "Content-Type: application/json" -d '{"sku":"SLOW"}'

# 3. 502 Failure (returns request_id -> paste straight into Kibana Discover KQL!)
curl -i -X POST http://localhost:8080/api/v1/orders -H "Content-Type: application/json" -d '{"sku":"FAIL"}'
```

Open **Kibana Discover (`http://localhost:5601`)** and filter by `request_id: "req-..."` from request #3 -> you immediately see the exact timeline from `payment gateway connection refused` through `http request failed` (`status: 502`)!

## 6. Official References

- [Go Standard Library `log/slog` JSONHandler](https://pkg.go.dev/log/slog)
- [Elastic Common Schema (ECS) Logging Reference](https://www.elastic.co/guide/en/ecs/current/ecs-reference.html)

---

## Mini Challenges

### Challenge 1: Preventing Log Files from Filling Production Disks
If a Go service appends continuously to `logs/go-order.log` for 6 months, the file will grow to tens of gigabytes and fill the disk! How do production teams prevent this?

<details>
<summary>Show solution</summary>

Two industry-standard approaches:
1. **In Docker / Kubernetes (Recommended):** Write JSON logs **only to `os.Stdout`**, let Docker/containerd handle log rotation (`max-size: 50m`, `max-file: 3`), and deploy a **Filebeat DaemonSet** harvesting `/var/log/containers/*.log`!
2. **On VMs / Bare Metal:** Wrap the file writer with **`gopkg.in/natefinch/lumberjack.v2`** (auto-rotates at `100 MB`, keeps max 5 compressed backups).

</details>

### Challenge 2: Why Log `c.FullPath()` Instead of `c.Request.URL.Path` in `path`?
How does `c.FullPath()` improve your **Top 10 Slowest Endpoints** table in Kibana Lens?

<details>
<summary>Show solution</summary>

`c.FullPath()` groups thousands of requests to `/api/v1/orders/1`, `/api/v1/orders/2`, ..., `/api/v1/orders/99999` under one clean route key **`/api/v1/orders/:id`**, producing accurate average & p95 latency metrics per endpoint without exploding aggregation cardinality!

</details>

---

**Previous part:** [Part 5 - Kibana Mastery: Data Views, KQL, & Lens Dashboards](/en/blog/elk-dasar-05-kibana-mastery-data-views-kql-lens-dashboard) | **Next part:** [Part 7 - Case Study 2: E-Commerce Search Engine in Go (`go-elasticsearch/v8`: Autocomplete, Fuzzy Search, & Faceted Aggregations)](/en/blog/elk-dasar-07-studi-kasus-search-engine-ecommerce-go-elasticsearch-v8)
