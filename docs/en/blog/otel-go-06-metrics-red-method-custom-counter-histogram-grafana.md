---
title: "Metrics (RED Method, Custom Counter & Histogram, PromQL, & Exemplars) in Prometheus & Grafana"
---

# Metrics (RED Method, Custom Counter & Histogram, PromQL, & Exemplars) in Prometheus & Grafana

Traces and Logs shine when debugging **one broken request**, while **Metrics** are your 24/7 radar telling you **whether your entire system is healthy or burning down** before users complain!

In this part we instrument industry-standard **RED Method** metrics (**R**ate, **E**rrors, **D**uration) plus **Business Metrics** (order counts & amounts), export them through the OTel Collector to **Prometheus**, and visualize them in **Grafana** with clickable **Exemplars**!

## 1. Choosing the Right OpenTelemetry Metric Instrument

| OTel Go Instrument | Behavior | Real-World Examples |
|---|---|---|
| **`Int64Counter`** | Monotonically increasing only | `http_requests_total`, `orders_created_total`, `orders_failed_total` |
| **`Float64Histogram`** | Distribution across buckets (*p50, p95, p99*) | `http_request_duration_seconds`, `order_amount_idr` |
| **`Int64UpDownCounter`** | Can go up and down | `http_requests_in_flight`, `db_connections_open` |

> **Golden Latency Rule:** Always measure latency with a **Histogram**, never an average! If 99 requests finish in `20ms` and 1 stalls for `10s`, the average looks harmless (`120ms`), while **p99** immediately exposes the pain!

## 2. Implementing Custom Metrics (`internal/observability/metrics.go`)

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
		metric.WithDescription("Total incoming HTTP requests"),
		metric.WithUnit("{request}"),
	)
	if err != nil {
		return nil, err
	}

	httpDuration, err := meter.Float64Histogram(
		"app_http_request_duration_seconds",
		metric.WithDescription("HTTP request latency distribution in seconds"),
		metric.WithUnit("s"),
		metric.WithExplicitBucketBoundaries(0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5),
	)
	if err != nil {
		return nil, err
	}

	httpInFlight, err := meter.Int64UpDownCounter(
		"app_http_requests_in_flight",
		metric.WithDescription("Number of HTTP requests currently being processed"),
	)
	if err != nil {
		return nil, err
	}

	ordersCreated, err := meter.Int64Counter(
		"app_orders_created_total",
		metric.WithDescription("Total orders processed grouped by status"),
		metric.WithUnit("{order}"),
	)
	if err != nil {
		return nil, err
	}

	orderAmount, err := meter.Float64Histogram(
		"app_order_amount_idr",
		metric.WithDescription("Distribution of order amounts in IDR"),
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

## 3. Gin RED Metrics Middleware (Always Use `c.FullPath()`!)

Notice one life-saving detail in this Gin middleware: we record `route := c.FullPath()` (`/api/v1/orders/:id`), **NOT** `c.Request.URL.Path` (`/api/v1/orders/ord-12345`)! Recording raw URLs with UUIDs is the #1 cause of **High Cardinality** memory crashes in Prometheus!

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

## 4. PromQL Cheat Sheet for Your Grafana RED Dashboard

Open **Grafana (`http://localhost:3000`) -> Dashboards -> New Dashboard** (or **Explore -> Prometheus**) and add these 5 core panels:

```promql
# 1. RATE: Requests per second (RPS) by route & method
sum by (http_method, http_route) (
  rate(app_http_requests_total[1m])
)

# 2. ERRORS: 5xx Error percentage (%)
100 * (
  sum(rate(app_http_requests_total{http_status_code=~"5.."}[5m]))
  /
  clamp_min(sum(rate(app_http_requests_total[5m])), 0.0001)
)

# 3. DURATION: p95 latency per endpoint (seconds)
histogram_quantile(0.95,
  sum by (le, http_route) (
    rate(app_http_request_duration_seconds_bucket[5m])
  )
)

# 4. BUSINESS METRIC: Total PAID vs FAILED orders over 5m
sum by (order_status) (
  increase(app_orders_created_total[5m])
)

# 5. GO RUNTIME: Active goroutines (catch goroutine leaks early!)
go_goroutines
```

## 5. Magic Link: Exemplars (Metrics -> Traces in 1 Click!)

In Part 2 we enabled `--enable-feature=exemplar-storage` on Prometheus and configured `exemplarTraceIdDestinations` pointing to `jaeger` inside `datasources.yaml`. Because we call `m.HTTPRequestDuration.Record(ctx, ...)` with a **`ctx` containing an active Span**, the OpenTelemetry Go SDK automatically attaches `trace_id` as an **Exemplar** on histogram buckets!

On your Grafana p95 latency panel:
1. Turn on the **Exemplars** toggle underneath the PromQL query editor.
2. Diamond markers appear directly over your latency curve.
3. Hover over the highest spike -> click **Query with Jaeger** -> the exact slow request waterfall opens immediately!

## 6. Official References

- [OpenTelemetry Go - Metrics API & Instruments](https://opentelemetry.io/docs/languages/go/instrumentation/#metrics)
- [Prometheus - Querying Basics (PromQL) & Histograms](https://prometheus.io/docs/practices/histograms/)
- [Grafana - Exemplars & Metrics-to-Traces Correlation](https://grafana.com/docs/grafana/latest/fundamentals/exemplars/)

---

## Mini Challenges

### Challenge 1: Why Is `c.Request.URL.Path` Dangerous as a Prometheus Label?
If `GET /api/v1/orders/:id` serves 500,000 unique order IDs, what happens to Prometheus if your middleware sets `attribute.String("http.route", c.Request.URL.Path)`?

<details>
<summary>Show solution</summary>

Prometheus creates **1 new time-series** per unique label combination (multiplied by 10 histogram buckets = **5,000,000 time-series** from just one endpoint!). Prometheus RAM spikes into an OOM crash and Grafana queries grind to a halt. Always use the bounded route pattern **`c.FullPath()`** (`/api/v1/orders/:id`)!

</details>

### Challenge 2: When to Use `rate()` vs `increase()` in PromQL?
What is the practical difference between charting `rate(app_orders_created_total[5m])` versus `increase(app_orders_created_total[5m])` on a business dashboard?

<details>
<summary>Show solution</summary>

- **`rate(...[5m])`** computes the per-second average over the 5-minute window (ideal for technical traffic metrics like `12.5 req/s`).
- **`increase(...[5m])`** computes the **total count gained** in those 5 minutes (e.g., `42 orders in the last 5 minutes`), which is much more intuitive for business and product stakeholders!

</details>

---

**Previous part:** [Part 5 - Structured Logging (`log/slog`) + Trace Correlation to Loki](/en/blog/otel-go-05-structured-logging-slog-trace-correlation-loki) | **Next part:** [Part 7 - End-to-End Case Study: Go Clean Architecture Order API, Context Propagation (`otelhttp`), & Live Troubleshooting](/en/blog/otel-go-07-studi-kasus-order-api-clean-arch-full-instrumentation)
