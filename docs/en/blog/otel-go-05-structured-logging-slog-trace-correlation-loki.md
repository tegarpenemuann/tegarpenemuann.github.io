---
title: "Structured Logging (log/slog) + Trace Correlation (trace_id & span_id) to Grafana Loki"
---

# Structured Logging (`log/slog`) + Trace Correlation (`trace_id` & `span_id`) to Grafana Loki

Pillar #2 is **Structured Logging**! Since Go 1.21, the standard library ships with **`log/slog`**, giving us blazing-fast structured logs with zero third-party logger overhead. The classic challenge: how do you make **every `slog.InfoContext(ctx, ...)` call**:
1. Emit clean JSON to **Docker/container stdout** (automatically enriched with `trace_id` & `span_id`), **AND**
2. Simultaneously ship structured logs via **OTLP -> OTel Collector -> Grafana Loki 3.x** (no Promtail/Filebeat required!), so clicking `trace_id` in Grafana opens the exact **Jaeger** waterfall?

The answer: combine the official **`otelslog`** bridge with a lightweight **`MultiHandler`**!

## 1. Log <-> Trace Correlation Flow in Loki 3.x & Grafana

```mermaid
flowchart LR
    CODE["slog.InfoContext(ctx, 'order created', 'order_id', id)"] --> MH["MultiHandler (slog)"]
    MH -->|"1. JSON + trace_id/span_id"| STDOUT["stdout (Docker logs)"]
    MH -->|"2. otelslog Bridge (OTLP gRPC)"| COL["OTel Collector -> Loki 3.x /otlp"]
    COL --> GRAF["Grafana Explore (LogQL + 'View Trace in Jaeger' Button)"]
```

## 2. Implementing `internal/observability/logger.go`

These 75 lines give you both console readability and native OTLP log shipping:
- **`traceContextHandler`**: wraps `slog.JSONHandler` and extracts `trace_id` and `span_id` from `ctx` (`trace.SpanContextFromContext(ctx)`) so stdout JSON logs carry trace correlation too!
- **`otelslog.NewHandler`**: official OTel bridge emitting native OTLP log records with `TraceID` & `SpanID` directly into Loki 3.x Structured Metadata!
- **`multiHandler`**: fans each `slog.Record` out to both handlers cleanly!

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

// InitLogger sets up a global slog.Logger writing JSON to stdout (with trace_id)
// while simultaneously shipping OTLP logs to the OpenTelemetry Collector -> Grafana Loki!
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

// traceContextHandler injects trace_id & span_id into stdout JSON logs.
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

// multiHandler fans one log record out to multiple slog.Handlers (stdout + OTel).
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

## 3. Mandatory Rule: Always Call `*Context` (`slog.InfoContext`, `slog.ErrorContext`)!

Notice the critical difference inside Usecases and Handlers:

```go
// WRONG! No ctx passed -> trace_id & span_id are EMPTY in Loki!
slog.Info("order created", "order_id", order.ID)

// RIGHT! Carries ctx -> trace_id & span_id auto-populated in stdout & Loki!
slog.InfoContext(ctx, "order created",
	slog.String("order_id", order.ID),
	slog.String("customer_id", order.CustomerID),
	slog.Int64("total_amount", order.TotalAmount),
)
```

Sample JSON log line printed to stdout:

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

## 4. Querying Loki with LogQL in Grafana + 1-Click Jump to Jaeger!

Open **Grafana (`http://localhost:3000`) -> Explore -> choose `Loki`**, and try these 4 essential **LogQL** queries:

```logql
# 1. All logs from order-api
{service_name="order-api"}

# 2. Only ERROR logs from order-api
{service_name="order-api", severity_text="ERROR"}

# 3. Find every log line for 1 specific trace (instant via Structured Metadata!)
{service_name="order-api"} | trace_id = "4bf92f3577b34da6a3ce929d0e0e4736"

# 4. Count error logs per minute for a Grafana chart or alert rule
sum by (service_name) (count_over_time({service_name="order-api", severity_text="ERROR"}[1m]))
```

Expand any log line in Grafana Loki and you will see the blue **`View Trace in Jaeger`** link right beside `trace_id` (powered by our `derivedFields` from Part 2!). Conversely, when inspecting a **Jaeger** trace in Grafana, click **Logs for this span** to open a split pane showing every correlated Loki log line!

## 5. Official References

- [OpenTelemetry Go `otelslog` Bridge Package Docs](https://pkg.go.dev/go.opentelemetry.io/contrib/bridges/otelslog)
- [Grafana Loki - LogQL Query Language Reference](https://grafana.com/docs/loki/latest/query/)
- [Go Standard Library - `log/slog` Documentation](https://pkg.go.dev/log/slog)

---

## Mini Challenges

### Challenge 1: Why Call `r.Clone()` Inside `multiHandler.Handle`?
In `multiHandler.Handle` above, we call `h.Handle(ctx, r.Clone())` rather than `h.Handle(ctx, r)`. Why is `.Clone()` essential?

<details>
<summary>Show solution</summary>

`traceContextHandler` invokes `r.AddAttrs(...)`, which mutates the underlying attributes slice of `slog.Record`. Without `r.Clone()` per handler, attributes appended by the first handler can corrupt or duplicate attributes in the second handler (`otelslog`) and even cause a *data race* when handlers process records asynchronously!

</details>

### Challenge 2: Loki OTLP Push vs Promtail/Alloy Sidecar (Why Keep Stdout Too?)
What are the benefits of pushing logs directly via `otelslog` + OTLP Collector compared to scraping stdout with Promtail/Grafana Alloy, and why do we still keep stdout JSON logging?

<details>
<summary>Show solution</summary>

Shipping via **`otelslog` + OTLP** preserves native structured types, attaches `trace_id`/`span_id` cleanly as Loki Structured Metadata without fragile regex parsing, and needs zero sidecar agents in local Docker. Keeping **`jsonHandler` to stdout** via `MultiHandler` guarantees that if the OTel Collector restarts or Go panics during startup, critical logs remain visible in `docker logs` / `kubectl logs`!

</details>

---

**Previous part:** [Part 4 - Distributed Tracing in Gin & GORM](/en/blog/otel-go-04-distributed-tracing-gin-gorm-custom-span) | **Next part:** [Part 6 - Metrics (RED Method, Counter, Histogram, & Exemplars) in Prometheus & Grafana](/en/blog/otel-go-06-metrics-red-method-custom-counter-histogram-grafana)
