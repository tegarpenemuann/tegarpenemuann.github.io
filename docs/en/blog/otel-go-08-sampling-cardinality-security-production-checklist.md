---
title: "OpenTelemetry in Production: Tail-Based Sampling, Anti High-Cardinality, PII Redaction, Alerting, & Checklist"
---

# OpenTelemetry in Production: Tail-Based Sampling, Anti High-Cardinality, PII Redaction, Alerting, & Checklist

Running OpenTelemetry locally with `AlwaysSample()` is effortless. In production at 5,000 RPS, shipping 100% of traces unfiltered will blow up your Jaeger/Tempo storage bill and exhaust OTel Collector memory!

In this finale we cover the **5 mandatory production practices** to keep your observability stack cost-effective, PII-safe, and reliable during real incidents.

## 1. Head Sampling vs Tail-Based Sampling (Keep 100% of Errors & Slow Traces!)

- **Head Sampling (in the Go SDK):** Decides whether to keep or drop a trace **at the very start of the request** before knowing if it will succeed or return `500`. Example: `sdktrace.ParentBased(sdktrace.TraceIDRatioBased(0.1))` keeps 10% of traffic (risk: rare bugs may be dropped!).
- **Tail-Based Sampling (in the OpenTelemetry Collector):** The Collector buffers all spans of a trace for a few seconds (`decision_wait`), then decides intelligently:
  - **Keep 100%** of traces containing an **Error (`ERROR`)**!
  - **Keep 100%** of slow traces (**latency > 1 second**)!
  - **Keep only 10%** of normal, fast, successful traces!

Add the `tail_sampling` processor to `otel-collector-config.yaml` (included in `otel/opentelemetry-collector-contrib`):

```yaml
processors:
  tail_sampling:
    decision_wait: 10s
    num_traces: 50000
    policies:
      - name: errors-policy
        type: status_code
        status_code: { status_codes: [ERROR] }
      - name: slow-traces-policy
        type: latency
        latency: { threshold_ms: 1000 }
      - name: normal-probabilistic
        type: probabilistic
        probabilistic: { sampling_percentage: 10 }

service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, tail_sampling, batch]
      exporters: [otlp/jaeger]
```

## 2. Controlling Cardinality (Golden Rules Across Metrics, Logs, & Traces)

Most Prometheus and Loki outages are not caused by high request volume, but by engineers placing **unbounded high-cardinality fields** (`user_id`, `order_id`, `email`, `request_id`, `ip_address`) in the wrong place!

| Signal | Safe to Put `user_id` / `order_id`? | Explanation |
|---|---|---|
| **Metrics (Prometheus Labels)** | **STRICTLY FORBIDDEN!** | Every unique label combination spawns a new RAM time-series. Stick to bounded labels (`http.method`, `http.route`, `http.status_code`, `order.status`). |
| **Loki Stream Labels (`{...}`)** | **STRICTLY FORBIDDEN!** | Keep stream labels low-cardinality (`service_name`, `deployment_environment`, `severity_text`). Put `order_id` & `trace_id` in the **log body / Structured Metadata**! |
| **Traces (Span Attributes)** | **YES & RECOMMENDED!** | Jaeger/Tempo are built to store high-cardinality business identifiers like `order.id` or `customer.id` on spans for rapid incident search! |

## 3. Redacting Sensitive Data / PII in the OpenTelemetry Collector

Never allow `password`, `authorization` headers, credit cards, or JWTs to leak into Jaeger or Loki! Beyond `tracing.WithoutQueryVariables()` in GORM, enforce a second defense layer inside the Collector to delete or hash sensitive attributes before export:

```yaml
processors:
  attributes/redact_pii:
    actions:
      - key: http.request.header.authorization
        action: delete
      - key: http.request.header.cookie
        action: delete
      - key: user.email
        action: hash
      - key: db.statement
        pattern: "(?i)(password|token)\\s*=\\s*'[^']*'"
        action: delete
```

## 4. Setting Up Grafana Alerts on RED Signals

Do not wait for customer tickets! Configure at least **3 Alert Rules** in **Grafana -> Alerting -> Alert rules** routed to Slack/Telegram/PagerDuty:
1. **High 5xx Error Rate:** Error rate `> 2%` sustained for `5 minutes`.
2. **High p95 Latency:** p95 latency `> 1.0 second` sustained for `5 minutes`.
3. **Goroutine Leak / Collector Down:** `up{job="otel-collector"} == 0` or monotonically rising `go_goroutines`.

## 5. Production Checklist for OpenTelemetry + Go Clean Architecture

- **Propagator Registered:** `otel.SetTextMapPropagator` includes `TraceContext{}` + `Baggage{}`.
- **Unbroken Context Flow:** Gin extracts `c.Request.Context()` -> Usecase accepts `ctx` -> GORM always uses `db.WithContext(ctx)` -> Outbound HTTP uses `otelhttp.NewTransport`.
- **Correlated Logging:** All logs use `slog.*Context(ctx, ...)` so `trace_id` & `span_id` link Loki & Jaeger seamlessly.
- **Transport & Data Security:** Enable **TLS** (`WithTLSCredentials`) on OTLP exporters (remove `WithInsecure()`), disable Grafana anonymous login, and use `WithoutQueryVariables()` on sensitive GORM tables.
- **Cost & Stability Controls:** Run `memory_limiter` + `batch` + `tail_sampling` in the Collector, keep metric labels strictly low-cardinality, and always call `srv.Shutdown()` followed by `tel.Shutdown()` on exit!

## 6. Official References

- [OpenTelemetry - Sampling Concepts & Tail Sampling Processor](https://opentelemetry.io/docs/concepts/sampling/)
- [OpenTelemetry Collector - Security & PII Redaction Best Practices](https://opentelemetry.io/docs/collector/configuration/)
- [Grafana - Alerting Documentation](https://grafana.com/docs/grafana/latest/alerting/)

---

## Mini Challenges

### Challenge 1: Running Tail-Based Sampling Across 3 OTel Collector Replicas
When scaling `otel-collector` to 3 Kubernetes pods with `tail_sampling` enabled, why **cannot** you simply round-robin incoming OTLP traffic across the 3 pods?

<details>
<summary>Show solution</summary>

To evaluate `tail_sampling` policies accurately, **every span sharing the same `TraceID` must land on the exact same Collector pod**! If round-robin splits spans across pods (root span on Pod A, error span on Pod B), neither pod sees the full picture. The standard architecture places a front-tier **Load Balancing Exporter (`loadbalancingexporter`)** that routes spans deterministically by `traceID` hash!

</details>

### Challenge 2: Excluding `/healthz` and `/metrics` from Tracing Noise
Kubernetes readiness probes hit `GET /healthz` every 5 seconds and flood 40% of your Jaeger trace list. How do you exclude `/healthz` from `otelgin.Middleware`?

<details>
<summary>Show solution</summary>

Pass **`otelgin.WithFilter(...)`** when registering the Gin middleware:

```go
r.Use(otelgin.Middleware(serviceName, otelgin.WithFilter(func(req *http.Request) bool {
	return req.URL.Path != "/healthz" && req.URL.Path != "/metrics"
})))
```

`/healthz` continues responding normally without polluting Jaeger or wasting trace storage!

</details>

---

**Previous part:** [Part 7 - End-to-End Case Study: Order API Clean Architecture & Live Troubleshooting](/en/blog/otel-go-07-studi-kasus-order-api-clean-arch-full-instrumentation)

**Congratulations!** You have mastered **Full Observability with OpenTelemetry, Go Clean Architecture (Gin + GORM), Docker Compose, Jaeger, Prometheus, Loki, & Grafana** from scratch to production!
