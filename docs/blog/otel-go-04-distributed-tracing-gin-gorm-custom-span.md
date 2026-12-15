---
title: "Distributed Tracing di Gin & GORM: Auto-Instrumentation, Custom Span Usecase, & Waterfall Jaeger UI"
---

# Distributed Tracing di Gin & GORM: Auto-Instrumentation, Custom Span Usecase, & Waterfall Jaeger UI

Sekarang kita masuk ke pilar pertama: **Distributed Tracing**! Target kita di bagian ini adalah melihat satu pohon (*waterfall*) lengkap di **Jaeger UI** dan **Grafana** untuk setiap HTTP request:

```mermaid
flowchart TD
    S1["1. Gin HTTP Span: POST /api/v1/orders (otelgin)"] --> S2["2. Usecase Span: OrderUsecase.CreateOrder (Custom Span)"]
    S2 --> S3["3. GORM SQL Span: INSERT INTO orders (otelgorm)"]
    S2 --> S4["4. Outbound HTTP Span: POST /internal/mock-payment (otelhttp)"]
    S2 --> S5["5. GORM SQL Span: UPDATE orders SET status='PAID' (otelgorm)"]
```

## 1. Layer Domain (`internal/domain/order.go`)

Tetap bersih tanpa import `gin` maupun `gorm` di kontrak antarmuka (hanya `context.Context` di parameter pertama setiap method!):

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

## 2. Auto-Instrumentation GORM (`internal/repository/order_postgres.go`)

Untuk membuat setiap query SQL (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) otomatis muncul sebagai child span di Jaeger lengkap dengan statement SQL dan durasinya:
1. Pasang plugin **`gorm.io/plugin/opentelemetry/tracing`** sekali saat membuka koneksi DB: `db.Use(tracing.NewPlugin())`.
2. **Aturan Emas:** Selalu awali setiap query di Repository dengan **`r.db.WithContext(ctx)`**!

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

	// Pasang plugin OpenTelemetry GORM (otomatis trace semua SQL & pool metrics!)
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
	// WAJIB WithContext(ctx) agar SQL span terikat ke parent span!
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

## 3. Custom Span di Layer Usecase (`SetAttributes`, `AddEvent`, & `RecordError`)

Auto-instrumentation Gin & GORM sudah menangkap HTTP dan SQL, tetapi **logika bisnis di Usecase** tetap perlu **Custom Span** agar kita tahu berapa lama validasi, perhitungan diskon, atau panggilan payment gateway!

Pola terbaik saat membuat Custom Span di Go:
- Buat satu `tracer := otel.Tracer("order-usecase")`.
- Mulai span dengan `ctx, span := tracer.Start(ctx, "OrderUsecase.CreateOrder")` dan **`defer span.End()`** tepat di baris berikutnya.
- Pasang atribut bisnis penting (`order.id`, `order.product_code`, `order.total_amount`) via `span.SetAttributes(...)`.
- Tandai milestone di dalam span lewat `span.AddEvent("payment_authorized")`.
- Jika terjadi error, **selalu panggil KEDUANYA**: `span.RecordError(err)` **dan** `span.SetStatus(codes.Error, err.Error())` agar span menyala merah di Jaeger!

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

## 4. Auto-Instrumentation HTTP Gin (`otelgin.Middleware`) & Mengambil `ctx`

Di Gin, **JANGAN pernah meneruskan `*gin.Context` ke layer Usecase/Repository!** Ekstrak `ctx := c.Request.Context()` di handler agar Clean Architecture tetap murni dan span yang dibuat `otelgin.Middleware` ikut terbawa:

```go
r := gin.New()
r.Use(gin.Recovery())
// Otomatis membuat root HTTP span, menangkap route template (/api/v1/orders/:id),
// status code, & mengekstrak header W3C traceparent jika dipanggil service lain!
r.Use(otelgin.Middleware(serviceName))
```

Di dalam Gin handler:

```go
func (h *OrderHandler) Create(c *gin.Context) {
	ctx := c.Request.Context() // Span root dari otelgin ada di sini!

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

## 5. Cara Membaca Waterfall Trace di Jaeger UI (`:16686`)

Setelah request masuk (kita jalankan penuh di Bagian 7), buka `http://localhost:16686`:
1. Pilih Service **`order-api`** lalu klik **Find Traces**.
2. Klik salah satu trace `POST /api/v1/orders`.
3. Kamu akan melihat diagram waterfall presisi hingga mikrodetik:
   - Baris 1: `POST /api/v1/orders` (Gin `otelgin`)
   - Baris 2: `OrderUsecase.CreateOrder` (Custom Span + Events & Attributes)
   - Baris 3: `gorm:create` (`INSERT INTO "orders" ...`)
   - Baris 4: `HTTP POST` (Outbound payment call via `otelhttp`)
   - Baris 5: `gorm:update` (`UPDATE "orders" SET "status"=...`)
4. Jika ada error, ikon tanda seru merah muncul tepat di span bermasalah beserta stack/pesan error di tab **Logs / Events**!

## 6. Referensi Dokumentasi Resmi

- [OpenTelemetry Go - Creating Spans, Attributes, Events, & Errors](https://opentelemetry.io/docs/languages/go/instrumentation/#traces)
- [otelgin Middleware Package Docs](https://pkg.go.dev/go.opentelemetry.io/contrib/instrumentation/github.com/gin-gonic/gin/otelgin)
- [GORM OpenTelemetry Plugin (`gorm.io/plugin/opentelemetry`)](https://gorm.io/docs/opentelemetry.html)

---

## Tantangan Mini

### Tantangan 1: Kenapa `span.RecordError(err)` Saja Tidak Membuat Span Berstatus Error di Jaeger?
Seorang developer menulis `span.RecordError(err)` saat query database gagal, tetapi saat mencari filter `error=true` di Jaeger, trace tersebut tidak muncul merah. Apa yang kurang?

<details>
<summary>Lihat solusi</summary>

Menurut spesifikasi OpenTelemetry, `span.RecordError(err)` hanya mencatat **Span Event** bertipe `exception` (karena bisa saja error tersebut ditangani/di-retry dan operasinya tetap sukses!). Agar span resmi berstatus gagal dan muncul merah di Jaeger/Grafana, kamu wajib menambahkan **`span.SetStatus(codes.Error, err.Error())`**!

</details>

### Tantangan 2: Menyembunyikan Query SQL Sensitif di `otelgorm`
Secara default `gorm.io/plugin/opentelemetry/tracing` mencatat parameter/statement SQL ke atribut `db.statement`. Jika tabel `users` memuat kolom sensitif, opsi apa yang bisa dipakai pada `tracing.NewPlugin(...)`?

<details>
<summary>Lihat solusi</summary>

Gunakan opsi **`tracing.WithoutQueryVariables()`** saat mendaftarkan plugin (`db.Use(tracing.NewPlugin(tracing.WithoutQueryVariables()))`) sehingga GORM hanya mencatat struktur query ter-parameterisasi (`SELECT * FROM users WHERE email = $1`) tanpa mengekspor nilai sensitif ke Jaeger!

</details>

---

**Bagian sebelumnya:** [Bagian 3 - Setup Go Clean Architecture & Bootstrap OTel SDK](/blog/otel-go-03-setup-go-clean-architecture-gin-gorm-otel-sdk) | **Bagian berikutnya:** [Bagian 5 - Structured Logging (`log/slog`) + Trace Correlation ke Grafana Loki](/blog/otel-go-05-structured-logging-slog-trace-correlation-loki)
