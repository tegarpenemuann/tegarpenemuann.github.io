---
title: "Complete HTTP Requests (GET, POST, PUT, DELETE, Multipart Upload), Checks, and Thresholds (SLO/SLA)"
---

# Complete HTTP Requests (GET, POST, PUT, DELETE, Multipart Upload), Checks, and Thresholds (SLO/SLA)

Now that you have run your first k6 script, let us master the backbone of API load testing: sending every HTTP verb (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, parallel `http.batch`, and **multipart binary file uploads**), validating payloads with **`check()`**, and enforcing automated SLO/SLA pass/fail gates with **`thresholds`**.

## 1. All HTTP Verbs + Headers, Query Params, & Timeouts

`k6/http` provides clean methods for every REST operation:

```javascript
import http from 'k6/http';
import { URL } from 'https://jslib.k6.io/url/1.0.0/index.js';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080/api/v1';

export default function () {
  // 1. GET with safe Query String construction
  const url = new URL(`${BASE_URL}/todos`);
  url.searchParams.append('page', '1');
  url.searchParams.append('limit', '20');
  url.searchParams.append('completed', 'false');

  const listRes = http.get(url.toString(), {
    headers: { Authorization: `Bearer ${__ENV.TOKEN}` },
    timeout: '5s',
    tags: { endpoint: 'list_todos' },
  });

  // 2. POST JSON payload
  const payload = JSON.stringify({
    title: 'Learn k6 Load Testing',
    description: 'Testing POST endpoint with p95 thresholds',
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${__ENV.TOKEN}`,
    },
    tags: { endpoint: 'create_todo' },
  };

  const createRes = http.post(`${BASE_URL}/todos`, payload, params);
  const todoId = createRes.json('data.id'); // Built-in GJSON dot selector!

  // 3. PUT / PATCH update
  if (todoId) {
    http.put(
      `${BASE_URL}/todos/${todoId}`,
      JSON.stringify({ title: 'Updated via k6', completed: true }),
      {
        headers: params.headers,
        tags: { endpoint: 'update_todo', name: 'PUT /todos/:id' },
      }
    );

    // 4. DELETE
    http.del(`${BASE_URL}/todos/${todoId}`, null, {
      headers: params.headers,
      tags: { endpoint: 'delete_todo', name: 'DELETE /todos/:id' },
    });
  }
}
```

> **Pro Tip (`res.json('data.id')`)**: k6 supports native GJSON path selectors (e.g., `res.json('data.items.0.title')`), which is faster than deserializing massive JSON objects repeatedly!

## 2. Parallel Requests with `http.batch()`

When a web app loads a dashboard, the browser fetches `/profile`, `/todos`, and `/notifications` **in parallel**, not sequentially. Replicate that accurately with `http.batch()`:

```javascript
import http from 'k6/http';
import { check } from 'k6';

export default function () {
  const headers = { Authorization: `Bearer ${__ENV.TOKEN}` };

  const responses = http.batch({
    profile: ['GET', 'http://localhost:8080/api/v1/profile', null, { headers, tags: { endpoint: 'profile' } }],
    todos: ['GET', 'http://localhost:8080/api/v1/todos', null, { headers, tags: { endpoint: 'todos' } }],
    health: ['GET', 'http://localhost:8080/health', null, { tags: { endpoint: 'health' } }],
  });

  check(responses.profile, { 'profile 200': (r) => r.status === 200 });
  check(responses.todos, { 'todos 200': (r) => r.status === 200 });
  check(responses.health, { 'health 200': (r) => r.status === 200 });
}
```

## 3. Binary File Uploads (`multipart/form-data`)

To benchmark avatar or document uploads, **always open the file in init context** with binary mode `open(path, 'b')` and wrap it via `http.file()`:

```javascript
import http from 'k6/http';
import { check } from 'k6';

// MUST be in init context (loaded once, never inside default function!)
const avatarBin = open('./fixtures/sample-avatar.png', 'b');

export default function () {
  const formData = {
    name: 'Tegar Performance Test',
    avatar: http.file(avatarBin, 'sample-avatar.png', 'image/png'),
  };

  // DO NOT manually set 'Content-Type: multipart/form-data'!
  // k6 automatically sets the header with a valid multipart boundary.
  const res = http.put('http://localhost:8080/api/v1/profile', formData, {
    headers: { Authorization: `Bearer ${__ENV.TOKEN}` },
    tags: { endpoint: 'upload_avatar' },
  });

  check(res, {
    'upload status 200': (r) => r.status === 200,
    'avatar_url populated': (r) => Boolean(r.json('data.avatar_url')),
  });
}
```

## 4. The Critical Difference Between `check()` and `thresholds`

Beginners often ask: *"Why did my `check()` fail, yet k6 still exited with code 0 (green in CI)?"*

- **`check()`** is a **non-blocking functional assertion**: it records pass/fail ratios into the `checks` metric, and **does NOT** fail the process exit code.
- **`thresholds`** are **hard SLO/SLA contracts**: if any single threshold is breached, k6 marks the run **FAILED** and exits with **exit code `99`** (failing your CI/CD pipeline automatically!).

### Production-Grade Thresholds (Per Endpoint + Abort on Fail)

```javascript
export const options = {
  vus: 20,
  duration: '30s',
  thresholds: {
    // 1. Global error rate must stay below 1%
    http_req_failed: ['rate<0.01'],

    // 2. Global latency p95 < 300ms and p99 < 700ms
    http_req_duration: ['p(95)<300', 'p(99)<700'],

    // 3. At least 99% of all check() assertions must pass
    checks: ['rate>0.99'],

    // 4. Granular thresholds per endpoint tag!
    'http_req_duration{endpoint:list_todos}': ['p(95)<150'],
    'http_req_duration{endpoint:upload_avatar}': ['p(95)<800'],

    // 5. Abort the test early if failures exceed 10% (stop hammering a dead server!)
    'http_req_failed{endpoint:create_todo}': [
      { threshold: 'rate<0.10', abortOnFail: true, delayAbortEval: '10s' },
    ],
  },
};
```

## 5. Customizing Expected HTTP Status Codes (`expectedStatuses`)

By default, k6 treats `200`-`399` as successful and `4xx`/`5xx` as `http_req_failed`. When running negative test scenarios (such as verifying wrong passwords return `401`), tell k6 using `http.expectedStatuses()` so expected `401` responses do not pollute your error rate:

```javascript
import http from 'k6/http';

const loginNegativeCallback = http.expectedStatuses(401);

export default function () {
  http.post(
    'http://localhost:8080/api/v1/auth/login',
    JSON.stringify({ email: 'wrong@example.com', password: 'wrong' }),
    {
      headers: { 'Content-Type': 'application/json' },
      responseCallback: loginNegativeCallback,
      tags: { endpoint: 'login_invalid' },
    }
  );
}
```

## Official Documentation References

- [k6 HTTP Requests (`k6/http`)](https://grafana.com/docs/k6/latest/javascript-api/k6-http/)
- [HTTP Batch & Multipart File Uploads](https://grafana.com/docs/k6/latest/examples/data-uploads/)
- [Checks Documentation](https://grafana.com/docs/k6/latest/using-k6/checks/)
- [Thresholds & Abort on Fail](https://grafana.com/docs/k6/latest/using-k6/thresholds/)

## Challenges

### Challenge 1: Per-Endpoint SLO + Early Abort Threshold

Write an `options.thresholds` block that enforces:
1. At least `99.5%` of `checks` pass.
2. Requests tagged `endpoint:checkout` keep `p(95) < 400ms` and `p(99) < 900ms`.
3. Global `http_req_failed` aborts the test early if failures reach `5%` after a `15s` evaluation grace period.

<details>
<summary>Show solution</summary>

```javascript
export const options = {
  thresholds: {
    checks: ['rate>=0.995'],
    'http_req_duration{endpoint:checkout}': ['p(95)<400', 'p(99)<900'],
    http_req_failed: [
      { threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '15s' },
    ],
  },
};
```

</details>

### Challenge 2: Why Does Manually Setting `Content-Type: multipart/form-data` Break File Uploads?

Explain why the server rejects a multipart upload when you manually specify `headers: { 'Content-Type': 'multipart/form-data' }`.

<details>
<summary>Show solution</summary>

HTTP `multipart/form-data` **must include a `boundary` parameter** (for example `Content-Type: multipart/form-data; boundary=----k6Boundary12345`) so the server knows where each field and binary chunk begins and ends. Manually setting `Content-Type` without the matching boundary strips that token and breaks server parsing. Always let k6 generate the header automatically!

</details>

## Summary

- Use `http.get/post/put/del`, `http.batch()` for parallel calls, and `open(path, 'b')` + `http.file()` for multipart uploads.
- `check()` verifies response correctness, while **`thresholds`** enforce hard SLOs and exit with code `99` on breach.
- Tag every request (`tags: { endpoint: '...' }`) for granular per-endpoint thresholds, and pair critical checks with `abortOnFail`.

Next: [Realistic Test Data Management: SharedArray, CSV/JSON, Unique Per-VU Parameterization, and Environment Variables](/en/blog/k6-dasar-03-test-data-sharedarray-csv-faker-env).
