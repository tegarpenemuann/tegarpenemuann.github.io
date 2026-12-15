---
title: "Pengenalan OpenTelemetry & 3 Pilar Observability (Traces, Metrics, Logs) untuk Backend Go"
---

# Pengenalan OpenTelemetry & 3 Pilar Observability (Traces, Metrics, Logs) untuk Backend Go

Bayangkan API Go milikmu tiba-tiba melambat dari `40ms` menjadi `4,5 detik` di jam sibuk, atau sebagian kecil request `POST /api/v1/orders` mengembalikan error `500`. Tanpa **Observability**, kamu terpaksa menebak-nebak sambil mengais ribuan baris log teks di server.

Di seri **8 bagian step-by-step** ini, kita akan membangun sistem **Full Observability (Traces, Logs, & Metrics)** kelas produksi menggunakan **[OpenTelemetry (OTel)](https://opentelemetry.io/)**, **Go Clean Architecture (Gin + GORM + PostgreSQL)**, dan **Docker Compose** lengkap dengan **OpenTelemetry Collector**, **Jaeger**, **Prometheus**, **Grafana Loki**, dan **Grafana**!

## 1. Monitoring vs Observability: Apa Bedanya?

- **Monitoring** menjawab pertanyaan yang sudah kita duga sebelumnya (*known unknowns*): *"Apakah CPU di atas 80%?"*, *"Apakah server HTTP down?"*.
- **Observability** memungkinkan kita menginvestigasi masalah baru yang belum pernah terbayang sebelumnya (*unknown unknowns*) cukup dari sinyal telemetri yang dipancarkan aplikasi tanpa harus deploy kode tambahan: *"Kenapa hanya user dari region tertentu yang query SQL-nya timeout saat checkout?"*.

## 2. Tiga Pilar Observability + Kekuatan Korelasi (`trace_id`)

| Pilar | Pertanyaan yang Dijawab | Backend di Seri Ini | Contoh di Go (Gin + GORM) |
|---|---|---|---|
| **Metrics** | *"Seberapa sering & seberapa lambat? Apakah sedang ada lonjakan error?"* | **Prometheus** + **Grafana** | RPS, p95 latency, error rate `5xx`, jumlah goroutine, order per menit |
| **Traces** | *"Di titik mana persisnya 1 request menghabiskan waktu 4,5 detik?"* | **Jaeger** + **Grafana** | Waterfall: `HTTP POST /orders` -> `Usecase.CreateOrder` -> `SQL INSERT` -> `HTTP Payment` |
| **Logs** | *"Apa konteks detail, payload error, atau alasan bisnis saat kegagalan terjadi?"* | **Grafana Loki** + **Grafana** | JSON `slog` terstruktur berisi `trace_id`, `span_id`, `order_id`, & pesan error |

Kunci sejati observability modern bukanlah sekadar mengumpulkan ketiganya secara terpisah, melainkan **Signal Correlation** (saling terhubung lewat `trace_id` & `span_id`):
1. Lihat lonjakan grafik latensi p99 di **Grafana (Metrics)**.
2. Klik titik lonjakan (*Exemplar*) -> langsung lompat ke waterfall **Trace di Jaeger** untuk melihat query SQL GORM mana yang lambat.
3. Klik tombol **Logs for this span** -> langsung lihat baris log terstruktur di **Loki** yang memiliki `trace_id` persis sama!

## 3. Kenapa Harus OpenTelemetry (`opentelemetry.io`)?

Sebelum OpenTelemetry, jika kamu menginstrumentasi kode Go memakai SDK proprietary milik Datadog, New Relic, atau Jaeger lama, lalu suatu hari perusahaan ingin pindah backend, kamu harus menulis ulang ribuan baris kode!

**OpenTelemetry (CNCF Graduated/Incubating Standard)** memecahkan masalah *vendor lock-in* tersebut lewat 3 hal:
1. **Satu API & SDK standar di Go** (`go.opentelemetry.io/otel`) untuk Traces, Metrics, dan Logs sekaligus.
2. **Satu protokol wire standar: OTLP (OpenTelemetry Protocol)** lewat gRPC (`:4317`) atau HTTP (`:4318`).
3. **OpenTelemetry Collector:** Agen perantara yang menerima OTLP dari aplikasi Go, memprosesnya (batching, redaksi PII, sampling), lalu mengirimnya ke backend mana pun (**Jaeger, Prometheus, Loki, Tempo, Datadog, dll.**) hanya dengan mengubah file YAML tanpa menyentuh kode Go!

## 4. Arsitektur End-to-End yang Akan Kita Bangun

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

## 5. Kamus 5 Konsep Inti OpenTelemetry yang Wajib Dipahami

1. **Resource:** Identitas tetap dari service yang mengirim telemetri (`service.name="order-api"`, `service.version="1.0.0"`, `deployment.environment="local"`).
2. **Trace & Span:** Satu perjalanan request dari awal sampai selesai disebut **Trace** (memiliki 1 `TraceID` unik 16-byte). Di dalamnya terdapat pohon unit kerja bernama **Span** (setiap span punya `SpanID`, `ParentSpanID`, waktu mulai/selesai, **Attributes**, **Events**, dan **Status**).
3. **Context Propagation (`W3C Trace Context`):** Di Go, konteks span mengalir lewat **`context.Context`** (`c.Request.Context()` -> Usecase -> `db.WithContext(ctx)`). Saat memanggil microservice lain lewat HTTP, OTel menyuntikkan header standar **`traceparent`** agar trace bersambung lintas server!
4. **Providers & Exporters:** Aplikasi Go mendaftarkan 3 provider global (`TracerProvider`, `MeterProvider`, `LoggerProvider`) yang masing-masing mengekspor sinyal melalui OTLP Exporter secara asinkron (batch).
5. **Semantic Conventions (`semconv`):** Penamaan atribut standar lintas bahasa (`http.request.method`, `db.system`, `service.name`) agar dashboard Grafana & Jaeger langsung mengenali data kita otomatis.

## 6. Referensi Dokumentasi Resmi

- [OpenTelemetry Official Documentation - Concepts & Signals](https://opentelemetry.io/docs/concepts/signals/)
- [OpenTelemetry Go SDK - Getting Started](https://opentelemetry.io/docs/languages/go/getting-started/)
- [OpenTelemetry Collector Architecture](https://opentelemetry.io/docs/collector/)

---

## Tantangan Mini

### Tantangan 1: Kenapa Aplikasi Go Mengirim ke OpenTelemetry Collector, Bukan Langsung ke Jaeger, Prometheus, dan Loki?
Sebutkan 3 keuntungan utama menaruh **OpenTelemetry Collector** di antara aplikasi Go dan backend observability!

<details>
<summary>Lihat solusi</summary>

1. **Decoupling (Bebas Vendor Lock-In):** Aplikasi Go hanya perlu tahu 1 alamat OTLP (`otel-collector:4317`). Pindah dari Jaeger ke Grafana Tempo atau menambah exporter kedua cukup ubah YAML Collector tanpa build ulang binary Go.
2. **Beban Aplikasi Lebih Ringan:** Tugas berat seperti *batching*, *compression*, *retry*, *tail-based sampling*, dan *PII redaction* dilakukan oleh Collector, bukan memakan CPU/RAM service utama.
3. **Satu Pintu untuk 3 Sinyal:** Traces, Metrics, dan Logs mengalir lewat satu pipeline terkelola dengan batas memori (`memory_limiter`) yang aman.

</details>

### Tantangan 2: Apa yang Terjadi Jika Kamu Lupa Meneruskan `ctx` di Go Clean Architecture?
Misal di Gin Handler kamu mengambil `ctx := c.Request.Context()`, tetapi saat memanggil Repository GORM kamu menulis `db.Find(&orders)` (tanpa `.WithContext(ctx)`). Apa efeknya di Jaeger UI?

<details>
<summary>Lihat solusi</summary>

Span SQL GORM **terputus dari induk HTTP request-nya**! GORM akan melihat `context.Background()` yang kosong sehingga membuat *orphan trace* baru dengan `TraceID` berbeda (atau tidak tercatat di dalam trace HTTP tersebut), membuat waterfall request di Jaeger kehilangan detail query database-nya.

</details>

---

**Bagian berikutnya:** [Bagian 2 - Setup Full Observability Stack di Docker Compose: OTel Collector, Jaeger, Prometheus, Loki, Grafana, & PostgreSQL](/blog/otel-go-02-docker-compose-collector-jaeger-prometheus-loki-grafana)
