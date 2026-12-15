---
title: "Introduction to OpenTelemetry & the 3 Pillars of Observability (Traces, Metrics, Logs) for Go Backends"
---

# Introduction to OpenTelemetry & the 3 Pillars of Observability (Traces, Metrics, Logs) for Go Backends

Imagine your Go API suddenly slows down from `40ms` to `4.5 seconds` during peak traffic, or a small fraction of `POST /api/v1/orders` requests return `500` errors. Without **Observability**, you are left guessing and grepping through thousands of raw text log lines on a server.

In this **8-part step-by-step series**, we build a production-grade **Full Observability (Traces, Logs, & Metrics)** platform using **[OpenTelemetry (OTel)](https://opentelemetry.io/)**, **Go Clean Architecture (Gin + GORM + PostgreSQL)**, and **Docker Compose** complete with the **OpenTelemetry Collector**, **Jaeger**, **Prometheus**, **Grafana Loki**, and **Grafana**!

## 1. Monitoring vs Observability: What Is the Difference?

- **Monitoring** answers questions you already knew to ask (*known unknowns*): *"Is CPU above 80%?"*, *"Is the HTTP server down?"*.
- **Observability** lets you investigate brand-new, unexpected failures (*unknown unknowns*) purely from the telemetry signals your service emits without shipping extra debug deployments: *"Why do only requests for a specific product time out during checkout?"*.

## 2. The 3 Pillars of Observability + Correlation (`trace_id`)

| Pillar | Question Answered | Backend in This Series | Example in Go (Gin + GORM) |
|---|---|---|---|
| **Metrics** | *"How often, how fast, and are errors spiking right now?"* | **Prometheus** + **Grafana** | RPS, p95 latency, `5xx` error rate, active goroutines, orders per minute |
| **Traces** | *"Where exactly did this single request spend 4.5 seconds?"* | **Jaeger** + **Grafana** | Waterfall: `HTTP POST /orders` -> `Usecase.CreateOrder` -> `SQL INSERT` -> `HTTP Payment` |
| **Logs** | *"What detailed context, business state, or error message happened?"* | **Grafana Loki** + **Grafana** | Structured JSON `slog` entries carrying `trace_id`, `span_id`, `order_id`, & error details |

The real superpower of modern observability is not collecting the three signals in isolated silos, but **Signal Correlation** via `trace_id` and `span_id`:
1. Spot a p99 latency spike on a **Grafana (Metrics)** chart.
2. Click the spike dot (*Exemplar*) -> jump straight into the **Jaeger Trace** waterfall to see which GORM SQL query or HTTP call was slow.
3. Click **Logs for this span** -> inspect the exact structured **Loki** log lines sharing that same `trace_id`!

## 3. Why OpenTelemetry (`opentelemetry.io`)?

Before OpenTelemetry, instrumenting your Go code with a vendor-specific SDK (Datadog, New Relic, legacy Jaeger) meant rewriting instrumentation across every service whenever you switched backends.

**OpenTelemetry (CNCF Standard)** eliminates *vendor lock-in* through 3 building blocks:
1. **One standard Go API & SDK** (`go.opentelemetry.io/otel`) covering Traces, Metrics, and Logs.
2. **One standard wire protocol: OTLP (OpenTelemetry Protocol)** over gRPC (`:4317`) or HTTP (`:4318`).
3. **OpenTelemetry Collector:** A standalone proxy that receives OTLP from your Go services, processes it (batching, PII redaction, sampling), and exports it to any backend (**Jaeger, Prometheus, Loki, Tempo, Datadog, etc.**) via YAML config without changing a single line of Go!

## 4. End-to-End Architecture We Will Build

```mermaid
flowchart LR
    APP["Go Clean Arch API (Gin + GORM + slog)"] -->|"OTLP gRPC :4317 (Traces, Metrics, Logs)"| COL["OpenTelemetry Collector"]
    APP -->|"SQL Queries"| PG[("PostgreSQL 16")]
    COL -->|"OTLP gRPC"| JAEGER["Jaeger (Traces UI :16686)"]
    COL -->|"Scrape :8889 /metrics"| PROM["Prometheus (Metrics :9090)"]
    COL -->|"OTLP HTTP /otlp"| LOKI["Grafana Loki (Logs :3100)"]
    JAEGER --> GRAF["Grafana Unified UI (:3000)"]
    PROM --> GRAF
    LOKI --> GRAF
```

## 5. Five Core OpenTelemetry Concepts You Must Know

1. **Resource:** Immutable identity of the service emitting telemetry (`service.name="order-api"`, `service.version="1.0.0"`, `deployment.environment="local"`).
2. **Trace & Span:** One end-to-end request journey is a **Trace** (unique 16-byte `TraceID`). Inside it is a tree of timed operations called **Spans** (each carrying `SpanID`, `ParentSpanID`, timestamps, **Attributes**, **Events**, and **Status**).
3. **Context Propagation (`W3C Trace Context`):** Inside Go, spans flow through **`context.Context`** (`c.Request.Context()` -> Usecase -> `db.WithContext(ctx)`). Across HTTP calls to other services, OTel injects the standard **`traceparent`** header so traces stay connected end to end!
4. **Providers & Exporters:** Your Go app registers 3 global providers (`TracerProvider`, `MeterProvider`, `LoggerProvider`) that asynchronously batch and export signals via OTLP.
5. **Semantic Conventions (`semconv`):** Standard attribute naming (`http.request.method`, `db.system`, `service.name`) so Grafana and Jaeger understand your telemetry automatically.

## 6. Official References

- [OpenTelemetry Official Documentation - Concepts & Signals](https://opentelemetry.io/docs/concepts/signals/)
- [OpenTelemetry Go SDK - Getting Started](https://opentelemetry.io/docs/languages/go/getting-started/)
- [OpenTelemetry Collector Architecture](https://opentelemetry.io/docs/collector/)

---

## Mini Challenges

### Challenge 1: Why Send Telemetry to an OpenTelemetry Collector Instead of Directly to Jaeger, Prometheus, and Loki?
Name 3 major benefits of placing the **OpenTelemetry Collector** between your Go application and your observability backends!

<details>
<summary>Show solution</summary>

1. **Decoupling (Zero Vendor Lock-In):** Your Go service only talks to 1 OTLP endpoint (`otel-collector:4317`). Migrating from Jaeger to Grafana Tempo or adding a secondary backend only requires editing Collector YAML with zero Go rebuilds.
2. **Lower Application Overhead:** Heavy work like *batching*, *compression*, *retries*, *tail-based sampling*, and *PII redaction* runs in the Collector instead of consuming your API's CPU and memory.
3. **Unified 3-Signal Pipeline:** Traces, Metrics, and Logs travel through one managed pipeline protected by `memory_limiter`.

</details>

### Challenge 2: What Breaks If You Forget to Forward `ctx` in Go Clean Architecture?
Suppose your Gin handler extracts `ctx := c.Request.Context()`, but your GORM repository executes `db.Find(&orders)` without `.WithContext(ctx)`. What happens in Jaeger UI?

<details>
<summary>Show solution</summary>

The GORM SQL span becomes **disconnected from its parent HTTP span**! GORM sees an empty `context.Background()` and starts an *orphan trace* with a different `TraceID` (or omits parent linkage), so your HTTP request waterfall in Jaeger is missing its database query breakdown.

</details>

---

**Next part:** [Part 2 - Full Observability Stack in Docker Compose: OTel Collector, Jaeger, Prometheus, Loki, Grafana, & PostgreSQL](/en/blog/otel-go-02-docker-compose-collector-jaeger-prometheus-loki-grafana)
