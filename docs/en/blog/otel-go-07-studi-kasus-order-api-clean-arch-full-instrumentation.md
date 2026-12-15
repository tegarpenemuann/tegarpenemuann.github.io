---
title: "End-to-End Case Study: Go Clean Architecture Order API, Context Propagation (otelhttp), Dockerfile, & Live Troubleshooting"
---

# End-to-End Case Study: Go Clean Architecture Order API, Context Propagation (`otelhttp`), Dockerfile, & Live Troubleshooting

Time to wire every layer from Parts 1 through 6 into **one complete, runnable Order API** running inside Docker Compose! We will add:
- **Order Usecase** with custom Spans, structured `slog.*Context`, custom Business Metrics, and an **outbound HTTP call using `otelhttp.NewTransport`** (proving end-to-end **W3C Context Propagation**!).
- **Built-in failure & bottleneck simulations** (`product_code = "SLOW"` for a 1.2s slow payment gateway, and `"FAIL"` for a 502 payment rejection) so you can practice the full incident-response workflow: **Grafana Metrics -> Jaeger Waterfall -> Loki Logs**!

## 1. Step 1: Complete the Usecase Layer (`internal/usecase/order_usecase.go`)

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
		// otelhttp.NewTransport automatically injects the W3C `traceparent` header
		// on outbound HTTP calls and emits a client span!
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

	// Call external payment endpoint with Context Propagation (otelhttp!)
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

## 2. Step 2: Separate HTTP Handler (`order_handler.go`) & Router (`router.go`)

To stay 100% faithful to our Clean Architecture folder layout from Part 3, place HTTP handlers inside `internal/delivery/http/order_handler.go`:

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
		// Return trace_id in error responses so FE/QA can report exact traces!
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

// MockPayment receives traceparent from otelhttp so cross-HTTP spans stay connected!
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

Then wire routes and OTel middleware in `internal/delivery/http/router.go`:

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

## 3. Step 3: Entrypoint `cmd/api/main.go` & First Local Run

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

	// 1. Bootstrap OpenTelemetry (Traces + Metrics + Logs) using cfg.Otel
	tel, err := observability.InitTelemetry(ctx, cfg.Otel, cfg.App.Env)
	if err != nil {
		panic(err)
	}
	observability.InitLogger(cfg.Otel.ServiceName, tel.LoggerProvider)

	metrics, err := observability.NewAppMetrics(cfg.Otel.ServiceName)
	if err != nil {
		panic(err)
	}

	// 2. PostgreSQL + GORM OTel Plugin using cfg.Database.DSN()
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

	// 4. Graceful Shutdown: drain HTTP server first -> then flush OTel Telemetry!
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

Before building the Docker image, verify the app runs cleanly on your machine (with the Part 2 stack already running via `docker compose up -d`):

```bash
go mod tidy
go run ./cmd/api
```

In a second terminal, probe the health endpoint:

```bash
curl http://localhost:8080/healthz
# Output: {"status":"ok"}
```

Press `Ctrl+C` to stop the local server (confirm `order-api stopped cleanly` prints as graceful shutdown flushes telemetry!).

## 4. Step 4: Multi-Stage `Dockerfile` & `order-api` in `docker-compose.yml`

Create a lean multi-stage `Dockerfile`:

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

Add `order-api` to your `docker-compose.yml` from Part 2:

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

## 5. Step 5: Live Troubleshooting Walkthrough (Metrics -> Traces -> Logs!)

Start the entire stack and fire 3 test scenarios (Normal, Slow, & Failed):

```bash
docker compose up -d --build

# 1. Normal Request (fast ~15ms, status PAID)
curl -X POST http://localhost:8080/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{"customer_id":"cust-01","product_code":"BOOK-GO","quantity":2,"unit_price":120000}'

# 2. Slow Request (simulates 1.2s bottleneck in payment gateway!)
curl -X POST http://localhost:8080/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{"customer_id":"cust-02","product_code":"SLOW","quantity":1,"unit_price":350000}'

# 3. Failed Request (payment declined 402 -> returns 502 + X-Trace-ID!)
curl -i -X POST http://localhost:8080/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{"customer_id":"cust-03","product_code":"FAIL","quantity":1,"unit_price":500000}'
```

Now watch all 3 pillars work in unison inside **`http://localhost:3000` (Grafana)**:
1. **Metrics (Prometheus):** p95 latency jumps above `1.2s` and the `FAILED` order counter increments.
2. **Traces (Jaeger):** Open the slow `POST /api/v1/orders` trace -> PostgreSQL `INSERT` took only `2ms`, while `1200ms` went straight into the `POST /internal/mock-payment` child span!
3. **Logs (Loki):** Click **Logs for this span** (or paste `X-Trace-ID` into Loki Explore) -> instantly read `payment gateway declined transaction` and `payment failed for order` without grepping!

## 6. Official References

- [OpenTelemetry Go `otelhttp` Client & Server Instrumentation](https://pkg.go.dev/go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp)
- [W3C Trace Context Specification (`traceparent`)](https://www.w3.org/TR/trace-context/)

---

## Mini Challenges

### Challenge 1: Why Return `X-Trace-ID` on Error Responses for Frontend & QA Teams?
In `router.go` we attach `c.Header("X-Trace-ID", sc.TraceID().String())` whenever an order fails. How does this speed up real-world bug triage?

<details>
<summary>Show solution</summary>

When QA or a user reports *"checkout threw an error"*, instead of guessing from a generic screenshot, the frontend displays the `Trace ID` reference code in the error toast/network tab -> backend engineers paste that ID into Grafana/Jaeger and pinpoint the exact SQL query, payment status, and Loki error logs in **5 seconds**!

</details>

### Challenge 2: Correct Shutdown Order in `cmd/api/main.go`
Why does `main.go` call `srv.Shutdown(shutdownCtx)` **before** `tel.Shutdown(shutdownCtx)` instead of the reverse?

<details>
<summary>Show solution</summary>

If `tel.Shutdown()` ran first while the HTTP server was still draining in-flight requests, spans, logs, and metrics emitted by those final requests would be dropped because the OTel exporters were already closed! Draining `srv.Shutdown()` first and flushing `tel.Shutdown()` second ensures 100% of final telemetry reaches the Collector safely.

</details>

---

**Previous part:** [Part 6 - Metrics (RED Method, Counter, Histogram, & Exemplars)](/en/blog/otel-go-06-metrics-red-method-custom-counter-histogram-grafana) | **Next part:** [Part 8 - Production Best Practices: Tail-Based Sampling, Cardinality, PII Redaction, & Production Checklist](/en/blog/otel-go-08-sampling-cardinality-security-production-checklist)
