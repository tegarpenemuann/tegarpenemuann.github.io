---
title: "Realistic Test Data Management: SharedArray, CSV/JSON, Unique Per-VU Parameterization, and Environment Variables"
---

# Realistic Test Data Management: SharedArray, CSV/JSON, Unique Per-VU Parameterization, and Environment Variables

Benchmarking an API with 1 user account and 1 hardcoded product ID repeatedly produces **artificially fast results** because the database buffer pool and Redis cache only ever serve one hot row! For honest load testing, you need **thousands of varied test records** that stay memory-efficient and never collide across Virtual Users.

## 1. The Memory Trap: Plain `open()` vs `SharedArray`

Remember how k6 executes scripts: every VU runs its own init context. Suppose you load a **20 MB** `users.json` file across **500 VUs**:

- **WRONG (`const users = JSON.parse(open('./users.json'))`)**:
  500 VUs x 20 MB = **10 GB of RAM** consumed before a single HTTP request fires!
- **RIGHT (`SharedArray`)**:
  The file is parsed **once** into read-only shared memory across all 500 VUs -> total RAM stays **~20 MB**!

```javascript
import { SharedArray } from 'k6/data';
import http from 'k6/http';
import { check } from 'k6';

// Parsed only ONCE across the entire k6 process!
const users = new SharedArray('user_list', function () {
  return JSON.parse(open('./data/users.json'));
});

export const options = {
  vus: 50,
  duration: '30s',
};

export default function () {
  // Pick a random user (great for read-heavy browsing)
  const user = users[Math.floor(Math.random() * users.length)];

  const res = http.post(
    'http://localhost:8080/api/v1/auth/login',
    JSON.stringify({ email: user.email, password: user.password }),
    { headers: { 'Content-Type': 'application/json' } }
  );

  check(res, { 'login 200': (r) => r.status === 200 });
}
```

> **`SharedArray` rules**: it is strictly **read-only** (you cannot mutate or `.push()` inside a VU) and its callback must return an **Array**.

## 2. Parsing Large CSV Datasets with `papaparse` + `SharedArray`

Staging exports often come as CSV (`users.csv`):

```csv
email,password,role
user1@demo.local,Secret123!,member
user2@demo.local,Secret123!,member
user3@demo.local,Secret123!,admin
```

Parse the CSV inside `SharedArray` using `papaparse`:

```javascript
import { SharedArray } from 'k6/data';
import papaparse from 'https://jslib.k6.io/papaparse/5.1.1/index.js';

const csvUsers = new SharedArray('csv_users', function () {
  return papaparse.parse(open('./data/users.csv'), {
    header: true,
    skipEmptyLines: true,
  }).data;
});

export default function () {
  console.log(csvUsers[0].email, csvUsers[0].role);
}
```

> **CI stability tip**: vendor `papaparse.min.js` locally into `src/vendor/` and import via a relative path so CI runs never fail on external CDN hiccups.

## 3. Collision-Free Unique Data Per VU with `k6/execution`

For **Sign-Up**, **Single-Use Voucher Claims**, or **Order Checkouts**, two VUs must **never** reuse the same email or coupon code! Use the built-in **`k6/execution`** module:

| `exec` Property | Value | Primary Use Case |
|---|---|---|
| `exec.vu.idInTest` | `1, 2, 3, ...` (globally unique per VU) | Dedicated 1:1 account per VU (e.g. VU #5 always uses `users[4]`) |
| `exec.vu.iterationInInstance` | `0, 1, 2, ...` (this VU's iteration counter) | Unique titles/IDs per VU iteration |
| `exec.scenario.iterationInTest` | `0, 1, 2, ...` (globally unique across scenario!) | Consume each CSV/voucher row **exactly once** with zero duplicates! |

### Example A: Consume Each Dataset Row Exactly Once (Zero Collisions)

```javascript
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';
import http from 'k6/http';

const vouchers = new SharedArray('vouchers', () =>
  JSON.parse(open('./data/vouchers.json'))
);

export const options = {
  scenarios: {
    claim_once: {
      executor: 'shared-iterations',
      vus: 20,
      iterations: vouchers.length, // exact match to dataset length!
    },
  },
};

export default function () {
  // Guaranteed unique index 0, 1, 2, ... across all 20 VUs!
  const voucher = vouchers[exec.scenario.iterationInTest];

  http.post(
    'http://localhost:8080/api/v1/vouchers/claim',
    JSON.stringify({ code: voucher.code }),
    { headers: { 'Content-Type': 'application/json' } }
  );
}
```

### Example B: Dynamic Unique Payload Generation (No Static File Needed)

For testing `POST /register` at scale, combine `exec.vu.idInTest`, `exec.vu.iterationInInstance`, and `randomString`:

```javascript
import exec from 'k6/execution';
import { randomString, randomIntBetween } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

export function buildRandomUser() {
  const uniqueSuffix = `${exec.vu.idInTest}-${exec.vu.iterationInInstance}-${randomString(6)}`;
  return {
    name: `User ${uniqueSuffix}`,
    email: `loadtest.${uniqueSuffix}@example.test`,
    password: 'StrongPassword123!',
    age: randomIntBetween(18, 60),
  };
}
```

## 4. Parameterizing Runs with Environment Variables (`__ENV`)

Never hardcode staging URLs, API keys, or target VU counts inside scripts! Read them from **`__ENV`**:

```javascript
const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const API_KEY = __ENV.API_KEY;
const TARGET_VUS = Number(__ENV.VUS || 20);

if (!API_KEY) {
  throw new Error('Missing API_KEY env var, e.g.: k6 run -e API_KEY=secret script.js');
}

export const options = {
  vus: TARGET_VUS,
  duration: __ENV.DURATION || '30s',
};
```

Run with `-e` flags:

```bash
k6 run -e BASE_URL=https://staging-api.example.com -e API_KEY=secret123 -e VUS=50 -e DURATION=2m script.js
```

## Official Documentation References

- [Data Parameterization & `SharedArray`](https://grafana.com/docs/k6/latest/examples/data-parameterization/)
- [Execution Context (`k6/execution`)](https://grafana.com/docs/k6/latest/javascript-api/k6-execution/)
- [Environment Variables (`__ENV`)](https://grafana.com/docs/k6/latest/using-k6/environment-variables/)
- [k6-utils (`randomString`, `randomItem`, `randomIntBetween`)](https://grafana.com/docs/k6/latest/javascript-api/jslib/utils/)

## Challenges

### Challenge 1: Assign 100 Distinct Accounts to 100 VUs Without Overlap

You have 100 accounts inside a `SharedArray` named `users` and run with `vus: 100`. How do you ensure each VU always uses its own exclusive account?

<details>
<summary>Show solution</summary>

Index using **`exec.vu.idInTest - 1`** (since `idInTest` is 1-based while JavaScript arrays are 0-based):

```javascript
import exec from 'k6/execution';

export default function () {
  const myUser = users[(exec.vu.idInTest - 1) % users.length];
  // VU 1 -> users[0], VU 2 -> users[1], ..., VU 100 -> users[99]
}
```

</details>

### Challenge 2: Why Does Calling `vouchers.pop()` on a `SharedArray` Throw an Error?

A developer tries `const v = vouchers.pop()` on a `SharedArray` to guarantee single-use vouchers, and the script crashes. Why?

<details>
<summary>Show solution</summary>

`SharedArray` is **immutable / read-only** so concurrent VU goroutines can safely share one memory copy without expensive locks. To claim each item exactly once, use deterministic indexing with **`vouchers[exec.scenario.iterationInTest]`** paired with the `shared-iterations` executor.

</details>

## Summary

- Always wrap JSON/CSV file parsing inside **`SharedArray`** so RAM usage stays constant regardless of VU count.
- Use **`k6/execution`** (`exec.vu.idInTest`, `exec.scenario.iterationInTest`) for collision-free data distribution.
- Pass URLs, secrets, and load parameters via **`__ENV`** so one script runs smoothly across local, staging, and CI.

Next: [Scenarios, Executors, and the 6 Load Test Types (Smoke, Load, Stress, Spike, Soak, Breakpoint)](/en/blog/k6-dasar-04-scenarios-executors-load-profiles).
