---
title: "CI/CD Regression Gate (GitHub Actions), Distributed Execution (k6 Operator Kubernetes), & Production Troubleshooting"
---

# CI/CD Regression Gate (GitHub Actions), Distributed Execution (k6 Operator Kubernetes), & Production Troubleshooting

Load testing run manually once a year before a big launch will never catch a performance regression introduced by next Tuesday's commit. In this final chapter we take k6 all the way to production operations: **automated CI/CD regression gates in GitHub Actions**, **load generator tuning for thousands of VUs**, **`xk6` custom extensions (SQL/Kafka/Redis)**, and **distributed execution with k6 Operator on Kubernetes**.

## 1. Automated Performance Regression Gate in GitHub Actions

On every Pull Request or merge to `main`, GitHub Actions can execute a smoke/load suite against staging and **automatically fail the PR** whenever k6 exits with code `99` on a breached `p(95)` or error-rate threshold!

Create `.github/workflows/k6-performance.yml`:

```yaml
name: k6 Performance Gate

on:
  pull_request:
    branches: [main]
  workflow_dispatch:
    inputs:
      profile:
        description: 'Test profile (smoke | load | stress)'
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

Notice **`if: always()`** on the artifact upload step: even when k6 fails the build (exit code 99), `reports/k6-report.html` is still uploaded so engineers can immediately inspect which endpoint regressed!

## 2. Tuning the Load Generator for Thousands of VUs / RPS

Past 1,000+ VUs or 5,000+ RPS, **your k6 load generator itself can become the bottleneck!** Apply these tuning techniques:

### A. Enable `discardResponseBodies: true`
By default, k6 buffers every response body in RAM. If 90% of requests do not inspect body content, enable this global flag to slash RAM usage by up to **70%**:

```javascript
export const options = {
  discardResponseBodies: true, // huge RAM savings!
};

export default function () {
  // Override per-request when a specific call DOES need to parse JSON:
  const loginRes = http.post(url, payload, {
    responseType: 'text',
  });
}
```

### B. Linux OS Tuning (File Descriptors & Ephemeral Ports)
Linux often defaults open file descriptors (`ulimit -n`) to `1024`, yet every TCP socket consumes a file descriptor! Raise limits before heavy runs:

```bash
# Increase open file limit for current shell
ulimit -n 250000

# Expand ephemeral TCP port range (requires sudo)
sudo sysctl -w net.ipv4.ip_local_port_range="1024 65535"
sudo sysctl -w net.ipv4.tcp_tw_reuse=1
```

### C. Connection Reuse & Tail Percentiles
- **Keep `noConnectionReuse: false`** (default) to model normal HTTP Keep-Alive clients; set `true` only when deliberately stressing fresh TLS handshakes.
- Add `p(99)` and `p(99.9)` to CLI output via `summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max']`.

## 3. Extending k6 Beyond HTTP with `xk6`

Want to benchmark **PostgreSQL**, **Redis**, or **Apache Kafka** directly without going through HTTP? Use **`xk6`** to compile a custom k6 binary bundling Go extensions:

```bash
# Install xk6 builder (requires Go)
go install go.k6.io/xk6/cmd/xk6@latest

# Build a custom k6 binary with Postgres SQL + Kafka support!
xk6 build --with github.com/grafana/xk6-sql --with github.com/grafana/xk6-sql-driver-postgres --with github.com/mostafa/xk6-kafka
```

The generated `./k6` binary lets your JavaScript scripts import `k6/x/sql` or `k6/x/kafka` natively!

## 4. Distributed Load Testing on Kubernetes with `k6 Operator`

When a single load generator maxes out its CPU or NIC (~10,000+ RPS), scale horizontally across multiple pods with **Grafana k6 Operator** on Kubernetes!

1. Store your script in a `ConfigMap`:

```bash
kubectl create configmap k6-e2e-script --from-file=e2e-load.test.js=loadtests/src/tests/e2e-load.test.js
```

2. Apply a **`TestRun`** CRD (`k6-distributed-run.yaml`) with `parallelism: 4` (k6 Operator automatically partitions load evenly across **4 parallel runner pods**!):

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

Deploy to the cluster:

```bash
kubectl apply -f k6-distributed-run.yaml
kubectl get testruns
```

All 4 runner pods stream metrics to the same Prometheus instance so Grafana displays combined RPS and aggregate percentiles live!

## 5. Production Performance Engineering Checklist

- **Never load test production** without explicit approval, a maintenance window, and SRE coordination! Always test against a production-like **Staging** environment.
- **Monitor the Load Generator too** (k6 CPU/RAM/NIC): if the k6 machine hits 95% CPU, your latency numbers are no longer trustworthy!
- **Stub or sandbox third-party providers**: never fire 50,000 test requests that trigger 50,000 real SMS OTPs or live payment charges!
- **Warm up before measuring**: caches, JIT compilers, DB pools, and autoscalers need 30-60s warm-up to avoid skewed cold-start baselines.
- **Archive baselines & HTML reports** per release to spot slow creep regressions early.

## Official Documentation References

- [k6 GitHub Actions Integration](https://grafana.com/docs/k6/latest/testing-guides/automated-performance-testing/github-actions/)
- [Running Large Tests & OS Fine-Tuning](https://grafana.com/docs/k6/latest/testing-guides/running-large-tests/)
- [Extending k6 with `xk6`](https://grafana.com/docs/k6/latest/extensions/)
- [Running Distributed Tests with k6 Operator on Kubernetes](https://grafana.com/docs/k6/latest/set-up/set-up-distributed-k6/)

## Challenges

### Challenge 1: Why Must the GitHub Actions Artifact Upload Step Include `if: always()`?

What happens if you omit `if: always()` on `actions/upload-artifact@v4` when k6 breaches a threshold and exits with code `99`?

<details>
<summary>Show solution</summary>

By default, GitHub Actions skips all subsequent steps once a previous step exits non-zero. That means precisely when the performance gate fails (when engineers need `k6-report.html` most to debug!), the report would never be uploaded. Adding `if: always()` guarantees the artifact is uploaded whether the run passes or fails.

</details>

### Challenge 2: Fixing an Out-of-Memory Crash on the k6 Load Generator

You run a 1,500 VU Stress Test against an endpoint returning `500 KB` catalog JSON payloads and the k6 process gets OOM-killed. What single option saves the most RAM immediately?

<details>
<summary>Show solution</summary>

Set **`discardResponseBodies: true`** inside `export const options`! Without it, 1,500 VUs buffer hundreds of megabytes to gigabytes of response strings in heap simultaneously. For any specific call (like `POST /auth/login`) that still needs to parse JSON, override only that call with `{ responseType: 'text' }`.

</details>

## Series Wrap-Up

Congratulations! You have completed all 10 parts of **Learning Grafana k6 Zero to Hero & Real-World Practice**:
- **Foundations & Scripting**: Go+Sobek engine, 4-phase Lifecycle, HTTP/Multipart/Batch, `check()`, `thresholds`, and `SharedArray` + `k6/execution`.
- **Workload Modeling & Protocols**: Open vs Closed Models (`ramping-arrival-rate`), all 6 test types, Parallel Multi-Scenarios, Custom Metrics, anti-High Cardinality `http.url`, JWT/HttpOnly Cookies, WebSockets, gRPC, and Hybrid Browser Testing (`k6/browser` + Core Web Vitals).
- **Observability & Production**: Built-in Web Dashboard + HTML Report, Prometheus Remote Write + Grafana Docker, E2E real-world practice + Before/After bottleneck diagnosis, GitHub Actions CI/CD, `xk6`, and Kubernetes k6 Operator distributed runs.

Back to [Blog Index](/en/blog/).
