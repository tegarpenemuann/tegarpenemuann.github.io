---
title: "Real-Time Observability: Built-in Web Dashboard, Docker Compose Prometheus + Grafana, and HTML Reports"
---

# Real-Time Observability: Built-in Web Dashboard, Docker Compose Prometheus + Grafana, and HTML Reports

Terminal summaries only print aggregate numbers after a run finishes. To diagnose real bottlenecks, you need **second-by-second time-series graphs**: at what exact second did `p(95)` spike? Did it happen when VUs crossed 80, or right when PostgreSQL CPU hit 100%? In this chapter we master all 3 levels of k6 observability!

## 1. Level 1 (Zero Setup!): Built-in k6 Web Dashboard + Auto HTML Report

One of the best built-in features in modern Grafana k6: simply enable **`K6_WEB_DASHBOARD=true`** with zero Prometheus or Grafana setup!

```bash
# Linux / macOS
K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_EXPORT=report.html k6 run script.js

# Windows PowerShell
$env:K6_WEB_DASHBOARD="true"; $env:K6_WEB_DASHBOARD_EXPORT="report.html"; k6 run script.js
```

As soon as k6 starts:
1. Open **`http://127.0.0.1:5665`** in your browser for live interactive charts of RPS, p95/p99 latency, error rate, and metric breakdowns!
2. Once the run completes, a standalone interactive **`report.html`** file is automatically saved, ready to share with QA, PMs, or attach to Pull Requests!

## 2. Level 2 (Production Standard): Docker Compose Stack with Prometheus + Grafana

To retain historical runs (**Before vs After Optimization** comparisons) and correlate k6 load metrics alongside container CPU/RAM and PostgreSQL metrics on one screen, spin up **Prometheus Remote Write + Grafana** via Docker Compose!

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

Notice the essential **`--web.enable-remote-write-receiver`** flag so k6 can stream metrics live to `http://localhost:9090/api/v1/write`:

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

### D. Launch the Stack & Stream k6 Metrics to Prometheus

1. Start Prometheus & Grafana:

```bash
docker compose -f observability/docker-compose.yml up -d
```

2. Run k6 with **`experimental-prometheus-rw`** (+ native histograms and `--tag testid=...` to isolate each run cleanly in Grafana!):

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

3. Open Grafana at **`http://localhost:3000`** (`admin` / `admin`) -> **Dashboards -> Import** -> import official k6 Prometheus dashboard ID **`19665`** (or build custom PromQL panels!).

### Essential PromQL Queries for Grafana k6 Panels

```text
# 1. Requests Per Second (RPS)
sum(rate(k6_http_reqs_total{testid="baseline-v1"}[15s]))

# 2. Error Rate (%)
sum(rate(k6_http_req_failed_total{testid="baseline-v1"}[15s]))
/
sum(rate(k6_http_reqs_total{testid="baseline-v1"}[15s])) * 100

# 3. Active Virtual Users
max(k6_vus{testid="baseline-v1"})

# 4. p95 Latency (with native histograms enabled)
histogram_quantile(0.95, sum(rate(k6_http_req_duration_seconds{testid="baseline-v1"}[30s])) by (le, endpoint))
```

## 3. Level 3: Automated Multi-Format Reports with `handleSummary()` (JSON + JUnit XML + Console)

At test completion, k6 invokes an optional **`handleSummary(data)`** hook so you can export structured reports simultaneously (including JUnit XML consumed natively by GitHub Actions, GitLab CI, and Jenkins!):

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

## Official Documentation References

- [k6 Built-in Web Dashboard & HTML Export](https://grafana.com/docs/k6/latest/results-output/web-dashboard/)
- [Prometheus Remote Write Output](https://grafana.com/docs/k6/latest/results-output/real-time/prometheus-remote-write/)
- [Custom Summary (`handleSummary`)](https://grafana.com/docs/k6/latest/results-output/end-of-test/custom-summary/)

## Challenges

### Challenge 1: Why Is `--tag testid=run-01` Crucial with Prometheus Remote Write?

What happens in Grafana if you run 5 consecutive load tests into Prometheus without passing `--tag testid=...`?

<details>
<summary>Show solution</summary>

Metrics from all 5 runs merge under identical label sets, making it hard to separate **Before Optimization** from **After Optimization**. Passing `--tag testid=before-index` and `--tag testid=after-index` lets you filter and compare builds accurately in Grafana.

</details>

### Challenge 2: Run Web Dashboard on Port `8088` and Export to `reports/load-report.html`

Write the CLI command (Bash or PowerShell) to run `load.test.js` with the Web Dashboard bound to port `8088` and exported automatically to `reports/load-report.html`.

<details>
<summary>Show solution</summary>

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

## Summary

- Use **`K6_WEB_DASHBOARD=true`** + `K6_WEB_DASHBOARD_EXPORT=report.html` for instant live charts and shareable HTML reports with zero setup.
- Use **Docker Compose Prometheus (`--web.enable-remote-write-receiver`) + Grafana** for historical trends and full-stack correlation with server/DB telemetry.
- Use **`handleSummary()`** to generate JSON and JUnit XML artifacts automatically.

Next: [Real-World End-to-End Practice: Load Testing a Production REST API (JWT Auth, Todo CRUD, Avatar Upload, & Bottleneck Analysis)](/en/blog/k6-dasar-09-studi-kasus-praktek-asli-rest-api).
