---
title: "Testing Auth (JWT + Auto Refresh & HttpOnly Cookies), WebSockets, and gRPC in k6"
---

# Testing Auth (JWT + Auto Refresh & HttpOnly Cookies), WebSockets, and gRPC in k6

Real-world systems rarely consist only of public `GET /products` routes. Most APIs enforce **JWT + Refresh Tokens** or **`HttpOnly` Cookies**, alongside real-time **WebSockets** and internal **gRPC** microservices. In this chapter we test all of them directly inside Grafana k6!

## 1. High-Performance JWT Auth: Never Log In on Every Iteration!

A classic load-testing mistake is calling `POST /auth/login` inside every VU iteration. Because login hashes passwords with `bcrypt` (intentionally CPU-heavy for security), your API CPU saturates at 100% hashing passwords before your actual business endpoints (`/todos`, `/orders`) ever see real throughput!

### Production Pattern: Per-VU Token Cache + Automatic `401` Refresh

Each VU logs in **once**, caches `accessToken` in its isolated VU scope, and refreshes automatically only when a `401` arrives:

```javascript
import http from 'k6/http';
import { check } from 'k6';
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080/api/v1';
const users = new SharedArray('users', () => JSON.parse(open('./data/users.json')));

// Scoped privately to each VU across all of its iterations!
let cachedToken = null;
let cachedRefreshToken = null;

function ensureAuthenticated() {
  if (cachedToken) return cachedToken;

  const user = users[(exec.vu.idInTest - 1) % users.length];
  const res = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ email: user.email, password: user.password }),
    { headers: { 'Content-Type': 'application/json' }, tags: { endpoint: 'login' } }
  );

  check(res, { 'login 200': (r) => r.status === 200 });
  cachedToken = res.json('data.access_token');
  cachedRefreshToken = res.json('data.refresh_token');
  return cachedToken;
}

function requestWithAutoRefresh(url, tags) {
  let token = ensureAuthenticated();
  let res = http.get(url, {
    headers: { Authorization: `Bearer ${token}` },
    tags,
  });

  // On 401 expiry, refresh once and replay the request!
  if (res.status === 401 && cachedRefreshToken) {
    const refreshRes = http.post(
      `${BASE_URL}/auth/refresh`,
      JSON.stringify({ refresh_token: cachedRefreshToken }),
      { headers: { 'Content-Type': 'application/json' }, tags: { endpoint: 'refresh' } }
    );
    if (refreshRes.status === 200) {
      cachedToken = refreshRes.json('data.access_token');
      cachedRefreshToken = refreshRes.json('data.refresh_token');
      res = http.get(url, {
        headers: { Authorization: `Bearer ${cachedToken}` },
        tags,
      });
    }
  }
  return res;
}

export default function () {
  const res = requestWithAutoRefresh(`${BASE_URL}/todos`, { endpoint: 'list_todos' });
  check(res, { 'todos 200': (r) => r.status === 200 });
}
```

## 2. Testing `HttpOnly` Cookie Auth (`http.cookieJar()`)

What if your backend (such as a secure ReactTS SPA + Go REST API) stores JWTs inside **`HttpOnly` Cookies** (`Set-Cookie`)?

Great news: **every VU in k6 has its own built-in Cookie Jar (`http.cookieJar()`)** just like a browser!

- When `POST /auth/login` responds with `Set-Cookie: access_token=...; HttpOnly; Path=/`, k6 automatically stores it in that VU's jar and sends it on subsequent requests within that iteration.
- **Important gotcha**: by default, k6 **resets the Cookie Jar at the start of every new iteration**! To keep the authenticated session alive across iterations without logging in repeatedly, save `jar.cookiesForURL(BASE_URL)` and restore it on the next iteration:

```javascript
import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
let savedCookies = null;

export default function () {
  const jar = http.cookieJar();

  if (!savedCookies) {
    const loginRes = http.post(
      `${BASE_URL}/api/v1/auth/login`,
      JSON.stringify({ email: 'demo@example.com', password: 'Password123!' }),
      { headers: { 'Content-Type': 'application/json' }, tags: { endpoint: 'login' } }
    );
    check(loginRes, { 'cookie login 200': (r) => r.status === 200 });
    savedCookies = jar.cookiesForURL(BASE_URL);
  } else {
    // Restore cached session cookies into this iteration's jar
    for (const [name, values] of Object.entries(savedCookies)) {
      if (values.length > 0) {
        jar.set(BASE_URL, name, values[0]);
      }
    }
  }

  const profileRes = http.get(`${BASE_URL}/api/v1/profile`, {
    tags: { endpoint: 'profile' },
  });
  check(profileRes, { 'profile 200 with HttpOnly cookie': (r) => r.status === 200 });
}
```

## 3. Load Testing Real-Time WebSockets (`k6/ws`)

For live chat, notifications, or price tickers, use **`k6/ws`** to sustain thousands of concurrent WebSocket connections while measuring message round-trip latency:

```javascript
import ws from 'k6/ws';
import { check } from 'k6';
import { Trend } from 'k6/metrics';

const wsMessageLatency = new Trend('ws_roundtrip_ms', true);

export const options = {
  vus: 50,
  duration: '30s',
  thresholds: {
    ws_roundtrip_ms: ['p(95)<120'],
    checks: ['rate>0.99'],
  },
};

export default function () {
  const url = __ENV.WS_URL || 'wss://echo.websocket.events';
  let sentAt = 0;

  const res = ws.connect(url, { tags: { endpoint: 'ws_chat' } }, function (socket) {
    socket.on('open', () => {
      // Send ping every 2 seconds while connected
      socket.setInterval(() => {
        sentAt = Date.now();
        socket.send(JSON.stringify({ type: 'ping', ts: sentAt }));
      }, 2000);
    });

    socket.on('message', (msg) => {
      if (sentAt > 0 && msg.includes('ping')) {
        wsMessageLatency.add(Date.now() - sentAt);
      }
    });

    socket.on('error', (e) => {
      console.error('WS error:', e.error());
    });

    // Gracefully close connection after 10 seconds
    socket.setTimeout(() => {
      socket.close();
    }, 10000);
  });

  check(res, { 'WebSocket handshake 101': (r) => r && r.status === 101 });
}
```

## 4. Load Testing gRPC Microservices (`k6/net/grpc`)

k6 ships a native **gRPC client** out of the box! Load your `.proto` schema in init context and invoke unary RPCs directly:

```javascript
import grpc from 'k6/net/grpc';
import { check, sleep } from 'k6';

const client = new grpc.Client();
// MUST load .proto definitions inside init context!
client.load(['./proto'], 'todo.proto');

export const options = {
  vus: 20,
  duration: '30s',
  thresholds: {
    grpc_req_duration: ['p(95)<80'],
  },
};

export default function () {
  client.connect(__ENV.GRPC_ADDR || 'localhost:50051', {
    plaintext: true, // set false when using TLS
  });

  const payload = { user_id: 'usr-101', limit: 20 };
  const params = {
    metadata: { authorization: `Bearer ${__ENV.TOKEN}` },
    tags: { service: 'todo_grpc' },
  };

  const response = client.invoke('todo.TodoService/ListTodos', payload, params);

  check(response, {
    'gRPC status is OK': (r) => r && r.status === grpc.StatusOK,
    'items array exists': (r) => Array.isArray(r.message.items),
  });

  client.close();
  sleep(0.5);
}
```

## Official Documentation References

- [Cookies & Cookie Jar (`http.cookieJar`)](https://grafana.com/docs/k6/latest/using-k6/cookies/)
- [WebSockets Module (`k6/ws`)](https://grafana.com/docs/k6/latest/javascript-api/k6-ws/)
- [gRPC Module (`k6/net/grpc`)](https://grafana.com/docs/k6/latest/javascript-api/k6-net-grpc/)

## Challenges

### Challenge 1: Why Is Storing `let cachedToken` at the Top of a Script Safe From Cross-VU Race Conditions?

Will 50 concurrent VUs overwrite each other's `let cachedToken` variable?

<details>
<summary>Show solution</summary>

**No!** Every Virtual User in k6 executes inside its own completely isolated Sobek JS VM. Top-level variables like `let cachedToken` belong privately to each VU: VU #1 only ever reads and mutates its own copy, completely isolated from VUs #2 through #50.

</details>

### Challenge 2: Why Must `client.load(['./proto'], 'todo.proto')` Live in Init Context?

What happens if you call `client.load(...)` inside `export default function()`?

<details>
<summary>Show solution</summary>

k6 throws an error because reading local filesystem files (`.proto`, `.json`, `.csv`, images) is restricted strictly to **Init Context** so disk I/O never skews live request latency metrics.

</details>

## Summary

- Cache JWTs per VU with automatic `401` refresh so `bcrypt` login hashing does not distort business API benchmarks.
- Use `http.cookieJar()` to preserve **`HttpOnly` Cookie** sessions cleanly across VU iterations.
- Benchmark WebSockets via **`k6/ws`** and gRPC services via **`k6/net/grpc`** using the same unified tool.

Next: [k6 Browser Testing & Hybrid Performance Testing (Backend Load + Frontend Core Web Vitals)](/en/blog/k6-dasar-07-browser-testing-hybrid-core-web-vitals).
