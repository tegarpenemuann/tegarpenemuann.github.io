---
title: "Scenarios, Executors, and the 6 Load Test Types (Smoke, Load, Stress, Spike, Soak, Breakpoint)"
---

# Scenarios, Executors, and the 6 Load Test Types (Smoke, Load, Stress, Spike, Soak, Breakpoint)

This chapter separates casual k6 users from **real Performance Engineers**. Many teams only set `vus` and `duration`, then wonder why their RPS graph drops by itself whenever the server slows down. The answer lies in **Open vs Closed Model Executors** and **Multi-Scenario Workload Modeling**!

## 1. Closed Model vs Open Model (Preventing *Coordinated Omission*)

This is the single most important concept in modern load testing:

### A. Closed Model (`constant-vus`, `ramping-vus`)
- Fixed VU count (e.g. 50 VUs). Each VU sends a request -> **waits for the response** -> then sends the next request.
- **Hidden flaw (Coordinated Omission)**: when the server slows down (latency rises from 100ms to 2000ms), those 50 VUs automatically slow down their sending rate too (RPS collapses!). The load generator politely backs off instead of exposing real queue buildup.

### B. Open Model (`constant-arrival-rate`, `ramping-arrival-rate`)
- You specify a **target arrival rate / RPS** (e.g. `200 iterations/sec`), independent of response time.
- Even if your server slows down, real-world users **keep arriving at 200 RPS**! k6 automatically spins up extra VUs from `preAllocatedVUs` up to `maxVUs` to maintain that exact throughput target.
- **When to use Open Model?** Almost always for **public APIs, e-commerce, payment gateways, and microservices**, where incoming traffic does not slow down just because your backend is struggling!

```javascript
export const options = {
  scenarios: {
    real_world_rps: {
      executor: 'ramping-arrival-rate',
      startRate: 10,        // start at 10 iterations/sec
      timeUnit: '1s',
      preAllocatedVUs: 50,  // initial VU pool
      maxVUs: 300,          // cap if latency climbs
      stages: [
        { target: 100, duration: '1m' }, // ramp up to 100 RPS
        { target: 100, duration: '3m' }, // hold at 100 RPS
        { target: 0, duration: '30s' },  // ramp down
      ],
    },
  },
};
```

## 2. All 7 k6 Executors at a Glance

| Executor | Model | Best Used For |
|---|---|---|
| `shared-iterations` | Closed | Split N total iterations across VUs (seeding / single-use claims). |
| `per-vu-iterations` | Closed | Every VU runs exactly M iterations. |
| `constant-vus` | Closed | Fixed VU count for a set duration (simple Smoke / Soak). |
| `ramping-vus` | Closed | Stepped VU ramp-up and ramp-down (`stages`). |
| `constant-arrival-rate` | **Open** | Hold constant X RPS throughput (honest Load / Soak API test). |
| `ramping-arrival-rate` | **Open** | Stepped RPS targets (Stress / Spike / Breakpoint tests!). |
| `externally-controlled` | Manual | Adjust VUs live via k6 REST API (`k6 pause/resume/scale`). |

## 3. The 6 Industry Load Test Types

Never rely on only one test profile! Each test type answers a different engineering question:

| Test Type | Primary Goal | Duration & Pattern |
|---|---|---|
| **1. Smoke Test** | Verify script & system pass under minimal load | 1-5 VUs, 30s-1m |
| **2. Average Load Test** | Measure performance under normal daily traffic | Ramp up -> hold 5-15m at normal RPS -> ramp down |
| **3. Stress Test** | Push beyond peak capacity (150%-200% peak) & verify recovery | Step above normal peak, then return to baseline |
| **4. Spike Test** | Simulate sudden extreme surges (flash sale / push blast) | 10 RPS -> jump to 500 RPS in 15s -> drop back |
| **5. Soak (Endurance) Test** | Uncover **memory leaks**, connection leaks, or disk exhaustion | Moderate steady load for **2-12 hours** |
| **6. Breakpoint Test** | Discover the absolute breaking point of your infrastructure | Continuous `ramping-arrival-rate` climb + `abortOnFail` |

### Practical Example: Flash Sale Spike Test

```javascript
export const options = {
  scenarios: {
    flash_sale_spike: {
      executor: 'ramping-arrival-rate',
      startRate: 10,
      timeUnit: '1s',
      preAllocatedVUs: 100,
      maxVUs: 600,
      stages: [
        { target: 20, duration: '1m' },   // baseline before sale starts
        { target: 400, duration: '15s' }, // SUDDEN 20x SURGE in 15 seconds!
        { target: 400, duration: '2m' },  // sustain flash sale peak
        { target: 20, duration: '30s' },  // return to normal: verify recovery!
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<600'],
  },
};
```

## 4. Parallel Multi-Scenario Workloads: Modeling Real Mixed Traffic!

Production traffic is never homogeneous. Typically **80% of users browse**, **15% place orders**, and **5% are admins running heavy reports**. Run all three simultaneously inside one k6 script using **`scenarios` + `exec`**:

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    // Scenario 1: 80% browsing traffic (Open Model 80 RPS)
    browsers: {
      executor: 'constant-arrival-rate',
      exec: 'browseCatalog',
      rate: 80,
      timeUnit: '1s',
      duration: '3m',
      preAllocatedVUs: 40,
      maxVUs: 150,
      tags: { flow: 'browse' },
    },
    // Scenario 2: 15% checkout traffic (starts 10s after warm-up)
    buyers: {
      executor: 'ramping-arrival-rate',
      exec: 'checkoutOrder',
      startTime: '10s',
      startRate: 5,
      timeUnit: '1s',
      preAllocatedVUs: 20,
      maxVUs: 80,
      stages: [
        { target: 15, duration: '1m' },
        { target: 15, duration: '1m50s' },
      ],
      tags: { flow: 'checkout' },
    },
    // Scenario 3: 5% heavy admin reports running concurrently
    admins: {
      executor: 'constant-vus',
      exec: 'adminReport',
      vus: 3,
      duration: '3m',
      gracefulStop: '15s',
      tags: { flow: 'admin' },
    },
  },
  thresholds: {
    'http_req_duration{flow:browse}': ['p(95)<150'],
    'http_req_duration{flow:checkout}': ['p(95)<500'],
    'http_req_duration{flow:admin}': ['p(95)<2000'],
    http_req_failed: ['rate<0.01'],
  },
};

export function browseCatalog() {
  const res = http.get('http://localhost:8080/api/v1/products');
  check(res, { 'browse 200': (r) => r.status === 200 });
}

export function checkoutOrder() {
  const res = http.post(
    'http://localhost:8080/api/v1/orders',
    JSON.stringify({ product_id: 1, qty: 1 }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  check(res, { 'checkout 201': (r) => r.status === 201 });
}

export function adminReport() {
  const res = http.get('http://localhost:8080/api/v1/admin/sales-summary');
  check(res, { 'report 200': (r) => r.status === 200 });
  sleep(5);
}
```

Running mixed flows simultaneously surfaces subtle production issues (like heavy reporting queries acquiring locks that stall live checkouts!).

## Official Documentation References

- [Scenarios & Executors Overview](https://grafana.com/docs/k6/latest/using-k6/scenarios/)
- [Open vs Closed Models](https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/)
- [Load Testing Types (Smoke, Load, Stress, Spike, Soak, Breakpoint)](https://grafana.com/docs/k6/latest/testing-guides/test-types/)

## Challenges

### Challenge 1: Why Does `Insufficient VUs, reached maxVUs` Appear on `constant-arrival-rate`?

You configure `rate: 100`, `timeUnit: '1s'`, `preAllocatedVUs: 20`, `maxVUs: 50`, and k6 warns: `Insufficient VUs, reached 50 active VUs and cannot initialize more`. What happened and how do you estimate `maxVUs`?

<details>
<summary>Show solution</summary>

Server response times grew slower than 50 VUs could sustain 100 RPS! Use **Little's Law**:

`Required VUs = Target RPS x Average Iteration Duration (seconds)`

If your target is `100 RPS` and each iteration slows down to `1.2s`, k6 needs at least `100 x 1.2 = 120 VUs` (add ~50% headroom, e.g. `maxVUs: 200`). This warning is a great early signal that either `maxVUs` is undersized or the backend is saturating.

</details>

### Challenge 2: Choosing the Right Test Type to Catch a Production Memory Leak

Your backend container gets OOM-killed every 6 hours in production due to a suspected goroutine or DB connection leak. Which test type should you run and what signals should you watch?

<details>
<summary>Show solution</summary>

Run a **Soak (Endurance) Test** at steady moderate load (60%-75% normal traffic) using `constant-arrival-rate` for **2 to 6 hours**, while tracking **container RSS memory, goroutine / open DB connection counts, and `p(95)` latency trends** in Grafana. A memory leak appears as an upward-sloping sawtooth RAM curve that never returns to baseline after GC cycles.

</details>

## Summary

- Use **Open Model (`constant-arrival-rate` / `ramping-arrival-rate`)** to test realistic API throughput without *Coordinated Omission*.
- Apply all 6 test types strategically: **Smoke**, **Load**, **Stress**, **Spike**, **Soak**, and **Breakpoint**.
- Combine **Multi-Scenario (`scenarios` + `exec` + `tags`)** to simulate mixed production workloads with tailored thresholds per flow.

Next: [Custom Metrics (`Trend`, `Rate`, `Counter`, `Gauge`), Groups, Tags, and Modular Project Structure](/en/blog/k6-dasar-05-custom-metrics-groups-tags-modular).
