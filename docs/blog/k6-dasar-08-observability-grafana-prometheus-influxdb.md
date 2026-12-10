---
title: "Real-Time Observability: Web Dashboard Bawaan, Docker Compose Prometheus + Grafana, dan HTML Report"
---

# Real-Time Observability: Web Dashboard Bawaan, Docker Compose Prometheus + Grafana, dan HTML Report

Output tabel ringkasan di terminal hanya menampilkan angka akhir setelah tes selesai. Padahal, untuk mendiagnosis bottleneck sungguhan, kamu perlu melihat **grafik time-series detik demi detik**: kapan tepat latency p95 mulai menanjak? Apakah bertepatan dengan naiknya jumlah VU ke 80, atau ketika CPU database menyentuh 100%? Di bagian ini kita menguasai 3 level observability di k6!

## 1. Level 1 (Zero Setup!): Web Dashboard Bawaan k6 + Auto Export HTML Report

Fitur favorit di Grafana k6 modern: cukup aktifkan **`K6_WEB_DASHBOARD=true`** tanpa menginstal Prometheus atau Grafana apa pun!

```bash
# Linux / macOS
K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_EXPORT=report.html k6 run script.js

# Windows PowerShell
$env:K6_WEB_DASHBOARD="true"; $env:K6_WEB_DASHBOARD_EXPORT="report.html"; k6 run script.js
```

Begitu perintah berjalan:
1. Buka **`http://127.0.0.1:5665`** di browser -> kamu langsung mendapat grafik live real-time untuk RPS, p95/p99 latency, error rate, dan rincian tiap metrik!
2. Setelah tes selesai, file **`report.html`** (standalone interaktif lengkap dengan grafik!) otomatis tersimpan dan siap dibagikan ke tim QA, Product Manager, atau dilampirkan di laporan PR!

## 2. Level 2 (Standar Produksi): Docker Compose Stack Prometheus + Grafana

Untuk menyimpan histori antar-run (membandingkan hasil **Before vs After Optimization**) dan menggabungkan metrik k6 dengan metrik CPU/RAM/PostgreSQL di satu layar, jalankan stack **Prometheus Remote Write + Grafana** lewat Docker Compose!

### A. `observability/prometheus.yml`

```yaml
global:
  scrape_interval: 5s

scrape_configs:
  - job_name: 'prometheus'
    static_configs:
      - targets: ['localhost:9090']
```

### B. `observability/grafana-datasources.yml`

```yaml
apiVersion: 1
datasources:
  - name: Prometheus
    type: prometheus
    access: proxy
    url: http://prometheus:9090
    isDefault: true
```

### C. `observability/docker-compose.yml`

Perhatikan flag krusial **`--web.enable-remote-write-receiver`** pada Prometheus agar k6 bisa langsung mendorong metrik real-time ke `http://localhost:9090/api/v1/write`:

```yaml
services:
  prometheus:
    image: prom/prometheus:v2.54.1
    container_name: k6-prometheus
    command:
      - --config.file=/etc/prometheus/prometheus.yml
      - --web.enable-remote-write-receiver
      - --enable-feature=native-histograms
    ports:
      - "9090:9090"
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml:ro

  grafana:
    image: grafana/grafana:11.2.0
    container_name: k6-grafana
    ports:
      - "3000:3000"
    environment:
      - GF_SECURITY_ADMIN_USER=admin
      - GF_SECURITY_ADMIN_PASSWORD=admin
    volumes:
      - ./grafana-datasources.yml:/etc/grafana/provisioning/datasources/datasources.yml:ro
    depends_on:
      - prometheus
```

### D. Jalankan Stack & Kirim Metrik k6 ke Prometheus

1. Nyalakan Prometheus & Grafana:

```bash
docker compose -f observability/docker-compose.yml up -d
```

2. Jalankan k6 dengan output **`experimental-prometheus-rw`** (+ native histograms & tag `testid` supaya tiap run mudah difilter di Grafana!):

```bash
# Linux / macOS
K6_PROMETHEUS_RW_SERVER_URL=http://localhost:9090/api/v1/write \
K6_PROMETHEUS_RW_TREND_AS_NATIVE_HISTOGRAM=true \
k6 run -o experimental-prometheus-rw --tag testid=baseline-v1 script.js

# Windows PowerShell
$env:K6_PROMETHEUS_RW_SERVER_URL="http://localhost:9090/api/v1/write"
$env:K6_PROMETHEUS_RW_TREND_AS_NATIVE_HISTOGRAM="true"
k6 run -o experimental-prometheus-rw --tag testid=baseline-v1 script.js
```

3. Buka Grafana di **`http://localhost:3000`** (`admin` / `admin`) -> **Dashboards -> Import** -> masukkan ID dashboard resmi k6 Prometheus **`19665`** (atau buat panel PromQL sendiri!).

### Query PromQL Favorit untuk Dashboard k6 di Grafana

```text
# 1. Requests Per Second (RPS)
sum(rate(k6_http_reqs_total{testid="baseline-v1"}[15s]))

# 2. Error Rate (%)
sum(rate(k6_http_req_failed_total{testid="baseline-v1"}[15s]))
/
sum(rate(k6_http_reqs_total{testid="baseline-v1"}[15s])) * 100

# 3. Active Virtual Users
max(k6_vus{testid="baseline-v1"})

# 4. p95 Latency (jika menggunakan native histogram)
histogram_quantile(0.95, sum(rate(k6_http_req_duration_seconds{testid="baseline-v1"}[30s])) by (le, endpoint))
```

## 3. Level 3: Custom Report Otomatis dengan `handleSummary()` (JSON + JUnit XML + Console)

Di akhir setiap eksekusi, k6 memanggil fungsi opsional **`handleSummary(data)`** sehingga kamu bisa menyimpan ringkasan ke banyak format sekaligus (termasuk JUnit XML untuk dibaca oleh GitHub Actions / GitLab CI / Jenkins!):

```javascript
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.4/index.js';
import { jUnit } from 'https://jslib.k6.io/k6-summary/0.0.4/index.js';

export function handleSummary(data) {
  return {
    stdout: textSummary(data, { indent: ' ', enableColors: true }),
    'reports/summary.json': JSON.stringify(data, null, 2),
    'reports/junit.xml': jUnit(data),
  };
}
```

## Referensi Dokumentasi Resmi

- [k6 Built-in Web Dashboard & HTML Export](https://grafana.com/docs/k6/latest/results-output/web-dashboard/)
- [Prometheus Remote Write Output](https://grafana.com/docs/k6/latest/results-output/real-time/prometheus-remote-write/)
- [Custom Summary (`handleSummary`)](https://grafana.com/docs/k6/latest/results-output/end-of-test/custom-summary/)

## Challenge

### Challenge 1: Kenapa Tag `--tag testid=run-01` Sangat Penting Saat Memakai Prometheus Remote Write?

Apa yang terjadi di dashboard Grafana jika kamu menjalankan 5 kali load test berturut-turut ke Prometheus tanpa menambahkan `--tag testid=...`?

<details>
<summary>Lihat solusi</summary>

Semua metrik dari ke-5 pengujian akan tercampur di bawah label yang sama sehingga kamu kesulitan memisahkan grafik **Before Optimization** vs **After Optimization** secara bersih. Dengan `--tag testid=before-index` dan `--tag testid=after-index`, kamu bisa memfilter dan membandingkan performa dua versi kode secara akurat di Grafana.

</details>

### Challenge 2: Aktifkan Web Dashboard di Port `8088` dan Export Report ke `reports/load-report.html`

Tuliskan perintah CLI (PowerShell atau Bash) untuk menjalankan `load.test.js` dengan Web Dashboard aktif pada port `8088` dan otomatis menyimpan report HTML ke `reports/load-report.html`.

<details>
<summary>Lihat solusi</summary>

```bash
# Bash
K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_PORT=8088 K6_WEB_DASHBOARD_EXPORT=reports/load-report.html k6 run load.test.js
```

```powershell
# Windows PowerShell
$env:K6_WEB_DASHBOARD="true"
$env:K6_WEB_DASHBOARD_PORT="8088"
$env:K6_WEB_DASHBOARD_EXPORT="reports/load-report.html"
k6 run load.test.js
```

</details>

## Ringkasan

- Gunakan **`K6_WEB_DASHBOARD=true`** + `K6_WEB_DASHBOARD_EXPORT=report.html` untuk live chart & HTML report instan tanpa setup infrastruktur.
- Gunakan **Docker Compose Prometheus (`--web.enable-remote-write-receiver`) + Grafana** untuk histori jangka panjang dan korelasi dengan metrik server/DB.
- Gunakan **`handleSummary()`** untuk menghasilkan JSON dan JUnit XML otomatis bagi kebutuhan audit & CI/CD.

Lanjut ke [Praktek Asli End-to-End: Load Testing REST API Nyata (Auth JWT, CRUD Todo, Upload Avatar, & Analisis Bottleneck)](/blog/k6-dasar-09-studi-kasus-praktek-asli-rest-api).
