---
title: "Menguji Auth (JWT + Auto Refresh & HttpOnly Cookie), WebSocket, dan gRPC di k6"
---

# Menguji Auth (JWT + Auto Refresh & HttpOnly Cookie), WebSocket, dan gRPC di k6

Aplikasi modern tidak hanya berupa endpoint publik `GET /products`. Hampir semua API nyata dilindungi **JWT + Refresh Token** atau **HttpOnly Cookie**, ditambah fitur real-time memakai **WebSocket** dan komunikasi antar microservice via **gRPC**. Di bagian ini kita mempraktikkan semuanya langsung di Grafana k6!

## 1. Pola Auth JWT Performa Tinggi: Jangan Login di Setiap Iterasi!

Kesalahan fatal saat menguji endpoint terproteksi adalah menaruh `POST /auth/login` di setiap iterasi VU! Jika endpoint login memakai `bcrypt` (yang sengaja lambat demi keamanan), CPU server langsung habis 100% hanya untuk hashing password, sehingga endpoint bisnis (`/todos`, `/orders`) tidak pernah teruji pada RPS sebenarnya.

### Solusi Profesional: Token Cache per VU + Auto Refresh Saat `401`

Setiap VU login **1 kali saja** (lalu menyimpan `accessToken` di variabel lokal VU) dan hanya memanggil `/auth/refresh` atau login ulang saat token kedaluwarsa (`401`):

```javascript
import http from 'k6/http';
import { check } from 'k6';
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080/api/v1';
const users = new SharedArray('users', () => JSON.parse(open('./data/users.json')));

// Variabel ini hidup di memori masing-masing VU selama seluruh iterasi!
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

  // Jika token kadaluwarsa (401), refresh otomatis lalu retry 1x!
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

## 2. Menguji Auth Berbasis `HttpOnly` Cookie (`http.cookieJar()`)

Bagaimana jika backend kamu (seperti SPA ReactTS + Go API yang aman) menyimpan JWT di dalam **`HttpOnly` Cookie** (`Set-Cookie`)?

Kabar baiknya: **setiap VU di k6 otomatis punya Cookie Jar tersendiri (`http.cookieJar()`)** yang bekerja persis seperti browser!

- Saat `POST /auth/login` mengembalikan `Set-Cookie: access_token=...; HttpOnly; Path=/`, k6 otomatis menyimpannya di jar milik VU tersebut dan mengirimkannya kembali pada request berikutnya dalam iterasi yang sama.
- **Catatan penting**: secara default, k6 **mengosongkan Cookie Jar di awal setiap iterasi baru**! Jika ingin mempertahankan sesi cookie lintas iterasi (agar VU tidak login terus), simpan nilai cookie dari `http.cookieJar().cookiesForURL(BASE_URL)` atau set ulang cookie jar secara eksplisit:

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
    // Pulihkan cookie sesi dari iterasi sebelumnya ke jar iterasi ini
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

## 3. Menguji WebSocket Real-Time (`k6/ws`)

Untuk fitur chat, notifikasi live, atau harga saham real-time, gunakan modul bawaan **`k6/ws`** untuk menguji ribuan koneksi WebSocket persisten sekaligus mengukur round-trip latency pesan:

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
      // Kirim ping setiap 2 detik selama koneksi hidup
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

    // Tutup koneksi dengan rapi setelah 10 detik
    socket.setTimeout(() => {
      socket.close();
    }, 10000);
  });

  check(res, { 'WebSocket handshake 101': (r) => r && r.status === 101 });
}
```

## 4. Menguji Microservice gRPC (`k6/net/grpc`)

k6 juga punya client **gRPC native** tanpa library tambahan! Kamu cukup memuat file `.proto` di init context lalu memanggil RPC method langsung:

```javascript
import grpc from 'k6/net/grpc';
import { check, sleep } from 'k6';

const client = new grpc.Client();
// Load definisi .proto WAJIB di init context!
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
    plaintext: true, // set false jika memakai TLS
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

## Referensi Dokumentasi Resmi

- [Cookies & Cookie Jar (`http.cookieJar`)](https://grafana.com/docs/k6/latest/using-k6/cookies/)
- [WebSockets Module (`k6/ws`)](https://grafana.com/docs/k6/latest/javascript-api/k6-ws/)
- [gRPC Module (`k6/net/grpc`)](https://grafana.com/docs/k6/latest/javascript-api/k6-net-grpc/)

## Challenge

### Challenge 1: Kenapa Menyimpan Token di Variabel Global VU (`let cachedToken`) Aman dari Race Condition Antar VU?

Apakah 50 VU saling menimpa variabel `let cachedToken = null` di script k6?

<details>
<summary>Lihat solusi</summary>

**Tidak!** Di k6, setiap Virtual User berjalan di dalam JavaScript runtime (VM Sobek) yang **terisolasi penuh satu sama lain**. Variabel `let cachedToken` yang dideklarasikan di top-level file menjadi milik eksklusif masing-masing VU. VU #1 hanya membaca dan menulis `cachedToken` miliknya sendiri, begitu juga VU #2 hingga VU #50.

</details>

### Challenge 2: Kenapa `client.load(['./proto'], 'todo.proto')` Harus di Init Context?

Apa yang terjadi jika `client.load(...)` dipanggil di dalam `export default function()`?

<details>
<summary>Lihat solusi</summary>

k6 akan melempar error karena pembacaan file dari disk lokal (`.proto`, `.json`, `.csv`, gambar) hanya diizinkan di **Init Context** agar tidak terjadi I/O disk berulang yang merusak akurasi pengukuran latency saat test berjalan.

</details>

## Ringkasan

- Gunakan **token cache per VU + auto-refresh saat `401`** agar test tidak terhambat bottleneck `bcrypt` di endpoint login.
- Manfaatkan `http.cookieJar()` untuk menjaga sesi **`HttpOnly` Cookie** lintas iterasi VU.
- Uji koneksi real-time WebSocket dengan **`k6/ws`** dan microservice gRPC langsung dengan **`k6/net/grpc`** dalam satu tool yang sama.

Lanjut ke [k6 Browser Testing & Hybrid Performance Testing (Backend Load + Frontend Core Web Vitals)](/blog/k6-dasar-07-browser-testing-hybrid-core-web-vitals).
