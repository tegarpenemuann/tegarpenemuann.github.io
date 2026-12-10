---
title: "Introduction to Grafana k6: Architecture, Installation (Native & Docker), Test Lifecycle, and Your First Script"
---

# Introduction to Grafana k6: Architecture, Installation (Native & Docker), Test Lifecycle, and Your First Script

An application that passes every unit test and feels snappy on a single laptop can collapse the moment 500 concurrent users hit it during a promotion or peak hour. That is where **Performance & Load Testing** comes in, and **Grafana k6** is the modern industry standard for testing APIs, WebSockets, gRPC, and real browsers through code (**Testing as Code**).

In this **complete 10-part series**, we take Grafana k6 from zero to real-world production mastery: architecture & lifecycle, HTTP/Checks/Thresholds, high-volume test data (`SharedArray`), Scenarios & Executors (Open vs Closed Models), Custom Metrics, Auth JWT/WebSocket/gRPC, Browser & Hybrid Testing, real-time observability (Web Dashboard + Prometheus + Grafana), an end-to-end REST API case study with bottleneck diagnosis, plus GitHub Actions CI/CD & Kubernetes k6 Operator.

## 1. What Is Grafana k6 and Why Is It So Fast?

Many newcomers assume k6 runs on Node.js because scripts are written in **JavaScript / TypeScript**. In reality:

- **The k6 core engine is written in Go (Golang)** for ultra-efficient concurrency (lightweight goroutines, tiny RAM footprint).
- Inside that Go binary sits **Sobek** (an embedded Go ES6+ JavaScript runtime), so each Virtual User (VU) runs inside a lightweight goroutine without heavy JVM overhead (like JMeter) or Python's GIL.
- **Key consequence**: built-in Node.js modules such as `fs`, `path`, or Node `http` **do not exist** in k6. Instead, k6 ships fast native modules: `k6/http`, `k6/ws`, `k6/net/grpc`, `k6/browser`, `k6/crypto`, and `k6/data`.

| Aspect | Grafana k6 | Apache JMeter | Locust |
|---|---|---|---|
| Script Language | JavaScript / TypeScript | XML + Swing GUI | Python |
| Runtime Engine | Go + Sobek (very light) | Java / JVM (heavy RAM) | Python (gevent) |
| Git & Code Review Friendly | Excellent (plain code) | Hard to diff `.jmx` XML | Good |
| CI/CD Pass/Fail Thresholds | Built-in (`thresholds`, exit code 99) | Needs extra plugins | Requires custom scripting |
| Browser & Hybrid Testing | Built-in (`k6/browser`) | Limited / external | External |

## 2. Installing Grafana k6 (Windows, macOS, Linux, & Docker)

Pick the installation method for your OS:

```bash
# Windows (winget)
winget install GrafanaLabs.k6

# Windows (Chocolatey)
choco install k6

# macOS (Homebrew)
brew install k6

# Ubuntu / Debian
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update && sudo apt-get install k6
```

Verify installation:

```bash
k6 version
```

### Zero-Install Alternative: Run via Docker

If you prefer not to install a local binary, use the official `grafana/k6` image:

```bash
docker run --rm -i grafana/k6 run - < script.js
```

> **Docker networking tip**: when testing an API running on host `localhost:8080` from inside a Docker container, target `http://host.docker.internal:8080` (Windows/macOS) or pass `--network host` (Linux).

## 3. Understanding the 4 Phases of the k6 Test Lifecycle

The #1 beginner mistake is reading files or logging in inside the wrong phase. Master these 4 lifecycle stages so your scripts stay fast and memory-safe:

1. **Init Context** (top-level code outside functions):
   - Runs **once per VU** before the test starts.
   - Used for `import`, `export const options`, reading local files (`open()`), and creating `SharedArray` instances.
   - **Never** call `http.get()` in init context!
2. **`setup()`** (optional):
   - Runs **exactly once** before any VU starts generating load.
   - Ideal for registering test users, fetching an admin token, or seeding data, then returning a `data` object passed to every VU.
3. **`default function (data)` (VU Code)**:
   - Runs **repeatedly (iterations)** across every Virtual User for the duration of the test.
   - Contains HTTP requests, `check()` assertions, and realistic `sleep()` think time.
4. **`teardown(data)`** (optional):
   - Runs **exactly once** after all VUs finish (even if the test aborts early).
   - Ideal for cleaning up staging test records.

## 4. Writing and Running Your First k6 Script

Create `01-first-test.js`:

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

// 1. Init context: load configuration
export const options = {
  vus: 10,          // 10 concurrent Virtual Users
  duration: '15s',  // for 15 seconds
};

// 2. Setup: runs 1x at test start
export function setup() {
  const res = http.get('https://quickpizza.grafana.com/api/status');
  return {
    baseUrl: 'https://quickpizza.grafana.com',
    serverReady: res.status === 200,
  };
}

// 3. VU code: loops continuously across 10 VUs
export default function (data) {
  const res = http.get(`${data.baseUrl}/api/pizza`, {
    headers: { 'Content-Type': 'application/json' },
  });

  check(res, {
    'status is 200 or 401': (r) => r.status === 200 || r.status === 401,
    'response under 500ms': (r) => r.timings.duration < 500,
  });

  // Think time: simulate realistic user pause (1 second)
  sleep(1);
}

// 4. Teardown: runs 1x at test end
export function teardown(data) {
  console.log(`Completed test against ${data.baseUrl} (serverReady=${data.serverReady})`);
}
```

Run from your terminal:

```bash
k6 run 01-first-test.js
```

Override VUs and duration straight from the CLI without editing the script:

```bash
k6 run --vus 25 --duration 30s 01-first-test.js
```

## 5. How to Read k6 Summary Metrics (Stop Relying on `avg`!)

At the end of a run, k6 prints an end-of-test summary:

```text
     checks.........................: 100.00% ✓ 280   ✗ 0
     data_received..................: 412 kB  26 kB/s
     data_sent......................: 38 kB   2.4 kB/s
     http_req_blocked...............: avg=12.3ms  min=0s      med=0s      max=215ms  p(90)=0s      p(95)=0s
     http_req_connecting............: avg=4.1ms   min=0s      med=0s      max=78ms   p(90)=0s      p(95)=0s
     http_req_duration..............: avg=142ms   min=98ms    med=131ms   max=489ms  p(90)=178ms   p(95)=210ms
       { expected_response:true }...: avg=142ms   min=98ms    med=131ms   max=489ms  p(90)=178ms   p(95)=210ms
     http_req_failed................: 0.00%   ✓ 0     ✗ 140
     http_req_waiting...............: avg=139ms   min=95ms    med=128ms   max=480ms  p(90)=174ms   p(95)=204ms
     http_reqs......................: 140     8.9/s
     iteration_duration.............: avg=1.15s   min=1.10s   med=1.13s   max=1.62s  p(90)=1.18s   p(95)=1.23s
     iterations.....................: 140     8.9/s
     vus............................: 10      min=10  max=10
```

Key metrics every performance engineer reads first:

- **`http_req_duration`**: total HTTP request time (`sending + waiting + receiving`). Always judge **`p(95)`** and **`p(99)`**, **not `avg`**! Averages hide severe tail latency affecting your slowest 5% of users.
- **`http_req_waiting` (TTFB)**: time waiting for the first response byte from the server. High `waiting` points to backend/database bottlenecks; high `receiving` points to oversized payloads or bandwidth limits.
- **`http_req_blocked` & `http_req_connecting`**: DNS lookup, TCP handshake, and TLS handshake overhead. Sudden spikes indicate connection pool or ephemeral port exhaustion.
- **`http_req_failed`**: percentage of failed HTTP requests (non-2xx/3xx status or network errors).
- **`http_reqs`**: total request count & **throughput (RPS / Requests per Second)**.
- **`iterations`**: total completed executions of the VU function.

> **Think Time (`sleep`) tip**: always include realistic `sleep()` delays in user-journey tests (e.g. `sleep(Math.random() * 2 + 1)` for 1-3 seconds). Without `sleep()`, 10 VUs behave like a tight DDoS loop rather than real humans!

## Official Documentation References

- [Grafana k6 Official Documentation](https://grafana.com/docs/k6/latest/)
- [Installation Guide (Windows, macOS, Linux, Docker)](https://grafana.com/docs/k6/latest/set-up/install-k6/)
- [Test Lifecycle (`init`, `setup`, VU, `teardown`)](https://grafana.com/docs/k6/latest/using-k6/test-lifecycle/)
- [Built-in HTTP Metrics Reference](https://grafana.com/docs/k6/latest/using-k6/metrics/reference/)

## Challenges

### Challenge 1: Understand Why `avg` Hides Tail Latency Compared to `p(95)` / `p(99)`

An endpoint handles 95 requests in `100ms` and 5 requests in `4000ms`. What is the `avg`, and does it reflect what the slowest 5% of users experience?

<details>
<summary>Show solution</summary>

- `avg = ((95 * 100) + (5 * 4000)) / 100 = (9500 + 20000) / 100 = 295ms`.
- An average of `295ms` looks harmless, even though **1 in 20 users (`p(95)` / `p(99)`) waits a full 4 seconds**! That is why production SLOs are always defined on **`p(95)`**, **`p(99)`**, or **`p(99.9)`**.

</details>

### Challenge 2: Why Is Calling `http.get()` in Init Context Forbidden?

What happens if you place `http.get('https://example.com')` at the top level of a k6 script outside `setup()` and `export default function`?

<details>
<summary>Show solution</summary>

k6 immediately throws a runtime error (`Making http requests in the init context is not supported`). Init context prepares each VU's JS runtime before metrics collection begins. Any one-time HTTP preparation belongs inside `export function setup()`.

</details>

## Summary

- Grafana k6 runs on Go + Sobek JS for low memory usage, high throughput, and Git-friendly Testing as Code.
- Master the 4 lifecycle phases: **Init** (imports & file reads), **`setup()`** (1x HTTP prep), **`default()`** (VU loop), and **`teardown()`** (1x cleanup).
- Always evaluate **`p(95)` / `p(99)`**, **`http_req_failed`**, **`http_reqs` (RPS)**, and **`http_req_waiting` (TTFB)** instead of `avg`.

Next: [Complete HTTP Requests (GET, POST, PUT, DELETE, Multipart Upload), Checks, and Thresholds (SLO/SLA)](/en/blog/k6-dasar-02-http-requests-checks-thresholds).
