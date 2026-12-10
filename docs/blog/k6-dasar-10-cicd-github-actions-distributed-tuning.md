---
title: "CI/CD Regression Gate (GitHub Actions), Distributed Execution (k6 Operator Kubernetes), & Troubleshooting Produksi"
---

# CI/CD Regression Gate (GitHub Actions), Distributed Execution (k6 Operator Kubernetes), & Troubleshooting Produksi

Load testing yang hanya dijalankan manual setahun sekali sebelum peluncuran besar akan selalu kecolongan regresi performa dari commit baru minggu depan. Di bagian terakhir ini kita menutup seluruh perjalanan k6 hingga level produksi: **otomatisasi di GitHub Actions**, **tuning load generator untuk ribuan VU**, **ekstensi xk6 (SQL/Kafka/Redis)**, dan **distributed load testing dengan k6 Operator di Kubernetes**.

## 1. Automated Performance Regression Gate di GitHub Actions

Setiap kali ada Pull Request atau merge ke `main`, GitHub Actions dapat menjalankan smoke/load test terhadap staging (atau service container ephemeral) dan **otomatis menolak PR (red build)** apabila k6 mengembalikan exit code `99` karena threshold `p(95)` atau error rate jebol!

Buat file `.github/workflows/k6-performance.yml`:

```yaml
name: k6 Performance Gate

on:
  pull_request:
    branches: [main]
  workflow_dispatch:
    inputs:
      profile:
        description: 'Profil test (smoke | load | stress)'
        required: true
        default: 'smoke'

jobs:
  k6-load-test:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Grafana k6
        uses: grafana/setup-k6-action@v1

      - name: Run k6 Performance Test & Generate HTML Report
        env:
          BASE_URL: ${{ secrets.STAGING_BASE_URL }}
          K6_WEB_DASHBOARD: "true"
          K6_WEB_DASHBOARD_EXPORT: "reports/k6-report.html"
        run: |
          mkdir -p reports
          k6 run -e PROFILE=${{ inputs.profile || 'smoke' }} loadtests/src/tests/e2e-load.test.js

      - name: Upload HTML Report & Summary Artifact
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: k6-performance-report
          path: reports/
```

Perhatikan **`if: always()`** pada step upload artifact: walaupun test gagal (exit code 99), file `reports/k6-report.html` tetap diunggah sehingga developer bisa langsung mengunduh dan melihat endpoint mana yang melambat!

## 2. Tuning Load Generator Saat Menembak Ribuan VU / RPS

Saat beban uji melewati 1.000+ VU atau 5.000+ RPS, **mesin pengirim (load generator k6) sendiri bisa menjadi bottleneck!** Gunakan teknik tuning ini:

### A. Aktifkan `discardResponseBodies: true`
Secara default k6 menyimpan seluruh body respon di RAM agar bisa dicek. Jika 90% request tidak perlu membaca body JSON-nya, aktifkan opsi global ini untuk memangkas konsumsi RAM hingga **70%**:

```javascript
export const options = {
  discardResponseBodies: true, // hemat RAM drastis!
};

export default function () {
  // Jika 1 endpoint spesifik TETAP butuh baca JSON body, override per-request:
  const loginRes = http.post(url, payload, {
    responseType: 'text',
  });
}
```

### B. Tuning OS Linux (File Descriptors & Ephemeral Ports)
Di Linux, batas default open file descriptor (`ulimit -n`) sering hanya `1024`, padahal setiap koneksi TCP memakan 1 file descriptor! Naikkan sebelum menjalankan tes besar:

```bash
# Naikkan batas open files untuk sesi shell saat ini
ulimit -n 250000

# Perlebar rentang ephemeral port TCP (perlu sudo)
sudo sysctl -w net.ipv4.ip_local_port_range="1024 65535"
sudo sysctl -w net.ipv4.tcp_tw_reuse=1
```

### C. Kurangi Noise Metrik / CPU dengan `noConnectionReuse` & `summaryTrendStats`
- **Biarkan `noConnectionReuse: false`** (default) untuk mensimulasikan browser/HTTP Keep-Alive normal; set `true` hanya jika memang ingin menyiksa TLS handshake baru tiap request.
- Tambahkan `p(99)` dan `p(99.9)` ke output ringkasan CLI dengan `summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max']`.

## 3. Memperluas Kemampuan k6 dengan Ekstensi `xk6`

Ingin langsung menguji throughput **PostgreSQL**, **Redis**, atau **Apache Kafka** tanpa lewat HTTP API? Komunitas & Grafana menyediakan **`xk6`** untuk meng-compile binary k6 kustom dengan ekstensi Go:

```bash
# Install builder xk6 (butuh Go terpasang)
go install go.k6.io/xk6/cmd/xk6@latest

# Build binary k6 kustom dengan dukungan SQL (Postgres) & Kafka & Redis!
xk6 build --with github.com/grafana/xk6-sql --with github.com/grafana/xk6-sql-driver-postgres --with github.com/mostafa/xk6-kafka
```

Setelah selesai, kamu mendapatkan binary `./k6` lokal yang bisa langsung meng-import `k6/x/sql` atau `k6/x/kafka` di dalam script JavaScript!

## 4. Distributed Load Testing di Kubernetes dengan `k6 Operator`

Ketika 1 mesin load generator sudah mencapai batas CPU/network (~10.000+ RPS), skalakan k6 secara horizontal ke banyak pod menggunakan **Grafana k6 Operator** di cluster Kubernetes!

1. Pasang script test ke dalam `ConfigMap`:

```bash
kubectl create configmap k6-e2e-script --from-file=e2e-load.test.js=loadtests/src/tests/e2e-load.test.js
```

2. Buat manifest CRD **`TestRun`** (`k6-distributed-run.yaml`) dengan `parallelism: 4` (k6 Operator otomatis membagi beban kerja secara merata ke **4 pod runner paralel**!):

```yaml
apiVersion: k6.io/v1alpha1
kind: TestRun
metadata:
  name: api-stress-distributed
spec:
  parallelism: 4
  script:
    configMap:
      name: k6-e2e-script
      file: e2e-load.test.js
  arguments: -o experimental-prometheus-rw --tag testid=k8s-stress-01
  runner:
    env:
      - name: BASE_URL
        value: "http://todo-api-service.staging.svc.cluster.local:8080"
      - name: K6_PROMETHEUS_RW_SERVER_URL
        value: "http://prometheus-operated.monitoring.svc:9090/api/v1/write"
    resources:
      limits:
        cpu: "2"
        memory: "2Gi"
```

Terapkan ke cluster:

```bash
kubectl apply -f k6-distributed-run.yaml
kubectl get testruns
```

Semua 4 pod runner otomatis mendorong metriknya ke Prometheus yang sama sehingga Grafana menampilkan total agregat RPS dan persentil gabungan secara real-time!

## 5. Checklist Produksi & Anti-Blunder Performance Engineer

- **Jangan pernah menembak production** tanpa izin tertulis, maintenance window, dan koordinasi tim SRE/on-call! Gunakan environment **Staging** yang topologinya setara produksi.
- **Pantau juga sisi Load Generator** (CPU/RAM/Network k6): jika CPU mesin k6 menyentuh 95%, angka latency yang tercatat sudah tidak valid!
- **Matikan pihak ketiga saat load test** (atau ganti dengan stub/sandbox): jangan sampai 50.000 request test mengirim 50.000 SMS OTP atau men-charge kartu kredit asli di payment gateway!
- **Warm-up sebelum mengukur**: JVM, JIT, connection pool, dan autoscaler butuh 30-60 detik pemanasan agar angka baseline tidak bias oleh cold start.
- **Simpan baseline & artifact report** di setiap rilis besar untuk mendeteksi degradasi performa sedini mungkin.

## Referensi Dokumentasi Resmi

- [k6 GitHub Actions Integration](https://grafana.com/docs/k6/latest/testing-guides/automated-performance-testing/github-actions/)
- [Running Large Tests & OS Fine-Tuning](https://grafana.com/docs/k6/latest/testing-guides/running-large-tests/)
- [Extending k6 with `xk6`](https://grafana.com/docs/k6/latest/extensions/)
- [Running Distributed Tests with k6 Operator on Kubernetes](https://grafana.com/docs/k6/latest/set-up/set-up-distributed-k6/)

## Challenge

### Challenge 1: Kenapa Step `Upload Artifact` di GitHub Actions Wajib Memakai `if: always()`?

Apa yang terjadi jika kamu tidak menuliskan `if: always()` pada step `actions/upload-artifact@v4` ketika threshold k6 gagal (exit code `99`)?

<details>
<summary>Lihat solusi</summary>

Secara default, GitHub Actions langsung melewati seluruh step berikutnya begitu step sebelumnya gagal (non-zero exit code). Akibatnya, justru pada saat test gagal (ketika tim paling membutuhkan file `k6-report.html` untuk investigasi!), report tersebut tidak pernah diunggah. Menambahkan `if: always()` memastikan report selalu tersedia baik saat test lulus maupun gagal.

</details>

### Challenge 2: Identifikasi Kapan Kamu Butuh `discardResponseBodies: true`

Kamu menjalankan Stress Test 1.500 VU terhadap endpoint yang mengembalikan katalog JSON berukuran `500 KB`, dan mesin k6 tiba-tiba mengalami Out-Of-Memory (OOM Killed). Perubahan apa yang paling cepat menyelamatkan RAM?

<details>
<summary>Lihat solusi</summary>

Set **`discardResponseBodies: true`** di dalam `export const options`! Tanpa opsi ini, 1.500 VU menyimpan ratusan megabyte sampai gigabyte string JSON di heap secara bersamaan. Untuk endpoint tertentu (misal `POST /auth/login`) yang memang perlu membaca token dari body, cukup tambahkan `{ responseType: 'text' }` pada request tersebut saja.

</details>

## Ringkasan Seri Belajar Grafana k6

Selamat! Kamu telah menuntaskan seluruh 10 bagian **Belajar Grafana k6 Zero to Hero hingga Praktek Asli**:
- **Fondasi & Scripting**: Arsitektur Go+Sobek, 4 fase Lifecycle, HTTP/Multipart/Batch, `check()`, `thresholds`, dan `SharedArray` + `k6/execution`.
- **Workload Modeling & Protokol**: Open vs Closed Model (`ramping-arrival-rate`), 6 tipe tes, Multi-Scenario paralel, Custom Metrics, anti-High Cardinality `http.url`, Auth JWT/HttpOnly Cookie, WebSocket, gRPC, dan Hybrid Browser Testing (`k6/browser` + Core Web Vitals).
- **Observability & Produksi**: Web Dashboard + HTML Report, Prometheus Remote Write + Grafana Docker, praktek asli E2E + diagnosis bottleneck Before vs After, CI/CD GitHub Actions, `xk6`, serta distributed execution dengan k6 Operator di Kubernetes.

Kembali ke [Daftar Artikel Blog](/blog/).
