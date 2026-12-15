---
title: "Full Observability Stack in Docker Compose: OTel Collector, Jaeger, Prometheus, Loki, Grafana, & PostgreSQL"
---

# Full Observability Stack in Docker Compose: OTel Collector, Jaeger, Prometheus, Loki, Grafana, & PostgreSQL

Before writing a single line of Go code, let us spin up the entire local observability infrastructure using **Docker Compose**. As soon as `docker compose up -d` finishes, you get a complete **Traces + Metrics + Logs** pipeline with **auto-provisioned Grafana datasources** (Trace-to-Logs and Exemplars wired up automatically!).

## 1. Step 0: Verify Your Environment & Create the Project Folder Skeleton

Before coding, verify that **Go 1.23+** and **Docker Compose v2+** are installed on your machine:

```bash
go version
docker --version
docker compose version
```

Create the root `go-otel-clean-api` directory along with every observability deployment folder in one command:

```bash
# macOS / Linux / Git Bash
mkdir -p go-otel-clean-api/deploy/{otel,prometheus,loki,grafana/provisioning/datasources}
cd go-otel-clean-api
```

```powershell
# Windows PowerShell
New-Item -ItemType Directory -Force -Path `
  go-otel-clean-api\deploy\otel, `
  go-otel-clean-api\deploy\prometheus, `
  go-otel-clean-api\deploy\loki, `
  go-otel-clean-api\deploy\grafana\provisioning\datasources
Set-Location go-otel-clean-api
```

Here is the infrastructure tree we will populate step by step in this part:

```text
go-otel-clean-api/
├── docker-compose.yml
└── deploy/
    ├── otel/
    │   └── otel-collector-config.yaml
    ├── prometheus/
    │   └── prometheus.yml
    ├── loki/
    │   └── loki-config.yaml
    └── grafana/
        └── provisioning/
            └── datasources/
                └── datasources.yaml
```

## 2. OpenTelemetry Collector Config (`deploy/otel/otel-collector-config.yaml`)

Notice that since **Loki 3.0**, Loki supports **native OTLP HTTP log ingestion** at `/otlp` (the `otlphttp/loki` exporter automatically appends `/v1/logs`, so never append `/v1/logs` yourself!). Meanwhile **Jaeger** accepts native OTLP gRPC on port `4317`, and **Prometheus** scrapes the Collector's `prometheus` exporter on port `8889`.

```yaml
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317
      http:
        endpoint: 0.0.0.0:4318

processors:
  memory_limiter:
    check_interval: 1s
    limit_mib: 512
    spike_limit_mib: 128
  batch:
    timeout: 2s
    send_batch_size: 1024

exporters:
  # 1. Send Traces to Jaeger via native OTLP gRPC
  otlp/jaeger:
    endpoint: jaeger:4317
    tls:
      insecure: true

  # 2. Expose Prometheus metrics on :8889/metrics for scraping
  prometheus:
    endpoint: 0.0.0.0:8889
    resource_to_telemetry_conversion:
      enabled: true

  # 3. Send Logs to Loki 3.x via Native OTLP HTTP (/otlp)
  otlphttp/loki:
    endpoint: http://loki:3100/otlp
    tls:
      insecure: true

  debug:
    verbosity: basic

service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [otlp/jaeger]
    metrics:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [prometheus]
    logs:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [otlphttp/loki]
```

## 3. Prometheus Config (`deploy/prometheus/prometheus.yml`)

```yaml
global:
  scrape_interval: 5s
  evaluation_interval: 5s

scrape_configs:
  - job_name: "otel-collector"
    static_configs:
      - targets: ["otel-collector:8889"]
```

## 4. Grafana Loki 3.x Config (`deploy/loki/loki-config.yaml`)

The mandatory setting for Loki 3.x native OTLP ingestion (carrying `trace_id` & `span_id` automatically) is **`allow_structured_metadata: true`** paired with schema `v13` + `tsdb`!

```yaml
auth_enabled: false

server:
  http_listen_port: 3100

common:
  path_prefix: /loki
  storage:
    filesystem:
      chunks_directory: /loki/chunks
      rules_directory: /loki/rules
  replication_factor: 1
  ring:
    kvstore:
      store: inmemory

schema_config:
  configs:
    - from: 2024-01-01
      store: tsdb
      object_store: filesystem
      schema: v13
      index:
        prefix: index_
        period: 24h

limits_config:
  allow_structured_metadata: true
  reject_old_samples: true
  reject_old_samples_max_age: 168h
```

## 5. Auto-Provisioned Grafana Datasources (`deploy/grafana/provisioning/datasources/datasources.yaml`)

This YAML wires **Jaeger <-> Loki** and **Prometheus -> Jaeger (Exemplars)** automatically on startup:

```yaml
apiVersion: 1

datasources:
  - name: Prometheus
    type: prometheus
    uid: prometheus
    access: proxy
    url: http://prometheus:9090
    isDefault: true
    jsonData:
      exemplarTraceIdDestinations:
        - name: trace_id
          datasourceUid: jaeger

  - name: Jaeger
    type: jaeger
    uid: jaeger
    access: proxy
    url: http://jaeger:16686
    jsonData:
      tracesToLogsV2:
        datasourceUid: loki
        spanStartTimeShift: "-5m"
        spanEndTimeShift: "5m"
        filterByTraceID: true
        filterBySpanID: false

  - name: Loki
    type: loki
    uid: loki
    access: proxy
    url: http://loki:3100
    jsonData:
      derivedFields:
        - name: TraceID
          matcherType: label
          matcherRegex: "trace_id"
          url: "$${__value.raw}"
          datasourceUid: jaeger
          urlDisplayLabel: "View Trace in Jaeger"
```

## 6. Complete `docker-compose.yml`

```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: otel-postgres
    environment:
      POSTGRES_USER: app
      POSTGRES_PASSWORD: secret
      POSTGRES_DB: orders_db
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app -d orders_db"]
      interval: 5s
      timeout: 5s
      retries: 10
    volumes:
      - pg_data:/var/lib/postgresql/data

  jaeger:
    image: jaegertracing/all-in-one:1.62
    container_name: otel-jaeger
    environment:
      COLLECTOR_OTLP_ENABLED: "true"
    ports:
      - "16686:16686" # Jaeger Web UI

  loki:
    image: grafana/loki:3.2.1
    container_name: otel-loki
    command: -config.file=/etc/loki/local-config.yaml
    volumes:
      - ./deploy/loki/loki-config.yaml:/etc/loki/local-config.yaml:ro
    ports:
      - "3100:3100"

  prometheus:
    image: prom/prometheus:v2.55.1
    container_name: otel-prometheus
    command:
      - --config.file=/etc/prometheus/prometheus.yml
      - --enable-feature=exemplar-storage
    volumes:
      - ./deploy/prometheus/prometheus.yml:/etc/prometheus/prometheus.yml:ro
    ports:
      - "9090:9090"

  otel-collector:
    image: otel/opentelemetry-collector-contrib:0.114.0
    container_name: otel-collector
    command: ["--config=/etc/otelcol-contrib/config.yaml"]
    volumes:
      - ./deploy/otel/otel-collector-config.yaml:/etc/otelcol-contrib/config.yaml:ro
    ports:
      - "4317:4317" # OTLP gRPC receiver
      - "4318:4318" # OTLP HTTP receiver
      - "8889:8889" # Prometheus metrics exporter
    depends_on:
      - jaeger
      - loki

  grafana:
    image: grafana/grafana:11.3.0
    container_name: otel-grafana
    environment:
      GF_AUTH_ANONYMOUS_ENABLED: "true"
      GF_AUTH_ANONYMOUS_ORG_ROLE: Admin
      GF_AUTH_DISABLE_LOGIN_FORM: "true"
    volumes:
      - ./deploy/grafana/provisioning:/etc/grafana/provisioning:ro
    ports:
      - "3000:3000"
    depends_on:
      - prometheus
      - loki
      - jaeger

volumes:
  pg_data:
```

## 7. Boot & Verify Every UI!

```bash
docker compose up -d
docker compose ps
```

Open these 3 URLs in your browser to verify the stack is healthy:
- **Grafana:** `http://localhost:3000` -> open **Explore** and verify all 3 datasources (**Prometheus**, **Jaeger**, **Loki**) are pre-configured!
- **Jaeger UI:** `http://localhost:16686`
- **Prometheus Targets:** `http://localhost:9090/targets` -> confirm `otel-collector:8889` is **UP**.

## 8. Official References

- [Grafana Loki - Native OTLP Ingestion Docs](https://grafana.com/docs/loki/latest/send-data/otel/)
- [Jaeger - OTLP Deployment & All-in-One Docs](https://www.jaegertracing.io/docs/latest/getting-started/)
- [Grafana - Provisioning Datasources & Trace-to-Logs](https://grafana.com/docs/grafana/latest/administration/provisioning/#data-sources)

---

## Mini Challenges

### Challenge 1: Why Does `otlphttp/loki` End With `/otlp` Instead of `/otlp/v1/logs`?
What happens in the OTel Collector logs if you set `endpoint: http://loki:3100/otlp/v1/logs` on the `otlphttp/loki` exporter?

<details>
<summary>Show solution</summary>

The `otlphttp` exporter automatically appends `/v1/logs` to the base `endpoint` for the logs pipeline! Writing `/otlp/v1/logs` causes the Collector to POST to `http://loki:3100/otlp/v1/logs/v1/logs`, which Loki rejects with **`404 Not Found`**.

</details>

### Challenge 2: Hardening Grafana Before Production
In local `docker-compose.yml`, we enabled `GF_AUTH_ANONYMOUS_ENABLED: "true"` for rapid learning. What changes are mandatory before deploying this stack to staging or production?

<details>
<summary>Show solution</summary>

Disable anonymous admin access (`GF_AUTH_ANONYMOUS_ENABLED: "false"`, `GF_AUTH_DISABLE_LOGIN_FORM: "false"`), inject `GF_SECURITY_ADMIN_USER` and `GF_SECURITY_ADMIN_PASSWORD` from a secret manager (or enable OAuth/OIDC SSO), enforce TLS across OTLP connections (`insecure: false`), and never expose ports `4317`, `3100`, or `9090` directly to the public internet!

</details>

---

**Previous part:** [Part 1 - Introduction to OpenTelemetry & the 3 Pillars of Observability](/en/blog/otel-go-01-pengenalan-observability-tiga-pilar-arsitektur) | **Next part:** [Part 3 - Go Clean Architecture Setup (Gin + GORM) & Bootstrapping the OpenTelemetry SDK](/en/blog/otel-go-03-setup-go-clean-architecture-gin-gorm-otel-sdk)
