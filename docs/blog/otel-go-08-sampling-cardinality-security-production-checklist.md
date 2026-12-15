---
title: "OpenTelemetry di Produksi: Tail-Based Sampling, Anti High-Cardinality, PII Redaction, Alerting, & Checklist"
---

# OpenTelemetry di Produksi: Tail-Based Sampling, Anti High-Cardinality, PII Redaction, Alerting, & Checklist

Menjalankan OpenTelemetry di laptop dengan `AlwaysSample()` sangat mudah. Namun di produksi dengan 5.000 RPS, mengirim 100% trace tanpa filter akan membuat tagihan storage Jaeger/Tempo membengkak dan OTel Collector kehabisan RAM!

Di bagian penutup ini kita membahas **5 praktik wajib produksi** agar observability stack-mu hemat biaya, aman dari kebocoran data sensitif (PII), dan siap diandalkan saat insiden nyata.

## 1. Head Sampling vs Tail-Based Sampling (Simpan 100% Error & Slow Traces!)

- **Head Sampling (di Go SDK):** Keputusan "simpan atau buang" diambil **di awal request** sebelum kita tahu request itu bakal sukses cepat atau error `500`. Contoh: `sdktrace.ParentBased(sdktrace.TraceIDRatioBased(0.1))` hanya menyimpan 10% trafik (risiko: bug langka bisa terbuang!).
- **Tail-Based Sampling (di OpenTelemetry Collector):** Collector menunggu seluruh span 1 trace terkumpul selama beberapa detik (`decision_wait`), lalu memutuskan secara cerdas:
  - **Simpan 100%** trace yang memiliki status **Error (`ERROR`)**!
  - **Simpan 100%** trace yang lambat (**latensi > 1 detik**)!
  - **Simpan hanya 10%** untuk trace normal yang cepat & sukses!

Tambahkan processor `tail_sampling` di `otel-collector-config.yaml` (tersedia di `otel/opentelemetry-collector-contrib`):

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

## 2. Mengendalikan Cardinality (Aturan Emas Metrics vs Traces vs Logs)

Banyak insiden Prometheus/Loki tumbang bukan karena trafiknya besar, melainkan karena developer meletakkan **atribut ber-kardinalitas tak terbatas** (`user_id`, `order_id`, `email`, `request_id`, `ip_address`) di tempat yang salah!

| Sinyal | Boleh Taruh `user_id` / `order_id`? | Penjelasan |
|---|---|---|
| **Metrics (Prometheus Labels)** | **DILARANG KERAS!** | Setiap kombinasi label = 1 time-series baru di RAM. Batasi hanya label berjumlah tetap (`http.method`, `http.route`, `http.status_code`, `order.status`). |
| **Loki Stream Labels (`{...}`)** | **DILARANG KERAS!** | Hanya gunakan label ber-kardinalitas rendah (`service_name`, `deployment_environment`, `severity_text`). Taruh `order_id` & `trace_id` di **body log / Structured Metadata**! |
| **Traces (Span Attributes)** | **BOLEH & DIANJURKAN!** | Jaeger/Tempo dirancang menyimpan atribut unik seperti `order.id` atau `customer.id` pada tiap span agar mudah dicari saat investigasi! |

## 3. Redaksi Data Sensitif / PII di OpenTelemetry Collector (`attributes` & `transform`)

Jangan pernah membiarkan `password`, `authorization` header, nomor kartu kredit, atau token JWT bocor ke Jaeger maupun Loki! Selain memakai `tracing.WithoutQueryVariables()` di GORM, pasang lapisan pertahanan kedua di Collector untuk menghapus atau meng-hash atribut sensitif sebelum diekspor:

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

## 4. Memasang Alerting di Grafana Berdasarkan Sinyal RED

Jangan menunggu user komplain! Pasang minimal **3 Alert Rule** di **Grafana -> Alerting -> Alert rules** yang mengirim notifikasi ke Slack/Telegram/PagerDuty:
1. **High 5xx Error Rate:** Error rate `> 2%` selama `5 menit` berturut-turut.
2. **High p95 Latency:** Latensi p95 `> 1.0 detik` selama `5 menit` berturut-turut.
3. **Goroutine Leak / Service Down:** `up{job="otel-collector"} == 0` atau pertumbuhan `go_goroutines` naik terus tanpa turun.

## 5. Checklist Produksi OpenTelemetry di Go Clean Architecture

- **Propagator Aktif:** `otel.SetTextMapPropagator` memakai `TraceContext{}` + `Baggage{}`.
- **Context Mengalir Utuh:** Gin pakai `c.Request.Context()` -> Usecase terima `ctx` -> GORM selalu pakai `db.WithContext(ctx)` -> Outbound HTTP pakai `otelhttp.NewTransport`.
- **Logging Terkorelasi:** Semua log memakai `slog.*Context(ctx, ...)` agar `trace_id` & `span_id` otomatis terhubung dengan Loki & Jaeger.
- **Keamanan & Transport:** Aktifkan **TLS** (`WithTLSCredentials`) untuk koneksi OTLP di produksi (hapus `WithInsecure()`), matikan anonymous login Grafana, dan aktifkan `WithoutQueryVariables()` pada GORM untuk tabel sensitif.
- **Stabil & Hemat Biaya:** Pasang `memory_limiter` + `batch` + `tail_sampling` di Collector, simpan metrik hanya dengan label low-cardinality, serta selalu panggil `srv.Shutdown()` diikuti `tel.Shutdown()` saat kontainer berhenti!

## 6. Referensi Dokumentasi Resmi

- [OpenTelemetry - Sampling Concepts & Tail Sampling Processor](https://opentelemetry.io/docs/concepts/sampling/)
- [OpenTelemetry Collector - Security & PII Redaction Best Practices](https://opentelemetry.io/docs/collector/configuration/)
- [Grafana - Alerting Documentation](https://grafana.com/docs/grafana/latest/alerting/)

---

## Tantangan Mini

### Tantangan 1: Syarat Arsitektur Jika Menjalankan Tail-Based Sampling dengan 3 Replika OTel Collector
Jika kamu men-scale `otel-collector` menjadi 3 pod di Kubernetes dan menyalakan `tail_sampling`, mengapa kamu **tidak bisa** langsung membagi trafik secara *round-robin* ke 3 pod tersebut?

<details>
<summary>Lihat solusi</summary>

Untuk mengambil keputusan `tail_sampling`, **semua span yang memiliki `TraceID` sama harus mendarat di pod Collector yang sama**! Jika span dari 1 trace terpecah ke 3 pod berbeda secara round-robin, Collector tidak melihat gambaran utuh (misal span error mendarat di Pod B sedangkan root span di Pod A). Solusinya: pasang lapisan depan **Load Balancing Exporter (`loadbalancingexporter`)** yang merutekan span berdasarkan hash `traceID`!

</details>

### Tantangan 2: Mengecualikan Endpoint `/healthz` dan `/metrics` dari Tracing
Health check Kubernetes memanggil `GET /healthz` setiap 5 detik dan memenuhi 40% daftar trace di Jaeger. Bagaimana cara mengecualikan `/healthz` dari `otelgin.Middleware`?

<details>
<summary>Lihat solusi</summary>

Gunakan opsi **`otelgin.WithFilter(...)`** saat mendaftarkan middleware di Gin:

```go
r.Use(otelgin.Middleware(serviceName, otelgin.WithFilter(func(req *http.Request) bool {
	return req.URL.Path != "/healthz" && req.URL.Path != "/metrics"
})))
```

Dengan begitu `/healthz` tetap dilayani normal tanpa menyampahi Jaeger maupun memboroskan kuota trace!

</details>

---

**Bagian sebelumnya:** [Bagian 7 - Studi Kasus Order API Clean Architecture & Troubleshooting Live](/blog/otel-go-07-studi-kasus-order-api-clean-arch-full-instrumentation)

**Selamat!** Kamu sekarang sudah menguasai **Full Observability dengan OpenTelemetry, Go Clean Architecture (Gin + GORM), Docker Compose, Jaeger, Prometheus, Loki, & Grafana** dari nol sampai siap produksi!
