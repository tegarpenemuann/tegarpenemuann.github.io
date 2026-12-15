---
title: "Setup Observability Stack di Docker Compose: OTel Collector, Jaeger, Prometheus, Loki, Grafana, & PostgreSQL"
---

# Setup Observability Stack di Docker Compose: OTel Collector, Jaeger, Prometheus, Loki, Grafana, & PostgreSQL

Sebelum menulis satu baris kode Go pun, mari kita siapkan seluruh infrastruktur observability secara lokal memakai **Docker Compose**. Begitu perintah `docker compose up -d` selesai, kamu langsung punya pipeline **Traces + Metrics + Logs** lengkap dengan **Grafana auto-provisioned** (datasource & korelasi Trace-to-Logs otomatis aktif tanpa klik manual!).

## 1. Step 0: Cek Prasyarat Environment & Buat Struktur Folder Proyek

Sebelum mulai praktek, pastikan **Go 1.23+** dan **Docker Compose v2+** sudah terpasang di laptopmu:

```bash
go version
docker --version
docker compose version
```

Buat folder utama proyek `go-otel-clean-api` sekaligus seluruh subfolder infrastruktur observability:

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

Target struktur folder yang akan kita isi satu per satu di bagian ini:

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

## 2. Konfigurasi OpenTelemetry Collector (`deploy/otel/otel-collector-config.yaml`)

Perhatikan bahwa sejak **Loki 3.0**, Loki mendukung **native OTLP HTTP ingestion** di endpoint `/otlp` (exporter `otlphttp/loki` otomatis menambahkan `/v1/logs`, jadi jangan tulis `/v1/logs` dua kali!). Sementara **Jaeger** menerima OTLP gRPC secara native di port `4317`, dan **Prometheus** melakukan scrape dari exporter `prometheus` milik Collector di port `8889`.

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
  # 1. Kirim Traces ke Jaeger via OTLP gRPC native
  otlp/jaeger:
    endpoint: jaeger:4317
    tls:
      insecure: true

  # 2. Ekspos Metrics format Prometheus untuk di-scrape di :8889/metrics
  prometheus:
    endpoint: 0.0.0.0:8889
    resource_to_telemetry_conversion:
      enabled: true

  # 3. Kirim Logs ke Loki 3.x via Native OTLP HTTP (/otlp)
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

## 3. Konfigurasi Prometheus (`deploy/prometheus/prometheus.yml`)

```yaml
global:
  scrape_interval: 5s
  evaluation_interval: 5s

scrape_configs:
  - job_name: "otel-collector"
    static_configs:
      - targets: ["otel-collector:8889"]
```

## 4. Konfigurasi Grafana Loki 3.x (`deploy/loki/loki-config.yaml`)

Kunci wajib agar Loki 3.x menerima log OTLP beserta `trace_id` & `span_id` adalah **`allow_structured_metadata: true`** dan schema `v13` + `tsdb`!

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

## 5. Auto-Provisioning Grafana Datasources (`deploy/grafana/provisioning/datasources/datasources.yaml`)

Inilah bagian yang membuat Grafana terasa magis: kita langsung menghubungkan **Jaeger <-> Loki** dan **Prometheus -> Jaeger (Exemplars)** lewat konfigurasi YAML!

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
          urlDisplayLabel: "Lihat Trace di Jaeger"
```

## 6. File `docker-compose.yml` Lengkap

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

## 7. Jalankan & Verifikasi Semua UI!

```bash
docker compose up -d
docker compose ps
```

Buka 3 halaman ini di browser untuk memastikan stack sehat 100%:
- **Grafana:** `http://localhost:3000` -> masuk ke menu **Explore** dan pastikan 3 datasource (**Prometheus**, **Jaeger**, **Loki**) sudah muncul otomatis!
- **Jaeger UI:** `http://localhost:16686`
- **Prometheus Targets:** `http://localhost:9090/targets` -> pastikan target `otel-collector:8889` berstatus **UP**.

## 8. Referensi Dokumentasi Resmi

- [Grafana Loki - Native OTLP Ingestion Docs](https://grafana.com/docs/loki/latest/send-data/otel/)
- [Jaeger - OTLP Deployment & All-in-One Docs](https://www.jaegertracing.io/docs/latest/getting-started/)
- [Grafana - Provisioning Datasources & Trace-to-Logs](https://grafana.com/docs/grafana/latest/administration/provisioning/#data-sources)

---

## Tantangan Mini

### Tantangan 1: Kenapa Endpoint `otlphttp/loki` Diakhiri `/otlp` dan Bukan `/otlp/v1/logs`?
Apa yang akan terjadi di log OTel Collector jika kamu menulis `endpoint: http://loki:3100/otlp/v1/logs` pada exporter `otlphttp/loki`?

<details>
<summary>Lihat solusi</summary>

Exporter `otlphttp` secara otomatis menambahkan suffix `/v1/logs` ke URL `endpoint` untuk pipeline logs! Jika kamu menulis `/otlp/v1/logs`, Collector akan mengirim request ke `http://loki:3100/otlp/v1/logs/v1/logs` dan ditolak Loki dengan error **`404 Not Found`**.

</details>

### Tantangan 2: Keamanan Grafana di Produksi
Di `docker-compose.yml` lokal kita menyalakan `GF_AUTH_ANONYMOUS_ENABLED: "true"` agar cepat belajar. Perubahan apa yang wajib dilakukan sebelum stack ini dijalankan di staging/produksi?

<details>
<summary>Lihat solusi</summary>

Matikan anonymous admin (`GF_AUTH_ANONYMOUS_ENABLED: "false"`, `GF_AUTH_DISABLE_LOGIN_FORM: "false"`), atur `GF_SECURITY_ADMIN_USER` dan `GF_SECURITY_ADMIN_PASSWORD` dari secret manager (atau hubungkan ke OAuth/OIDC SSO), aktifkan TLS di semua endpoint OTLP (`insecure: false`), dan jangan ekspos port `4317`, `3100`, atau `9090` langsung ke internet publik!

</details>

---

**Bagian sebelumnya:** [Bagian 1 - Pengenalan OpenTelemetry & 3 Pilar Observability](/blog/otel-go-01-pengenalan-observability-tiga-pilar-arsitektur) | **Bagian berikutnya:** [Bagian 3 - Setup Proyek Go Clean Architecture (Gin + GORM) & Bootstrap OpenTelemetry SDK](/blog/otel-go-03-setup-go-clean-architecture-gin-gorm-otel-sdk)
