---
title: "Metrics (RED Method, Custom Counter & Histogram, PromQL, & Exemplars) di Prometheus & Grafana"
---

# Metrics (RED Method, Custom Counter & Histogram, PromQL, & Exemplars) di Prometheus & Grafana

Traces dan Logs hebat untuk menginvestigasi **satu request bermasalah**, tetapi **Metrics** adalah radar 24/7 yang memberitahumu **kapan sistem sedang sehat atau mulai terbakar** sebelum user mengeluh!

Di bagian ini kita membangun metrik standar industri memakai **RED Method** (**R**ate, **E**rrors, **D**uration) ditambah **Business Metrics** (jumlah & nilai transaksi order), mengekspornya via OTel Collector ke **Prometheus**, lalu memvisualisasikannya di **Grafana** lengkap dengan **Exemplars**!

## 1. Memilih 3 Tipe Instrumen Metrik OpenTelemetry yang Tepat

| Instrumen OTel Go | Sifat Nilai | Contoh Pemakaian Nyata |
|---|---|---|
| **`Int64Counter`** | Hanya bisa naik (*monotonic*) | `http_requests_total`, `orders_created_total`, `orders_failed_total` |
| **`Float64Histogram`** | Distribusi nilai dalam bucket (*p50, p95, p99*) | `http_request_duration_seconds`, `order_amount_idr` |
| **`Int64UpDownCounter`** | Bisa naik & turun | `http_requests_in_flight`, `db_connections_open` |

> **Aturan Emas Latensi:** Selalu ukur latensi memakai **Histogram** (bukan rata-rata / average!). Jika 99 request cepat (`20ms`) dan 1 request macet (`10 detik`), rata-rata terlihat manis (`120ms`), padahal **p99** langsung membongkar masalahnya!

## 2. Implementasi Custom Metrics (`internal/observability/metrics.go`)

```go
package observability

import (
	"context"
	"time"

	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/metric"
)

type AppMetrics struct {
	HTTPRequestsTotal   metric.Int64Counter
	HTTPRequestDuration metric.Float64Histogram
	HTTPInFlight        metric.Int64UpDownCounter
	OrdersCreatedTotal  metric.Int64Counter
	OrderAmountIDR      metric.Float64Histogram
}

func NewAppMetrics(meterName string) (*AppMetrics, error) {
	meter := otel.Meter(meterName)

	httpTotal, err := meter.Int64Counter(
		"app_http_requests_total",
		metric.WithDescription("Total jumlah HTTP request masuk"),
		metric.WithUnit("{request}"),
	)
	if err != nil {
		return nil, err
	}

	httpDuration, err := meter.Float64Histogram(
		"app_http_request_duration_seconds",
		metric.WithDescription("Distribusi latensi HTTP request dalam detik"),
		metric.WithUnit("s"),
		metric.WithExplicitBucketBoundaries(0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5),
	)
	if err != nil {
		return nil, err
	}

	httpInFlight, err := meter.Int64UpDownCounter(
		"app_http_requests_in_flight",
		metric.WithDescription("Jumlah HTTP request yang sedang diproses saat ini"),
	)
	if err != nil {
		return nil, err
	}

	ordersCreated, err := meter.Int64Counter(
		"app_orders_created_total",
		metric.WithDescription("Total order yang diproses berdasarkan status"),
		metric.WithUnit("{order}"),
	)
	if err != nil {
		return nil, err
	}

	orderAmount, err := meter.Float64Histogram(
		"app_order_amount_idr",
		metric.WithDescription("Distribusi nominal order dalam Rupiah"),
		metric.WithUnit("IDR"),
		metric.WithExplicitBucketBoundaries(50000, 100000, 250000, 500000, 1000000, 5000000),
	)
	if err != nil {
		return nil, err
	}

	return &AppMetrics{
		HTTPRequestsTotal:   httpTotal,
		HTTPRequestDuration: httpDuration,
		HTTPInFlight:        httpInFlight,
		OrdersCreatedTotal:  ordersCreated,
		OrderAmountIDR:      orderAmount,
	}, nil
}

func (m *AppMetrics) RecordHTTP(ctx context.Context, method, route string, status int, dur time.Duration) {
	attrs := metric.WithAttributes(
		attribute.String("http.method", method),
		attribute.String("http.route", route),
		attribute.Int("http.status_code", status),
	)
	m.HTTPRequestsTotal.Add(ctx, 1, attrs)
	m.HTTPRequestDuration.Record(ctx, dur.Seconds(), attrs)
}

func (m *AppMetrics) RecordOrder(ctx context.Context, status string, amount int64) {
	m.OrdersCreatedTotal.Add(ctx, 1, metric.WithAttributes(
		attribute.String("order.status", status),
	))
	m.OrderAmountIDR.Record(ctx, float64(amount), metric.WithAttributes(
		attribute.String("order.status", status),
	))
}
```

## 3. Gin Middleware untuk RED Metrics (Wajib Pakai `c.FullPath()`!)

Perhatikan detail super krusial di middleware Gin berikut: kita mencatat `route := c.FullPath()` (`/api/v1/orders/:id`), **BUKAN** `c.Request.URL.Path` (`/api/v1/orders/ord-12345`)! Memakai URL mentah dengan UUID adalah penyebab #1 ledakan memori (**High Cardinality**) di Prometheus!

```go
func MetricsMiddleware(m *observability.AppMetrics) gin.HandlerFunc {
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

## 4. Cheat Sheet PromQL untuk Dashboard Grafana RED Method

Buka **Grafana (`http://localhost:3000`) -> Dashboards -> New Dashboard** (atau **Explore -> Prometheus**) lalu tambahkan 5 panel inti ini:

```promql
# 1. RATE: Request per detik (RPS) per route & method
sum by (http_method, http_route) (
  rate(app_http_requests_total[1m])
)

# 2. ERRORS: Persentase Error 5xx (%)
100 * (
  sum(rate(app_http_requests_total{http_status_code=~"5.."}[5m]))
  /
  clamp_min(sum(rate(app_http_requests_total[5m])), 0.0001)
)

# 3. DURATION: Latensi p95 per endpoint (detik)
histogram_quantile(0.95,
  sum by (le, http_route) (
    rate(app_http_request_duration_seconds_bucket[5m])
  )
)

# 4. BUSINESS METRIC: Total order PAID vs FAILED per menit
sum by (order_status) (
  increase(app_orders_created_total[5m])
)

# 5. GO RUNTIME: Jumlah goroutine aktif (deteksi goroutine leak!)
go_goroutines
```

## 5. Magic Link: Exemplars (Metrics -> Traces dalam 1 Klik!)

Di Bagian 2 kita menyalakan `--enable-feature=exemplar-storage` di Prometheus dan memasang `exemplarTraceIdDestinations` ke `jaeger` di `datasources.yaml`. Karena kita memanggil `m.HTTPRequestDuration.Record(ctx, ...)` dengan **`ctx` yang mengandung active Span**, OpenTelemetry SDK Go otomatis melampirkan `trace_id` sebagai **Exemplar** pada sampel bucket Histogram!

Di panel Grafana (query #3 latensi p95):
1. Aktifkan toggle **Exemplars** di bawah kotak PromQL.
2. Kamu akan melihat titik-titik berlian (*diamond dots*) melayang di atas garis grafik latensi.
3. Arahkan kursor ke titik lonjakan latensi paling tinggi -> klik **Query with Jaeger** -> waterfall lengkap request lambat tersebut langsung terbuka!

## 6. Referensi Dokumentasi Resmi

- [OpenTelemetry Go - Metrics API & Instruments](https://opentelemetry.io/docs/languages/go/instrumentation/#metrics)
- [Prometheus - Querying Basics (PromQL) & Histograms](https://prometheus.io/docs/practices/histograms/)
- [Grafana - Exemplars & Metrics-to-Traces Correlation](https://grafana.com/docs/grafana/latest/fundamentals/exemplars/)

---

## Tantangan Mini

### Tantangan 1: Kenapa `c.Request.URL.Path` Berbahaya untuk Label Prometheus?
Jika endpoint `GET /api/v1/orders/:id` dikunjungi oleh 500.000 ID order unik, apa yang terjadi pada Prometheus jika middleware menulis `attribute.String("http.route", c.Request.URL.Path)`?

<details>
<summary>Lihat solusi</summary>

Prometheus membuat **1 time-series baru** untuk setiap kombinasi nilai label unik (dikalikan 10 bucket histogram = **5.000.000 time-series baru** hanya untuk 1 endpoint!). RAM Prometheus akan langsung penuh (OOM crash) dan query Grafana melambat drastis. Selalu gunakan route template **`c.FullPath()`** (`/api/v1/orders/:id`) yang jumlah nilainya terbatas!

</details>

### Tantangan 2: Kapan Harus Memakai `rate()` vs `increase()` di PromQL?
Apa bedanya menampilkan `rate(app_orders_created_total[5m])` dibandingkan `increase(app_orders_created_total[5m])` di dashboard bisnis?

<details>
<summary>Lihat solusi</summary>

- **`rate(...[5m])`** menghitung laju rata-rata **per detik** selama jendela 5 menit (cocok untuk RPS trafik teknis seperti `12.5 req/s`).
- **`increase(...[5m])`** menghitung **total pertambahan absolut** dalam 5 menit tersebut (misal `42 order dalam 5 menit terakhir`), jauh lebih mudah dibaca oleh tim bisnis/produk saat trafik order tidak mencapai puluhan per detik!

</details>

---

**Bagian sebelumnya:** [Bagian 5 - Structured Logging (`log/slog`) + Trace Correlation ke Loki](/blog/otel-go-05-structured-logging-slog-trace-correlation-loki) | **Bagian berikutnya:** [Bagian 7 - Studi Kasus End-to-End: Order API Go Clean Architecture, Context Propagation (`otelhttp`), & Simulasi Troubleshooting](/blog/otel-go-07-studi-kasus-order-api-clean-arch-full-instrumentation)
