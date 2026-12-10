---
title: "Custom Metrics (Trend, Rate, Counter, Gauge), Groups, Tags, and Modular Project Structure"
---

# Custom Metrics (`Trend`, `Rate`, `Counter`, `Gauge`), Groups, Tags, and Modular Project Structure

As your test suite grows from a single script into dozens of microservice journeys, you need more than raw `http_req_duration`. In this chapter we cover all **4 Custom Metric types** for business KPIs, **`group()`**, preventing **High Cardinality Tag explosions**, and structuring a **modular TypeScript-ready k6 project**.

## 1. The 4 Custom Metric Types in `k6/metrics`

Create domain-specific metrics alongside built-in HTTP telemetry:

1. **`Counter`**: cumulative running total (e.g., orders placed, out-of-stock responses).
2. **`Gauge`**: latest, min, and max values (e.g., remaining inventory count, largest response size).
3. **`Rate`**: percentage of truthy observations (e.g., cache hit ratio, end-to-end checkout success rate).
4. **`Trend`**: statistical distribution (`min`, `avg`, `med`, `p(90)`, `p(95)`, `max`) for custom timings (e.g., total multi-step checkout duration).

```javascript
import http from 'k6/http';
import { check, group } from 'k6';
import { Counter, Gauge, Rate, Trend } from 'k6/metrics';

// Declare Custom Metrics in init context
const ordersCreated = new Counter('biz_orders_created');
const cacheHitRate = new Rate('biz_cache_hit_rate');
const latestStock = new Gauge('biz_latest_stock');
const checkoutFlowDuration = new Trend('biz_checkout_duration', true); // true = time in ms

export const options = {
  vus: 10,
  duration: '20s',
  thresholds: {
    biz_cache_hit_rate: ['rate>0.80'],      // at least 80% cache hit ratio
    biz_checkout_duration: ['p(95)<600'],   // full checkout journey < 600ms
    biz_orders_created: ['count>50'],       // at least 50 orders created
  },
};

export default function () {
  const start = Date.now();

  group('01_Browse_Product', () => {
    const res = http.get('http://localhost:8080/api/v1/products/42', {
      tags: { name: 'GET /products/:id' },
    });
    cacheHitRate.add(res.headers['X-Cache'] === 'HIT');
    const stock = res.json('data.stock');
    if (typeof stock === 'number') {
      latestStock.add(stock);
    }
  });

  group('02_Create_Order', () => {
    const res = http.post(
      'http://localhost:8080/api/v1/orders',
      JSON.stringify({ product_id: 42, qty: 1 }),
      {
        headers: { 'Content-Type': 'application/json' },
        tags: { name: 'POST /orders' },
      }
    );
    if (check(res, { 'order 201': (r) => r.status === 201 })) {
      ordersCreated.add(1);
    }
  });

  checkoutFlowDuration.add(Date.now() - start);
}
```

## 2. The High-Cardinality URL Trap & `http.url` Solution

Suppose you request `GET /api/v1/todos/${id}` across **50,000 unique IDs**. By default, k6 tags each request's `name` with the full URL (`/api/v1/todos/1`, `/api/v1/todos/2`, ..., `/api/v1/todos/50000`).

Result:
- Prometheus / InfluxDB explodes into **50,000 distinct time-series** (**High Cardinality Explosion**) and runs out of RAM!

**Clean k6 fix**: use the **`http.url`** tagged template literal (automatically normalizes `name` to `/api/v1/todos/${}`) or set an explicit static `tags: { name: '...' }`!

```javascript
import http from 'k6/http';

export default function () {
  const id = Math.floor(Math.random() * 50000);

  // Automatically tags name = "http://localhost:8080/api/v1/todos/${}"
  http.get(http.url`http://localhost:8080/api/v1/todos/${id}`);
}
```

## 3. Team-Scale Modular k6 Folder Layout

Never cram 1,000 lines into a single `test.js`. Separate concerns so HTTP clients and user journeys are reused across Smoke, Load, Stress, and Soak suites:

```text
loadtests/
├── data/
│   └── users.json
├── fixtures/
│   └── avatar.png
├── src/
│   ├── config/
│   │   ├── env.js           # BASE_URL, timeout, secrets from __ENV
│   │   └── profiles.js      # Presets: smoke, load, stress, spike, soak
│   ├── clients/
│   │   ├── authClient.js    # HTTP wrapper for /auth/login, /auth/refresh
│   │   └── todoClient.js    # HTTP wrapper for /todos CRUD
│   ├── flows/
│   │   └── todoJourney.js   # Business flow: login -> list -> create -> delete
│   └── tests/
│       ├── smoke.test.js
│       ├── load.test.js
│       └── spike.test.js
└── package.json
```

### Example `src/config/profiles.js` (One Suite, Any Profile!)

```javascript
export const PROFILES = {
  smoke: {
    vus: 2,
    duration: '30s',
  },
  load: {
    stages: [
      { duration: '1m', target: 30 },
      { duration: '3m', target: 30 },
      { duration: '30s', target: 0 },
    ],
  },
  stress: {
    stages: [
      { duration: '1m', target: 50 },
      { duration: '2m', target: 150 },
      { duration: '2m', target: 250 },
      { duration: '1m', target: 0 },
    ],
  },
};
```

Switch profiles directly from the CLI:

```bash
k6 run -e PROFILE=smoke src/tests/main.test.js
k6 run -e PROFILE=stress src/tests/main.test.js
```

## 4. Writing k6 Scripts with Native TypeScript

Since Grafana k6 v0.52+, k6 includes **native TypeScript support** (automatic type stripping) with zero webpack/babel setup! Install `@types/k6` for full VS Code autocomplete:

```bash
npm init -y
npm install -D @types/k6
```

Write `smoke.test.ts` directly:

```typescript
import http, { RefinedResponse } from 'k6/http';
import { check } from 'k6';
import { Options } from 'k6/options';

export const options: Options = {
  vus: 5,
  duration: '15s',
  thresholds: {
    http_req_duration: ['p(95)<250'],
  },
};

export default function (): void {
  const res: RefinedResponse<'text'> = http.get('https://quickpizza.grafana.com/api/status');
  check(res, {
    'status 200': (r) => r.status === 200,
  });
}
```

Run it directly:

```bash
k6 run smoke.test.ts
```

## Official Documentation References

- [Custom Metrics (`Counter`, `Gauge`, `Rate`, `Trend`)](https://grafana.com/docs/k6/latest/using-k6/metrics/create-custom-metrics/)
- [Tags and Groups (`http.url` & Cardinality)](https://grafana.com/docs/k6/latest/using-k6/tags-and-groups/)
- [Using TypeScript in k6](https://grafana.com/docs/k6/latest/using-k6/javascript-typescript-compatibility-mode/#typescript)

## Challenges

### Challenge 1: Track "Out of Stock" (`409 Conflict`) Ratio with a Custom `Rate` Metric

During a flash sale, your API returns `409` when inventory runs out. Create an `outOfStockRate` `Rate` metric and configure `http.expectedStatuses(201, 409)` so `409` responses are not counted as `http_req_failed`.

<details>
<summary>Show solution</summary>

```javascript
import http from 'k6/http';
import { Rate } from 'k6/metrics';

const outOfStockRate = new Rate('flashsale_out_of_stock_rate');
const validCheckoutStatuses = http.expectedStatuses(201, 409);

export default function () {
  const res = http.post(
    'http://localhost:8080/api/v1/flashsale/buy',
    JSON.stringify({ sku: 'IPHONE-16' }),
    {
      headers: { 'Content-Type': 'application/json' },
      responseCallback: validCheckoutStatuses,
    }
  );

  outOfStockRate.add(res.status === 409);
}
```

</details>

### Challenge 2: Fix a High-Cardinality Dynamic URL

Given `http.get(\`${BASE}/orders/${orderId}/items/${itemId}\`)`, how do you prevent 100,000 URL combinations from overwhelming Prometheus memory?

<details>
<summary>Show solution</summary>

Use the **`http.url`** template literal or set a static `tags.name`:

```javascript
// Option 1: http.url tagged template
http.get(http.url`${BASE}/orders/${orderId}/items/${itemId}`);

// Option 2: explicit static name tag
http.get(`${BASE}/orders/${orderId}/items/${itemId}`, {
  tags: { name: 'GET /orders/:orderId/items/:itemId' },
});
```

</details>

## Summary

- Use `Counter`, `Gauge`, `Rate`, and `Trend` to track domain KPIs and gate them in `thresholds`.
- Prevent time-series cardinality blowups with **`http.url`** or static `tags: { name: '...' }` on parameterized URLs.
- Keep large suites maintainable with `config`, `clients`, `flows`, and `tests` folders plus **native TypeScript** and `@types/k6`.

Next: [Testing Auth (JWT + Auto Refresh & HttpOnly Cookies), WebSockets, and gRPC in k6](/en/blog/k6-dasar-06-auth-jwt-cookie-websocket-grpc).
