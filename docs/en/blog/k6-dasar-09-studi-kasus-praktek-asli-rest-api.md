---
title: "Real-World End-to-End Practice: Load Testing a Production REST API (JWT Auth, Todo CRUD, Avatar Upload, & Bottleneck Analysis)"
---

# Real-World End-to-End Practice: Load Testing a Production REST API (JWT Auth, Todo CRUD, Avatar Upload, & Bottleneck Analysis)

Time for full hands-on practice! In this chapter we load test a **real REST API** (such as our [Go Clean Architecture REST API + PostgreSQL Docker](/en/blog/golang-clean-api-01-setup-clean-arch) featuring JWT Auth, Todo CRUD, and Multipart Avatar Upload) using a realistic multi-workload suite, then diagnose the **4 most common production bottlenecks** and prove fixes via **Before vs After** benchmarks!

## 1. Preparing the Target API (Our Real Go API or Quick Local Target)

If you already have our Go Clean Architecture REST API running on `http://localhost:8080`, point k6 straight at it! If you want an instant local sandbox target in 10 seconds, spin up Grafana's official **`quickpizza`** container:

```bash
docker run --rm -p 3333:3333 ghcr.io/grafana/quickpizza:latest
```

Below we target our full Go Clean Architecture API (`http://localhost:8080/api/v1`) with 3 concurrent real-world flows:
1. **`setup()`**: registers a 20-account test pool (`POST /auth/register`) and captures their JWT tokens once.
2. **Scenario 1 (`todo_crud_flow` - Open Model `ramping-arrival-rate`)**: realistic CRUD loop: List Todos -> Create Todo -> Update Todo -> Delete Todo.
3. **Scenario 2 (`avatar_upload_flow` - `constant-vus`)**: concurrent multipart profile image uploads (`PUT /profile`).
4. **Scenario 3 (`spike_read_flow` - `ramping-arrival-rate`)**: sudden read burst (`GET /todos`) mid-test.

## 2. Project Folder Layout

```text
k6-e2e-practice/
├── fixtures/
│   └── avatar.png           # small ~20 KB sample PNG for uploads
├── src/
│   ├── clients/
│   │   └── apiClient.js     # reusable HTTP client + endpoint tagging
│   └── tests/
│       └── e2e-load.test.js # full multi-scenario suite
└── reports/                 # exported HTML & JSON reports
```

### A. `src/clients/apiClient.js`

```javascript
import http from 'k6/http';

export class ApiClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
  }

  register(name, email, password) {
    return http.post(
      `${this.baseUrl}/api/v1/auth/register`,
      JSON.stringify({ name, email, password }),
      {
        headers: { 'Content-Type': 'application/json' },
        tags: { endpoint: 'register' },
        responseCallback: http.expectedStatuses(200, 201, 409),
      }
    );
  }

  login(email, password) {
    return http.post(
      `${this.baseUrl}/api/v1/auth/login`,
      JSON.stringify({ email, password }),
      {
        headers: { 'Content-Type': 'application/json' },
        tags: { endpoint: 'login' },
      }
    );
  }

  listTodos(token, page = 1, limit = 10) {
    return http.get(`${this.baseUrl}/api/v1/todos?page=${page}&limit=${limit}`, {
      headers: { Authorization: `Bearer ${token}` },
      tags: { endpoint: 'list_todos', name: 'GET /api/v1/todos' },
    });
  }

  createTodo(token, title, description) {
    return http.post(
      `${this.baseUrl}/api/v1/todos`,
      JSON.stringify({ title, description }),
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        tags: { endpoint: 'create_todo', name: 'POST /api/v1/todos' },
      }
    );
  }

  updateTodo(token, id, title, completed) {
    return http.put(
      `${this.baseUrl}/api/v1/todos/${id}`,
      JSON.stringify({ title, completed }),
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        tags: { endpoint: 'update_todo', name: 'PUT /api/v1/todos/:id' },
      }
    );
  }

  deleteTodo(token, id) {
    return http.del(`${this.baseUrl}/api/v1/todos/${id}`, null, {
      headers: { Authorization: `Bearer ${token}` },
      tags: { endpoint: 'delete_todo', name: 'DELETE /api/v1/todos/:id' },
    });
  }

  uploadAvatar(token, name, fileBin) {
    return http.put(
      `${this.baseUrl}/api/v1/profile`,
      {
        name,
        avatar: http.file(fileBin, 'avatar.png', 'image/png'),
      },
      {
        headers: { Authorization: `Bearer ${token}` },
        tags: { endpoint: 'upload_avatar', name: 'PUT /api/v1/profile' },
      }
    );
  }
}
```

### B. `src/tests/e2e-load.test.js`

```javascript
import { check, group, sleep } from 'k6';
import exec from 'k6/execution';
import { Counter, Trend } from 'k6/metrics';
import { ApiClient } from '../clients/apiClient.js';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const POOL_SIZE = Number(__ENV.POOL_SIZE || 20);
const api = new ApiClient(BASE_URL);

// Read binary image once in init context
const avatarBin = open('../../fixtures/avatar.png', 'b');

// Custom business metrics
const todoCycleDuration = new Trend('biz_todo_crud_cycle_ms', true);
const todosCompleted = new Counter('biz_todos_completed_total');

export const options = {
  scenarios: {
    todo_crud_flow: {
      executor: 'ramping-arrival-rate',
      exec: 'runTodoCrudFlow',
      startRate: 5,
      timeUnit: '1s',
      preAllocatedVUs: 30,
      maxVUs: 120,
      stages: [
        { target: 25, duration: '30s' }, // ramp up
        { target: 25, duration: '1m' },  // steady average load
        { target: 60, duration: '30s' }, // stress push
        { target: 0, duration: '20s' },  // cool down
      ],
      tags: { flow: 'todo_crud' },
    },
    avatar_upload_flow: {
      executor: 'constant-vus',
      exec: 'runAvatarUploadFlow',
      vus: 3,
      duration: '2m',
      startTime: '15s',
      tags: { flow: 'avatar_upload' },
    },
    spike_read_flow: {
      executor: 'ramping-arrival-rate',
      exec: 'runReadSpikeFlow',
      startTime: '45s',
      startRate: 10,
      timeUnit: '1s',
      preAllocatedVUs: 40,
      maxVUs: 150,
      stages: [
        { target: 100, duration: '10s' }, // sudden read spike
        { target: 100, duration: '20s' },
        { target: 0, duration: '10s' },
      ],
      tags: { flow: 'read_spike' },
    },
  },
  thresholds: {
    http_req_failed: [{ threshold: 'rate<0.01', abortOnFail: true, delayAbortEval: '20s' }],
    checks: ['rate>0.99'],
    'http_req_duration{endpoint:list_todos}': ['p(95)<150', 'p(99)<350'],
    'http_req_duration{endpoint:create_todo}': ['p(95)<250'],
    'http_req_duration{endpoint:upload_avatar}': ['p(95)<900'],
    biz_todo_crud_cycle_ms: ['p(95)<800'],
  },
};

// One-time setup: prepare 20 test accounts and JWT tokens
export function setup() {
  const accounts = [];
  for (let i = 1; i <= POOL_SIZE; i++) {
    const email = `k6user${i}@loadtest.local`;
    const password = 'Password123!';
    api.register(`Load User ${i}`, email, password);

    const loginRes = api.login(email, password);
    const token = loginRes.json('data.access_token');
    if (token) {
      accounts.push({ email, token });
    }
  }
  if (accounts.length === 0) {
    throw new Error(`Failed to log in to ${BASE_URL}. Make sure the API server is running!`);
  }
  return { accounts };
}

function pickAccount(data) {
  return data.accounts[(exec.vu.idInTest - 1) % data.accounts.length];
}

export function runTodoCrudFlow(data) {
  const { token } = pickAccount(data);
  const start = Date.now();
  let createdId = null;

  group('01_List_Todos', () => {
    const res = api.listTodos(token, 1, 10);
    check(res, { 'list 200': (r) => r.status === 200 });
  });

  group('02_Create_Todo', () => {
    const unique = `${exec.vu.idInTest}-${exec.vu.iterationInInstance}`;
    const res = api.createTodo(token, `Task ${unique}`, 'Created by k6 E2E load test');
    const ok = check(res, {
      'create 201': (r) => r.status === 201,
      'id returned': (r) => Boolean(r.json('data.id')),
    });
    if (ok) createdId = res.json('data.id');
  });

  if (createdId) {
    group('03_Update_And_Delete_Todo', () => {
      const upd = api.updateTodo(token, createdId, 'Completed Task', true);
      check(upd, { 'update 200': (r) => r.status === 200 });

      const del = api.deleteTodo(token, createdId);
      if (check(del, { 'delete 200/204': (r) => r.status === 200 || r.status === 204 })) {
        todosCompleted.add(1);
      }
    });
  }

  todoCycleDuration.add(Date.now() - start);
}

export function runAvatarUploadFlow(data) {
  const { token, email } = pickAccount(data);
  const res = api.uploadAvatar(token, `Updated ${email}`, avatarBin);
  check(res, { 'avatar upload 200': (r) => r.status === 200 });
  sleep(3);
}

export function runReadSpikeFlow(data) {
  const { token } = pickAccount(data);
  const res = api.listTodos(token, 1, 20);
  check(res, { 'spike read 200': (r) => r.status === 200 });
}

export function teardown(data) {
  console.log(`Completed load test with ${data.accounts.length} concurrent accounts.`);
}
```

### C. Run the Real-World Suite with Live Web Dashboard & HTML Export

```bash
# Linux / macOS
K6_WEB_DASHBOARD=true \
K6_WEB_DASHBOARD_EXPORT=reports/e2e-baseline.html \
k6 run -e BASE_URL=http://localhost:8080 src/tests/e2e-load.test.js

# Windows PowerShell
$env:K6_WEB_DASHBOARD="true"
$env:K6_WEB_DASHBOARD_EXPORT="reports/e2e-baseline.html"
k6 run -e BASE_URL=http://localhost:8080 src/tests/e2e-load.test.js
```

## 3. Diagnosing the 4 Most Common Real-World Bottlenecks

Running the load test is only half the job; **reading symptoms to pinpoint root causes** is the real superpower:

| Symptom in k6 Charts | Most Likely Backend/DB Root Cause | How to Fix It |
|---|---|---|
| `http_req_waiting` (TTFB) jumps sharply past 50 RPS; API CPU is low, DB CPU is pegged | **Missing Composite Index** in PostgreSQL (Seq Scan on `WHERE user_id = ? ORDER BY created_at DESC`) | Add `CREATE INDEX idx_todos_user_created ON todos(user_id, created_at DESC)` and re-run! |
| `http_req_duration` climbs linearly & `500/503` timeouts hit during spikes | **Tiny DB Connection Pool** (e.g. `MaxOpenConns(5)`) or leaked connections | Tune `SetMaxOpenConns`, `SetMaxIdleConns`, or deploy **PgBouncer** |
| Only `/auth/login` is slow while API CPU hits 100% | **Excessive `bcrypt` cost** (e.g. cost 14 burning >500ms/request!) | Use balanced cost 10-12 + rate limiting + cache tokens per VU |
| `upload_avatar` drags down every unrelated endpoint | **Blocking disk I/O or synchronous image resizing** on the request path | Enforce size limits, stream to object storage (S3/MinIO), or offload resizing to a RabbitMQ worker! |

## 4. The Mandatory Proof Loop: Before vs After Optimization

Always document objective deltas after fixing bottlenecks:

```text
Metric (Target 100 RPS)     | Baseline (Before) | After Index + Pool Tuning | Delta
----------------------------+-------------------+---------------------------+--------
list_todos p(95)            | 412 ms            | 28 ms                     | -93.2%
create_todo p(95)           | 195 ms            | 41 ms                     | -79.0%
http_req_failed             | 3.40%             | 0.00%                     | -100%
Max Throughput (RPS)        | 64 req/s          | 215 req/s                 | +3.36x
```

## Official Documentation References

- [k6 Running Large Tests & Realistic Workloads](https://grafana.com/docs/k6/latest/testing-guides/running-large-tests/)
- [Automated Performance Testing Best Practices](https://grafana.com/docs/k6/latest/testing-guides/automated-performance-testing/)

## Challenges

### Challenge 1: Why Did We Delete Newly Created Todos at the End of `runTodoCrudFlow`?

What happens during a **4-hour Soak Test** if `createTodo` keeps inserting millions of rows into `todos` without ever cleaning them up?

<details>
<summary>Show solution</summary>

Table and index sizes grow unboundedly, causing `listTodos` to degrade hour by hour due to dataset bloat rather than a real application regression (and risking filling staging disk space!). Cleaning up records inside the flow (Create -> Update -> Delete) or during `teardown()` keeps runs repeatable and clean.

</details>

### Challenge 2: Add Payload & Latency Assertions to `runReadSpikeFlow`

Update `runReadSpikeFlow` so it checks not only HTTP `200`, but also that `data` is a JSON array and `timings.duration < 200`.

<details>
<summary>Show solution</summary>

```javascript
export function runReadSpikeFlow(data) {
  const { token } = pickAccount(data);
  const res = api.listTodos(token, 1, 20);
  check(res, {
    'spike read 200': (r) => r.status === 200,
    'data is array': (r) => Array.isArray(r.json('data')),
    'under 200ms': (r) => r.timings.duration < 200,
  });
}
```

</details>

## Summary

- Structure real-world E2E load suites with a dedicated **API Client**, **`setup()` account pool**, and **parallel multi-scenarios** (CRUD + Multipart Upload + Read Spike).
- Correlate `http_req_waiting`, error rates, CPU usage, and database `EXPLAIN ANALYZE` plans to pinpoint true bottlenecks.
- Always prove optimizations with objective **Before vs After** numbers.

Next: [CI/CD Regression Gate (GitHub Actions), Distributed Execution (k6 Operator Kubernetes), & Production Troubleshooting](/en/blog/k6-dasar-10-cicd-github-actions-distributed-tuning).
