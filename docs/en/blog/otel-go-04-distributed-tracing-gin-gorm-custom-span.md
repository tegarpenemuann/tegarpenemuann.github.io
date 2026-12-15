---
title: "Distributed Tracing in Gin & GORM: Auto-Instrumentation, Custom Usecase Spans, & Jaeger Waterfall UI"
---

# Distributed Tracing in Gin & GORM: Auto-Instrumentation, Custom Usecase Spans, & Jaeger Waterfall UI

Time for Pillar #1: **Distributed Tracing**! Our goal in this part is to produce a crisp, unified **waterfall tree** in **Jaeger UI** and **Grafana** for every single HTTP request:

```mermaid
flowchart TD
    S1["1. Gin HTTP Span: POST /api/v1/orders (otelgin)"] --> S2["2. Usecase Span: OrderUsecase.CreateOrder (Custom Span)"]
    S2 --> S3["3. GORM SQL Span: INSERT INTO orders (otelgorm)"]
    S2 --> S4["4. Outbound HTTP Span: POST /internal/mock-payment (otelhttp)"]
    S2 --> S5["5. GORM SQL Span: UPDATE orders SET status='PAID' (otelgorm)"]
```

## 1. Domain Layer (`internal/domain/order.go`)

Keep interfaces pure with zero `gin` or `gorm` coupling (only `context.Context` as the first parameter on every method!):

```go
package domain

import (
	"context"
	"time"
)

type Order struct {
	ID          string    `gorm:"primaryKey;type:varchar(36)" json:"id"`
	CustomerID  string    `gorm:"type:varchar(64);index;not null" json:"customer_id"`
	ProductCode string    `gorm:"type:varchar(64);not null" json:"product_code"`
	Quantity    int       `gorm:"not null" json:"quantity"`
	TotalAmount int64     `gorm:"not null" json:"total_amount"`
	Status      string    `gorm:"type:varchar(32);not null" json:"status"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type CreateOrderInput struct {
	CustomerID  string `json:"customer_id" binding:"required"`
	ProductCode string `json:"product_code" binding:"required"`
	Quantity    int    `json:"quantity" binding:"required,min=1"`
	UnitPrice   int64  `json:"unit_price" binding:"required,min=1000"`
}

type OrderRepository interface {
	Create(ctx context.Context, order *Order) error
	UpdateStatus(ctx context.Context, id, status string) error
	FindByID(ctx context.Context, id string) (*Order, error)
	List(ctx context.Context, limit int) ([]Order, error)
}

type OrderUsecase interface {
	CreateOrder(ctx context.Context, in CreateOrderInput) (*Order, error)
	GetOrder(ctx context.Context, id string) (*Order, error)
	ListOrders(ctx context.Context) ([]Order, error)
}
```

## 2. GORM Auto-Instrumentation (`internal/repository/order_postgres.go`)

To make every SQL query (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) show up automatically as a child span in Jaeger with its SQL statement and latency:
1. Register **`gorm.io/plugin/opentelemetry/tracing`** once when opening PostgreSQL: `db.Use(tracing.NewPlugin())`.
2. **Golden Rule:** Always start every GORM call in your repository with **`r.db.WithContext(ctx)`**!

```go
package repository

import (
	"context"
	"fmt"

	"github.com/username/go-otel-clean-api/internal/domain"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/plugin/opentelemetry/tracing"
)

func NewPostgresDB(dsn string) (*gorm.DB, error) {
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		return nil, fmt.Errorf("connect postgres: %w", err)
	}

	// Register GORM OpenTelemetry plugin (traces all SQL queries & DB pool metrics!)
	if err := db.Use(tracing.NewPlugin(
		tracing.WithDBName("orders_db"),
	)); err != nil {
		return nil, fmt.Errorf("register gorm otel plugin: %w", err)
	}

	if err := db.AutoMigrate(&domain.Order{}); err != nil {
		return nil, fmt.Errorf("auto migrate: %w", err)
	}
	return db, nil
}

type orderPostgresRepo struct {
	db *gorm.DB
}

func NewOrderPostgresRepo(db *gorm.DB) domain.OrderRepository {
	return &orderPostgresRepo{db: db}
}

func (r *orderPostgresRepo) Create(ctx context.Context, order *domain.Order) error {
	// MUST call WithContext(ctx) so the SQL span nests under the parent span!
	return r.db.WithContext(ctx).Create(order).Error
}

func (r *orderPostgresRepo) UpdateStatus(ctx context.Context, id, status string) error {
	return r.db.WithContext(ctx).
		Model(&domain.Order{}).
		Where("id = ?", id).
		Update("status", status).Error
}

func (r *orderPostgresRepo) FindByID(ctx context.Context, id string) (*domain.Order, error) {
	var order domain.Order
	if err := r.db.WithContext(ctx).First(&order, "id = ?", id).Error; err != nil {
		return nil, err
	}
	return &order, nil
}

func (r *orderPostgresRepo) List(ctx context.Context, limit int) ([]domain.Order, error) {
	var orders []domain.Order
	err := r.db.WithContext(ctx).Order("created_at desc").Limit(limit).Find(&orders).Error
	return orders, err
}
```

## 3. Custom Spans in the Usecase Layer (`SetAttributes`, `AddEvent`, & `RecordError`)

Gin and GORM auto-instrumentation capture HTTP and SQL edges, while **Custom Spans** illuminate your core business workflow (validation, pricing, payment calls)!

Best practices for custom Go spans:
- Obtain a named tracer once: `tracer := otel.Tracer("order-usecase")`.
- Start with `ctx, span := tracer.Start(ctx, "OrderUsecase.CreateOrder")` and immediately add **`defer span.End()`**.
- Attach rich business context (`order.id`, `order.product_code`, `order.total_amount`) via `span.SetAttributes(...)`.
- Mark milestones via `span.AddEvent("payment_authorized")`.
- On errors, **always call BOTH**: `span.RecordError(err)` **and** `span.SetStatus(codes.Error, err.Error())` so Jaeger highlights the failed span in red!

```go
ctx, span := u.tracer.Start(ctx, "OrderUsecase.CreateOrder",
	trace.WithAttributes(
		attribute.String("order.customer_id", in.CustomerID),
		attribute.String("order.product_code", in.ProductCode),
		attribute.Int("order.quantity", in.Quantity),
	),
)
defer span.End()

if err := u.repo.Create(ctx, order); err != nil {
	span.RecordError(err)
	span.SetStatus(codes.Error, "failed to persist order")
	return nil, err
}

span.AddEvent("order_persisted", trace.WithAttributes(
	attribute.String("order.id", order.ID),
))
```

## 4. Gin HTTP Auto-Instrumentation (`otelgin.Middleware`) & Context Extraction

In Gin, **NEVER pass `*gin.Context` into your Usecase or Repository!** Extract `ctx := c.Request.Context()` inside the handler so Clean Architecture stays pure and the root span created by `otelgin.Middleware` flows downstream:

```go
r := gin.New()
r.Use(gin.Recovery())
// Automatically creates the root HTTP span, records route template (/api/v1/orders/:id),
// status code, & extracts incoming W3C traceparent headers!
r.Use(otelgin.Middleware(serviceName))
```

Inside your Gin handler:

```go
func (h *OrderHandler) Create(c *gin.Context) {
	ctx := c.Request.Context() // Carries the root span from otelgin!

	var req domain.CreateOrderInput
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	order, err := h.uc.CreateOrder(ctx, req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, order)
}
```

## 5. Inspecting the Trace Waterfall in Jaeger UI (`:16686`)

Once requests arrive (wired end-to-end in Part 7), open `http://localhost:16686`:
1. Select Service **`order-api`** and click **Find Traces**.
2. Click any `POST /api/v1/orders` trace.
3. You get microsecond-accurate waterfall visibility:
   - Row 1: `POST /api/v1/orders` (Gin `otelgin`)
   - Row 2: `OrderUsecase.CreateOrder` (Custom Span + Events & Attributes)
   - Row 3: `gorm:create` (`INSERT INTO "orders" ...`)
   - Row 4: `HTTP POST` (Outbound payment call via `otelhttp`)
   - Row 5: `gorm:update` (`UPDATE "orders" SET "status"=...`)
4. Whenever an error occurs, a red alert icon pinpoints the failing span with full exception details in the **Logs / Events** tab!

## 6. Official References

- [OpenTelemetry Go - Creating Spans, Attributes, Events, & Errors](https://opentelemetry.io/docs/languages/go/instrumentation/#traces)
- [otelgin Middleware Package Docs](https://pkg.go.dev/go.opentelemetry.io/contrib/instrumentation/github.com/gin-gonic/gin/otelgin)
- [GORM OpenTelemetry Plugin (`gorm.io/plugin/opentelemetry`)](https://gorm.io/docs/opentelemetry.html)

---

## Mini Challenges

### Challenge 1: Why Does `span.RecordError(err)` Alone Not Mark a Span Red in Jaeger?
A developer calls `span.RecordError(err)` when a database write fails, yet searching `error=true` in Jaeger does not surface that trace. What is missing?

<details>
<summary>Show solution</summary>

Per the OpenTelemetry specification, `span.RecordError(err)` only appends an `exception` **Span Event** (because an operation might catch and retry an error and still succeed!). To officially mark the span as failed in Jaeger/Grafana, you must also call **`span.SetStatus(codes.Error, err.Error())`**!

</details>

### Challenge 2: Hiding Sensitive SQL Values in `otelgorm`
By default `gorm.io/plugin/opentelemetry/tracing` records SQL statements into `db.statement`. If your `users` table stores sensitive values, which option on `tracing.NewPlugin(...)` prevents query variables from leaking?

<details>
<summary>Show solution</summary>

Pass **`tracing.WithoutQueryVariables()`** when registering the plugin (`db.Use(tracing.NewPlugin(tracing.WithoutQueryVariables()))`) so GORM exports only parameterized SQL shapes (`SELECT * FROM users WHERE email = $1`) without exposing raw sensitive values in Jaeger!

</details>

---

**Previous part:** [Part 3 - Go Clean Architecture Setup & Bootstrapping the OTel SDK](/en/blog/otel-go-03-setup-go-clean-architecture-gin-gorm-otel-sdk) | **Next part:** [Part 5 - Structured Logging (`log/slog`) + Trace Correlation to Grafana Loki](/en/blog/otel-go-05-structured-logging-slog-trace-correlation-loki)
