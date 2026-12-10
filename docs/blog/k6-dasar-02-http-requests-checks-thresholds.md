---
title: "HTTP Requests Lengkap (GET, POST, PUT, DELETE, Multipart Upload), Checks, dan Thresholds (SLO/SLA)"
---

# HTTP Requests Lengkap (GET, POST, PUT, DELETE, Multipart Upload), Checks, dan Thresholds (SLO/SLA)

Setelah bisa menjalankan script pertama, sekarang saatnya menguasai tulang punggung pengujian API di k6: mengirim semua metode HTTP (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `http.batch` paralel, hingga **upload file multipart**), memvalidasi respon dengan **`check()`**, dan memasang gerbang lulus/gagal otomatis (**`thresholds`**) berbasis SLO/SLA.

## 1. Mengirim Semua Metode HTTP + Headers, Params, & Timeout

Modul `k6/http` mendukung seluruh metode REST API secara lengkap:

```javascript
import http from 'k6/http';
import { URL } from 'https://jslib.k6.io/url/1.0.0/index.js';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080/api/v1';

export default function () {
  // 1. GET dengan Query String yang aman (URL helper)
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
    title: 'Belajar Load Testing k6',
    description: 'Menguji endpoint POST dengan threshold p95',
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${__ENV.TOKEN}`,
    },
    tags: { endpoint: 'create_todo' },
  };

  const createRes = http.post(`${BASE_URL}/todos`, payload, params);
  const todoId = createRes.json('data.id'); // JSONPath dot notation bawaan k6!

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

> **Trik Keren `res.json('data.id')`**: k6 mendukung selector jalur JSON bawaan (GJSON syntax) langsung di `res.json('data.items.0.title')` sehingga lebih cepat daripada mem-parsing seluruh string JSON besar berulang kali!

## 2. Mengirim Request Paralel dengan `http.batch()`

Saat browser membuka dashboard web, browser tidak memanggil endpoint satu per satu secara serial, melainkan memanggil `/profile`, `/todos`, dan `/notifications` **secara paralel**. Gunakan `http.batch()`:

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

## 3. Menguji Upload File Binary (`multipart/form-data`)

Untuk menguji endpoint upload gambar avatar atau dokumen PDF, **selalu baca file di init context** menggunakan `open(path, 'b')` (mode binary) dan bungkus dengan `http.file()`:

```javascript
import http from 'k6/http';
import { check } from 'k6';

// WAJIB di init context (sekali load, bukan di dalam default function!)
const avatarBin = open('./fixtures/sample-avatar.png', 'b');

export default function () {
  const formData = {
    name: 'Tegar Performance Test',
    avatar: http.file(avatarBin, 'sample-avatar.png', 'image/png'),
  };

  // JANGAN set header 'Content-Type: multipart/form-data' secara manual!
  // k6 otomatis mengisinya lengkap beserta boundary string yang valid.
  const res = http.put('http://localhost:8080/api/v1/profile', formData, {
    headers: { Authorization: `Bearer ${__ENV.TOKEN}` },
    tags: { endpoint: 'upload_avatar' },
  });

  check(res, {
    'upload status 200': (r) => r.status === 200,
    'avatar_url terisi': (r) => Boolean(r.json('data.avatar_url')),
  });
}
```

## 4. Perbedaan Kritis `check()` vs `thresholds`

Pemula sering bingung: *"Kenapa `check()` gagal tapi k6 tetap keluar dengan exit code 0 (hijau di CI)?"*

- **`check()`** adalah **assert lunak (non-blocking)**: mencatat persentase lolos/gagal ke metrik `checks`, **TIDAK** membuat exit code k6 menjadi gagal.
- **`thresholds`** adalah **kontrak SLO/SLA keras**: jika satu saja threshold dilanggar, k6 menandai test **FAILED** dan keluar dengan **exit code `99`** (otomatis menggagalkan pipeline CI/CD!).

### Contoh Konfigurasi Thresholds Profesional (Per Endpoint + Abort on Fail)

```javascript
export const options = {
  vus: 20,
  duration: '30s',
  thresholds: {
    // 1. Global error rate harus di bawah 1%
    http_req_failed: ['rate<0.01'],

    // 2. Global latency p95 < 300ms dan p99 < 700ms
    http_req_duration: ['p(95)<300', 'p(99)<700'],

    // 3. Minimal 99% seluruh check() harus lolos
    checks: ['rate>0.99'],

    // 4. Threshold khusus per tag endpoint!
    'http_req_duration{endpoint:list_todos}': ['p(95)<150'],
    'http_req_duration{endpoint:upload_avatar}': ['p(95)<800'],

    // 5. Hentikan test lebih awal jika error tembus 10% (hindari membakar server yang sudah down!)
    'http_req_failed{endpoint:create_todo}': [
      { threshold: 'rate<0.10', abortOnFail: true, delayAbortEval: '10s' },
    ],
  },
};
```

## 5. Mengatur Status HTTP yang Dianggap Sukses (`expectedStatuses`)

Secara default, k6 menganggap status `200`-`399` sukses dan `4xx`/`5xx` sebagai `http_req_failed`. Bagaimana jika kamu sengaja membuat skenario negative testing (misal menguji login password salah yang memang harus mengembalikan `401`)?

Gunakan `http.expectedStatuses()` agar respon `401` pada skenario negatif tidak mencemari metrik error rate:

```javascript
import http from 'k6/http';

const loginNegativeCallback = http.expectedStatuses(401);

export default function () {
  const res = http.post(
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

## Referensi Dokumentasi Resmi

- [k6 HTTP Requests (`k6/http`)](https://grafana.com/docs/k6/latest/javascript-api/k6-http/)
- [HTTP Batch & Multipart File Uploads](https://grafana.com/docs/k6/latest/examples/data-uploads/)
- [Checks Documentation](https://grafana.com/docs/k6/latest/using-k6/checks/)
- [Thresholds & Abort on Fail](https://grafana.com/docs/k6/latest/using-k6/thresholds/)

## Challenge

### Challenge 1: Threshold Per Endpoint + Global Checks

Tuliskan blok `options.thresholds` yang memastikan:
1. Seluruh `checks` minimal `99.5%` lolos.
2. Endpoint bertag `endpoint:checkout` memiliki `p(95) < 400ms` dan `p(99) < 900ms`.
3. Jika global `http_req_failed` melewati `5%`, test langsung dibatalkan otomatis setelah 15 detik evaluasi.

<details>
<summary>Lihat solusi</summary>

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

### Challenge 2: Kenapa Upload Multipart Gagal Saat Kita Menulis Header `Content-Type: multipart/form-data` Secara Manual?

Jelaskan penyebab server menolak request upload ketika header `Content-Type: multipart/form-data` diisi manual di `http.post()`.

<details>
<summary>Lihat solusi</summary>

Format standar HTTP `multipart/form-data` **wajib menyertakan parameter `boundary`** (contoh: `Content-Type: multipart/form-data; boundary=----k6Boundary12345`) agar parser server tahu batas pemisah antar field dan binary file. Ketika kita menimpa header `Content-Type` secara manual tanpa boundary, server gagal mem-parsing body. Biarkan k6 menggenerasi header `Content-Type` beserta boundary-nya secara otomatis!

</details>

## Ringkasan

- Gunakan `http.get/post/put/del`, `http.batch()` untuk request paralel, dan `open(file, 'b')` + `http.file()` untuk upload file multipart.
- `check()` memvalidasi kebenaran fungsional respon, sedangkan **`thresholds`** menegakkan kontrak SLO/SLA dan menghasilkan exit code `99` jika gagal.
- Selalu pasangkan **`tags`** (`{ endpoint: '...' }`) pada request agar threshold bisa dibuat presisi per endpoint, dan gunakan `abortOnFail` untuk mencegah test terus menggempur server yang sudah tumbang.

Lanjut ke [Manajemen Data Uji Nyata: SharedArray, CSV/JSON, Parameterisasi Unik per VU, dan Environment Variables](/blog/k6-dasar-03-test-data-sharedarray-csv-faker-env).
