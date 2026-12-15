---
title: "Studi Kasus End-to-End: Order API Go Clean Architecture, Context Propagation (otelhttp), Dockerfile, & Troubleshooting Live"
---

# Studi Kasus End-to-End: Order API Go Clean Architecture, Context Propagation (`otelhttp`), Dockerfile, & Troubleshooting Live

Saatnya menyatukan seluruh kepingan dari Bagian 1 sampai 6 menjadi **satu aplikasi Order API utuh** yang berjalan di Docker Compose! Kita akan menambahkan:
- **Usecase Order** dengan custom Span, structured `slog.*Context`, custom Business Metrics, serta **Outbound HTTP call memakai `otelhttp.NewTransport`** (membuktikan **W3C Context Propagation** lintas endpoint/service!).
- **Simulasi bug nyata** (`product_code = "SLOW"` untuk simulasi slow payment 1,2 detik, dan `"FAIL"` untuk simulasi error payment 502) agar kita bisa mempraktekkan alur investigasi penuh: **Grafana Metrics -> Jaeger Waterfall -> Loki Logs**!

## 1. Step 1: Lengkapi Layer Usecase (`internal/usecase/order_usecase.go`)

```go
package usecase

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"

	"github.com/google/uuid"
	"github.com/username/go-otel-clean-api/internal/config"
	"github.com/username/go-otel-clean-api/internal/domain"
	"github.com/username/go-otel-clean-api/internal/observability"
	"go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/trace"
)

type orderUsecase struct {
	repo          domain.OrderRepository
	metrics       *observability.AppMetrics
	tracer        trace.Tracer
	httpClient    *http.Client
	paymentAPIURL string
}

func NewOrderUsecase(repo domain.OrderRepository, m *observability.AppMetrics, paymentCfg config.PaymentConfig) domain.OrderUsecase {
	return &orderUsecase{
		repo:    repo,
		metrics: m,
		tracer:  otel.Tracer("order-usecase"),
		// otelhttp.NewTransport otomatis menyuntikkan header W3C `traceparent`
		// ke setiap outbound HTTP request dan membuat client span!
		httpClient: &http.Client{
			Timeout:   paymentCfg.Timeout,
			Transport: otelhttp.NewTransport(http.DefaultTransport),
		},
		paymentAPIURL: paymentCfg.APIURL,
	}
}

func (u *orderUsecase) CreateOrder(ctx context.Context, in domain.CreateOrderInput) (*domain.Order, error) {
	ctx, span := u.tracer.Start(ctx, "OrderUsecase.CreateOrder",
		trace.WithAttributes(
			attribute.String("order.customer_id", in.CustomerID),
			attribute.String("order.product_code", in.ProductCode),
			attribute.Int("order.quantity", in.Quantity),
		),
	)
	defer span.End()

	total := int64(in.Quantity) * in.UnitPrice
	order := &domain.Order{
		ID:          uuid.NewString(),
		CustomerID:  in.CustomerID,
		ProductCode: in.ProductCode,
		Quantity:    in.Quantity,
		TotalAmount: total,
		Status:      "PENDING",
	}

	if err := u.repo.Create(ctx, order); err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, "db create failed")
		u.metrics.RecordOrder(ctx, "DB_ERROR", total)
		slog.ErrorContext(ctx, "failed to create order in db", slog.String("error", err.Error()))
		return nil, err
	}

	span.AddEvent("order_persisted", trace.WithAttributes(attribute.String("order.id", order.ID)))

	// Panggil payment service eksternal dengan Context Propagation (otelhttp!)
	if err := u.chargePayment(ctx, order); err != nil {
		_ = u.repo.UpdateStatus(ctx, order.ID, "FAILED")
		order.Status = "FAILED"
		span.RecordError(err)
		span.SetStatus(codes.Error, "payment charge failed")
		u.metrics.RecordOrder(ctx, "FAILED", total)
		slog.ErrorContext(ctx, "payment failed for order",
			slog.String("order_id", order.ID),
			slog.String("product_code", order.ProductCode),
			slog.String("error", err.Error()),
		)
		return nil, err
	}

	if err := u.repo.UpdateStatus(ctx, order.ID, "PAID"); err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, "update status failed")
		return nil, err
	}
	order.Status = "PAID"
	u.metrics.RecordOrder(ctx, "PAID", total)

	slog.InfoContext(ctx, "order completed successfully",
		slog.String("order_id", order.ID),
		slog.Int64("total_amount", total),
	)
	return order, nil
}

func (u *orderUsecase) chargePayment(ctx context.Context, order *domain.Order) error {
	payload, _ := json.Marshal(map[string]any{
		"order_id":     order.ID,
		"product_code": order.ProductCode,
		"amount":       order.TotalAmount,
	})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, u.paymentAPIURL, bytes.NewReader(payload))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := u.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("call payment gateway: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		return fmt.Errorf("payment gateway rejected with status %d", resp.StatusCode)
	}
	return nil
}

func (u *orderUsecase) GetOrder(ctx context.Context, id string) (*domain.Order, error) {
	ctx, span := u.tracer.Start(ctx, "OrderUsecase.GetOrder",
		trace.WithAttributes(attribute.String("order.id", id)),
	)
	defer span.End()
	return u.repo.FindByID(ctx, id)
}

func (u *orderUsecase) ListOrders(ctx context.Context) ([]domain.Order, error) {
	ctx, span := u.tracer.Start(ctx, "OrderUsecase.ListOrders")
	defer span.End()
	return u.repo.List(ctx, 50)
}
```

## 2. Step 2: Pisahkan HTTP Handler (`order_handler.go`) & Router (`router.go`)

Agar sesuai 100% dengan struktur folder Clean Architecture yang sudah kita buat di Bagian 3, pisahkan handler HTTP ke `internal/delivery/http/order_handler.go`:

```go
package httpdelivery

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/username/go-otel-clean-api/internal/domain"
	"go.opentelemetry.io/otel/trace"
)

type OrderHandler struct {
	uc domain.OrderUsecase
}

func NewOrderHandler(uc domain.OrderUsecase) *OrderHandler {
	return &OrderHandler{uc: uc}
}

func (h *OrderHandler) Create(c *gin.Context) {
	ctx := c.Request.Context()
	var req domain.CreateOrderInput
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	order, err := h.uc.CreateOrder(ctx, req)
	if err != nil {
		// Kembalikan trace_id di header response agar FE/QA bisa langsung lapor bug!
		sc := trace.SpanContextFromContext(ctx)
		c.Header("X-Trace-ID", sc.TraceID().String())
		c.JSON(http.StatusBadGateway, gin.H{"error": err.Error(), "trace_id": sc.TraceID().String()})
		return
	}
	c.JSON(http.StatusCreated, order)
}

func (h *OrderHandler) List(c *gin.Context) {
	orders, err := h.uc.ListOrders(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, orders)
}

func (h *OrderHandler) GetByID(c *gin.Context) {
	order, err := h.uc.GetOrder(c.Request.Context(), c.Param("id"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "order not found"})
		return
	}
	c.JSON(http.StatusOK, order)
}

// MockPayment menerima traceparent dari otelhttp sehingga span lintas HTTP tetap tersambung!
func (h *OrderHandler) MockPayment(c *gin.Context) {
	ctx := c.Request.Context()
	var body struct {
		OrderID     string `json:"order_id"`
		ProductCode string `json:"product_code"`
	}
	_ = c.ShouldBindJSON(&body)

	switch body.ProductCode {
	case "SLOW":
		slog.WarnContext(ctx, "payment gateway experiencing high latency", slog.String("order_id", body.OrderID))
		time.Sleep(1200 * time.Millisecond)
	case "FAIL":
		slog.ErrorContext(ctx, "payment gateway declined transaction", slog.String("order_id", body.OrderID))
		c.JSON(http.StatusPaymentRequired, gin.H{"error": "insufficient funds"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"paid": true})
}
```

Lalu daftarkan rute & middleware OTel di `internal/delivery/http/router.go`:

```go
package httpdelivery

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/username/go-otel-clean-api/internal/domain"
	"github.com/username/go-otel-clean-api/internal/observability"
	"go.opentelemetry.io/contrib/instrumentation/github.com/gin-gonic/gin/otelgin"
)

func NewRouter(serviceName string, uc domain.OrderUsecase, metrics *observability.AppMetrics) *gin.Engine {
	r := gin.New()
	r.Use(gin.Recovery())
	r.Use(otelgin.Middleware(serviceName))
	r.Use(metricsMiddleware(metrics))

	handler := NewOrderHandler(uc)

	r.GET("/healthz", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})

	api := r.Group("/api/v1")
	{
		api.POST("/orders", handler.Create)
		api.GET("/orders", handler.List)
		api.GET("/orders/:id", handler.GetByID)
	}

	r.POST("/internal/mock-payment", handler.MockPayment)
	return r
}

func metricsMiddleware(m *observability.AppMetrics) gin.HandlerFunc {
	return func(c *gin.Context) {
		ctx := c.Request.Context()
		start := time.Now()
		m.HTTPInFlight.Add(ctx, 1)
		defer m.HTTPInFlight.Add(ctx, -1)
		c.Next()
		route := c.FullPath()
		if route == "" {
			route = "unknown"
		}
		m.RecordHTTP(ctx, c.Request.Method, route, c.Writer.Status(), time.Since(start))
	}
}
```

## 3. Step 3: Entrypoint `cmd/api/main.go` & Uji Jalan Lokal Pertama Kali

```go
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/username/go-otel-clean-api/internal/config"
	httpdelivery "github.com/username/go-otel-clean-api/internal/delivery/http"
	"github.com/username/go-otel-clean-api/internal/observability"
	"github.com/username/go-otel-clean-api/internal/repository"
	"github.com/username/go-otel-clean-api/internal/usecase"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		panic(err)
	}
	ctx := context.Background()

	// 1. Bootstrap OpenTelemetry (Traces + Metrics + Logs) memakai cfg.Otel
	tel, err := observability.InitTelemetry(ctx, cfg.Otel, cfg.App.Env)
	if err != nil {
		panic(err)
	}
	observability.InitLogger(cfg.Otel.ServiceName, tel.LoggerProvider)

	metrics, err := observability.NewAppMetrics(cfg.Otel.ServiceName)
	if err != nil {
		panic(err)
	}

	// 2. Database PostgreSQL + GORM OTel Plugin memakai cfg.Database.DSN()
	db, err := repository.NewPostgresDB(cfg.Database.DSN())
	if err != nil {
		panic(err)
	}

	// 3. Clean Architecture Wiring
	orderRepo := repository.NewOrderPostgresRepo(db)
	orderUC := usecase.NewOrderUsecase(orderRepo, metrics, cfg.Payment)
	router := httpdelivery.NewRouter(cfg.Otel.ServiceName, orderUC, metrics)

	srv := &http.Server{
		Addr:              ":" + cfg.App.Port,
		Handler:           router,
		ReadHeaderTimeout: cfg.App.ReadHeaderTimeout,
	}

	go func() {
		slog.Info("starting order-api server",
			slog.String("port", cfg.App.Port),
			slog.String("env", cfg.App.Env),
		)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			slog.Error("server crashed", slog.String("error", err.Error()))
		}
	}()

	// 4. Graceful Shutdown: tutup HTTP server dulu -> baru flush OTel Telemetry!
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	_ = srv.Shutdown(shutdownCtx)
	if err := tel.Shutdown(shutdownCtx); err != nil {
		slog.Error("failed to flush telemetry", slog.String("error", err.Error()))
	}
	slog.Info("order-api stopped cleanly")
}
```

Sebelum mem-build Docker image, pastikan aplikasi sudah berjalan normal di laptopmu (pastikan stack Bagian 2 sudah aktif dengan `docker compose up -d`):

```bash
go mod tidy
go run ./cmd/api
```

Di terminal lain, cek endpoint health:

```bash
curl http://localhost:8080/healthz
# Output: {"status":"ok"}
```

Tekan `Ctrl+C` untuk menghentikan server lokal (perhatikan log `order-api stopped cleanly` tanda graceful shutdown berjalan mulus!).

## 4. Step 4: Multi-Stage `Dockerfile` & Service `order-api` di `docker-compose.yml`

Buat `Dockerfile` ultra-ringan:

```dockerfile
FROM golang:1.23-alpine AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o /bin/order-api ./cmd/api

FROM alpine:3.20
RUN apk --no-cache add ca-certificates tzdata
COPY --from=builder /bin/order-api /bin/order-api
EXPOSE 8080
ENTRYPOINT ["/bin/order-api"]
```

Tambahkan service `order-api` ke `docker-compose.yml` dari Bagian 2:

```yaml
  order-api:
    build: .
    container_name: otel-order-api
    environment:
      APP_PORT: "8080"
      APP_ENV: "docker"
      DATABASE_HOST: "postgres"
      DATABASE_PORT: "5432"
      DATABASE_USER: "app"
      DATABASE_PASSWORD: "secret"
      DATABASE_NAME: "orders_db"
      OTEL_SERVICE_NAME: "order-api"
      OTEL_ENDPOINT: "otel-collector:4317"
      OTEL_INSECURE: "true"
      PAYMENT_API_URL: "http://localhost:8080/internal/mock-payment"
    ports:
      - "8080:8080"
    depends_on:
      postgres:
        condition: service_healthy
      otel-collector:
        condition: service_started
```

## 5. Step 5: Praktek Live Troubleshooting (Metrics -> Traces -> Logs!)

Jalankan seluruh stack lalu tembak 3 skenario order (Normal, Lambat, & Gagal):

```bash
docker compose up -d --build

# 1. Request Normal (cepat ~15ms, status PAID)
curl -X POST http://localhost:8080/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{"customer_id":"cust-01","product_code":"BOOK-GO","quantity":2,"unit_price":120000}'

# 2. Request Lambat (simulasi bottleneck 1.2 detik di payment gateway!)
curl -X POST http://localhost:8080/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{"customer_id":"cust-02","product_code":"SLOW","quantity":1,"unit_price":350000}'

# 3. Request Gagal (payment ditolak 402 -> mengembalikan 502 + X-Trace-ID!)
curl -i -X POST http://localhost:8080/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{"customer_id":"cust-03","product_code":"FAIL","quantity":1,"unit_price":500000}'
```

Sekarang buktikan 3 pilar bekerja serentak di **`http://localhost:3000` (Grafana)**:
1. **Metrics (Prometheus):** Grafik p95 langsung melonjak ke `>1.2s` dan error counter `FAILED` naik.
2. **Traces (Jaeger):** Buka trace `POST /api/v1/orders` -> terlihat jelas bahwa `INSERT` PostgreSQL hanya butuh `2ms`, sedangkan `1200ms` habis di child span `POST /internal/mock-payment`!
3. **Logs (Loki):** Klik tombol **Logs for this span** (atau tempel `trace_id` dari header `X-Trace-ID`) -> langsung terlihat pesan `payment gateway declined transaction` dan `payment failed for order` tanpa pusing mencari di tumpukan log!

## 6. Referensi Dokumentasi Resmi

- [OpenTelemetry Go `otelhttp` Client & Server Instrumentation](https://pkg.go.dev/go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp)
- [W3C Trace Context Specification (`traceparent`)](https://www.w3.org/TR/trace-context/)

---

## Tantangan Mini

### Tantangan 1: Mengapa Mengembalikan `X-Trace-ID` di Header Error Response Sangat Membantu Tim QA & Frontend?
Di `router.go` kita menambahkan `c.Header("X-Trace-ID", sc.TraceID().String())` ketika request gagal. Apa manfaat praktisnya di dunia kerja?

<details>
<summary>Lihat solusi</summary>

Saat user atau tim QA melapor *"halaman checkout error barusan"*, mereka tidak lagi hanya mengirim screenshot pesan umum *"Terjadi kesalahan"*. Frontend cukup menampilkan kode referensi `Trace ID` di toast error/network tab -> backend engineer menempel ID itu ke Grafana/Jaeger dan dalam **5 detik** langsung menemukan persis query SQL, payment call, dan log error penyebabnya!

</details>

### Tantangan 2: Urutan Shutdown yang Benar di `cmd/api/main.go`
Kenapa di `main.go` kita memanggil `srv.Shutdown(shutdownCtx)` **sebelum** `tel.Shutdown(shutdownCtx)` (bukan dibalik)?

<details>
<summary>Lihat solusi</summary>

Jika `tel.Shutdown()` dipanggil lebih dulu saat server HTTP masih memproses request *in-flight*, span/log/metrik dari request terakhir tersebut tidak akan terkirim karena exporter OTel sudah ditutup! Dengan menghentikan `srv.Shutdown()` dulu hingga semua request selesai diproses, lalu memanggil `tel.Shutdown()`, 100% telemetri request terakhir ter-flush dengan aman.

</details>

---

**Bagian sebelumnya:** [Bagian 6 - Metrics (RED Method, Counter, Histogram, & Exemplars)](/blog/otel-go-06-metrics-red-method-custom-counter-histogram-grafana) | **Bagian berikutnya:** [Bagian 8 - Production Best Practices: Tail-Based Sampling, Cardinality, PII Redaction, & Checklist Produksi](/blog/otel-go-08-sampling-cardinality-security-production-checklist)
