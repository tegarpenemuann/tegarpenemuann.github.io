---
title: "Structured Logging (log/slog) + Trace Correlation (trace_id & span_id) ke Grafana Loki"
---

# Structured Logging (`log/slog`) + Trace Correlation (`trace_id` & `span_id`) ke Grafana Loki

Pilar kedua adalah **Structured Logging**! Di Go 1.21+, kita sudah punya paket standar **`log/slog`** yang super cepat tanpa perlu library eksternal tambahan. Masalah klasiknya: bagaimana cara agar **setiap kali kita menulis `slog.InfoContext(ctx, ...)`**:
1. Log tampil rapi sebagai JSON di **stdout terminal/Docker** (lengkap dengan `trace_id` & `span_id`), **DAN**
2. Log **sekaligus terkirim langsung via OTLP -> OTel Collector -> Grafana Loki 3.x** (tanpa perlu memasang Promtail/Filebeat!), sehingga di Grafana kita bisa klik `trace_id` dan langsung lompat ke waterfall **Jaeger**?

Jawabannya: menggabungkan **`otelslog`** (bridge resmi OpenTelemetry) dengan **`MultiHandler`** tipis buatan sendiri!

## 1. Alur Korelasi Log <-> Trace di Loki 3.x & Grafana

```mermaid
flowchart LR
    CODE["slog.InfoContext(ctx, 'order created', 'order_id', id)"] --> MH["MultiHandler (slog)"]
    MH -->|"1. JSON + trace_id/span_id"| STDOUT["stdout (Docker logs)"]
    MH -->|"2. otelslog Bridge (OTLP gRPC)"| COL["OTel Collector -> Loki 3.x /otlp"]
    COL --> GRAF["Grafana Explore (LogQL + Tombol 'Lihat Trace di Jaeger')"]
```

## 2. Implementasi `internal/observability/logger.go`

Kode berikut melakukan 2 keajaiban dalam 75 baris:
- **`traceContextHandler`**: pembungkus `slog.JSONHandler` yang otomatis mengekstrak `trace_id` dan `span_id` dari `ctx` (`trace.SpanContextFromContext(ctx)`) agar log terminal/stdout juga punya korelasi trace!
- **`otelslog.NewHandler`**: bridge resmi yang mengirim log record beserta `TraceID` & `SpanID` native OTLP ke OTel Collector -> Loki 3.x Structured Metadata!
- **`multiHandler`**: mengirim setiap `slog.Record` ke kedua handler sekaligus!

```go
package observability

import (
	"context"
	"log/slog"
	"os"

	"go.opentelemetry.io/contrib/bridges/otelslog"
	"go.opentelemetry.io/otel/log"
	"go.opentelemetry.io/otel/trace"
)

// InitLogger membuat global slog.Logger yang menulis JSON ke stdout (dengan trace_id)
// sekaligus mengirim log OTLP ke OpenTelemetry Collector -> Grafana Loki!
func InitLogger(serviceName string, lp log.LoggerProvider) *slog.Logger {
	jsonHandler := &traceContextHandler{
		next: slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
			Level: slog.LevelInfo,
		}),
	}

	otelHandler := otelslog.NewHandler(
		serviceName,
		otelslog.WithLoggerProvider(lp),
	)

	logger := slog.New(&multiHandler{
		handlers: []slog.Handler{jsonHandler, otelHandler},
	})
	slog.SetDefault(logger)
	return logger
}

// traceContextHandler otomatis menyisipkan trace_id & span_id ke JSON stdout.
type traceContextHandler struct {
	next slog.Handler
}

func (h *traceContextHandler) Enabled(ctx context.Context, lvl slog.Level) bool {
	return h.next.Enabled(ctx, lvl)
}

func (h *traceContextHandler) Handle(ctx context.Context, r slog.Record) error {
	sc := trace.SpanContextFromContext(ctx)
	if sc.IsValid() {
		r.AddAttrs(
			slog.String("trace_id", sc.TraceID().String()),
			slog.String("span_id", sc.SpanID().String()),
		)
	}
	return h.next.Handle(ctx, r)
}

func (h *traceContextHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	return &traceContextHandler{next: h.next.WithAttrs(attrs)}
}

func (h *traceContextHandler) WithGroup(name string) slog.Handler {
	return &traceContextHandler{next: h.next.WithGroup(name)}
}

// multiHandler meneruskan 1 log record ke beberapa slog.Handler (stdout + OTel).
type multiHandler struct {
	handlers []slog.Handler
}

func (m *multiHandler) Enabled(ctx context.Context, lvl slog.Level) bool {
	for _, h := range m.handlers {
		if h.Enabled(ctx, lvl) {
			return true
		}
	}
	return false
}

func (m *multiHandler) Handle(ctx context.Context, r slog.Record) error {
	var firstErr error
	for _, h := range m.handlers {
		if h.Enabled(ctx, r.Level) {
			if err := h.Handle(ctx, r.Clone()); err != nil && firstErr == nil {
				firstErr = err
			}
		}
	}
	return firstErr
}

func (m *multiHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	next := make([]slog.Handler, len(m.handlers))
	for i, h := range m.handlers {
		next[i] = h.WithAttrs(attrs)
	}
	return &multiHandler{handlers: next}
}

func (m *multiHandler) WithGroup(name string) slog.Handler {
	next := make([]slog.Handler, len(m.handlers))
	for i, h := range m.handlers {
		next[i] = h.WithGroup(name)
	}
	return &multiHandler{handlers: next}
}
```

## 3. Aturan Wajib: Selalu Pakai `*Context` (`slog.InfoContext`, `slog.ErrorContext`)!

Perhatikan perbedaan fatal ini saat menulis log di Usecase & Handler:

```go
// SALAH! Tidak membawa ctx -> trace_id & span_id KOSONG di Loki!
slog.Info("order created", "order_id", order.ID)

// BENAR! Membawa ctx -> trace_id & span_id otomatis terisi di stdout & Loki!
slog.InfoContext(ctx, "order created",
	slog.String("order_id", order.ID),
	slog.String("customer_id", order.CustomerID),
	slog.Int64("total_amount", order.TotalAmount),
)
```

Contoh output JSON yang muncul di stdout:

```json
{
  "time": "2026-12-15T09:12:04.312+07:00",
  "level": "INFO",
  "msg": "order created",
  "order_id": "ord-9f21b4",
  "customer_id": "cust-101",
  "total_amount": 250000,
  "trace_id": "4bf92f3577b34da6a3ce929d0e0e4736",
  "span_id": "00f067aa0ba902b7"
}
```

## 4. Query LogQL di Grafana Explore + Lompat 1 Klik ke Jaeger!

Buka **Grafana (`http://localhost:3000`) -> Explore -> pilih datasource `Loki`**, lalu coba 4 query **LogQL** wajib ini:

```logql
# 1. Semua log dari service order-api
{service_name="order-api"}

# 2. Hanya log ERROR dari order-api (filtering via Structured Metadata / severity)
{service_name="order-api", severity_text="ERROR"}

# 3. Cari semua log untuk 1 transaksi/trace tertentu (super cepat via Structured Metadata!)
{service_name="order-api"} | trace_id = "4bf92f3577b34da6a3ce929d0e0e4736"

# 4. Hitung jumlah error per menit untuk panel grafik atau alert Grafana
sum by (service_name) (count_over_time({service_name="order-api", severity_text="ERROR"}[1m]))
```

Saat kamu klik salah satu baris log di Grafana Loki, kamu akan melihat tombol biru **`Lihat Trace di Jaeger`** tepat di samping `trace_id` (berkat `derivedFields` yang sudah kita pasang di Bagian 2!). Sebaliknya, saat membuka trace di datasource **Jaeger** di Grafana, klik tombol **Logs for this span** -> panel terbelah dua (*split view*) menampilkan seluruh log Loki untuk request tersebut!

## 5. Referensi Dokumentasi Resmi

- [OpenTelemetry Go `otelslog` Bridge Package Docs](https://pkg.go.dev/go.opentelemetry.io/contrib/bridges/otelslog)
- [Grafana Loki - LogQL Query Language Reference](https://grafana.com/docs/loki/latest/query/)
- [Go Standard Library - `log/slog` Documentation](https://pkg.go.dev/log/slog)

---

## Tantangan Mini

### Tantangan 1: Kenapa `r.Clone()` Dipanggil di Dalam `multiHandler.Handle`?
Di kode `multiHandler.Handle` di atas, kita menulis `h.Handle(ctx, r.Clone())` alih-alih `h.Handle(ctx, r)`. Mengapa `.Clone()` penting?

<details>
<summary>Lihat solusi</summary>

`traceContextHandler` memanggil `r.AddAttrs(...)` yang memodifikasi slice atribut di dalam `slog.Record`. Jika kita tidak memanggil `r.Clone()` untuk tiap handler, atribut yang ditambahkan oleh handler pertama bisa merusak atau menggandakan atribut pada handler kedua (`otelslog`), bahkan menimbulkan *data race* jika ada handler yang memproses secara asinkron!

</details>

### Tantangan 2: Kapan Harus Memakai Loki OTLP vs Promtail/Alloy Sidecar?
Apa keuntungan mengirim log langsung via `otelslog` + OTLP Collector dibanding membaca file stdout dengan Promtail/Grafana Alloy, dan kapan kita tetap butuh log stdout?

<details>
<summary>Lihat solusi</summary>

Mengirim via **`otelslog` + OTLP** memberikan tipe data terstruktur native, `trace_id`/`span_id` otomatis sebagai Structured Metadata Loki tanpa regex parsing, dan nol setup agent tambahan di dev/Docker. Namun kita **tetap mempertahankan `jsonHandler` ke stdout** melalui `MultiHandler` supaya jika OTel Collector sedang restart/down atau ada *panic* runtime Go sebelum OTel siap, log tetap aman terlihat di `docker logs` / `kubectl logs`!

</details>

---

**Bagian sebelumnya:** [Bagian 4 - Distributed Tracing di Gin & GORM](/blog/otel-go-04-distributed-tracing-gin-gorm-custom-span) | **Bagian berikutnya:** [Bagian 6 - Metrics (RED Method, Counter, Histogram, & Exemplars) di Prometheus & Grafana](/blog/otel-go-06-metrics-red-method-custom-counter-histogram-grafana)
