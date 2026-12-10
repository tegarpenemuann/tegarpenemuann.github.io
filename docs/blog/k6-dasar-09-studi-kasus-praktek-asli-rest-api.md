---
title: "Praktek Asli End-to-End: Load Testing REST API Nyata (Auth JWT, CRUD Todo, Upload Avatar, & Analisis Bottleneck)"
---

# Praktek Asli End-to-End: Load Testing REST API Nyata (Auth JWT, CRUD Todo, Upload Avatar, & Analisis Bottleneck)

Saatnya praktek sungguhan dari ujung ke ujung! Di bagian ini kita akan menguji **REST API nyata** (seperti [Go Clean Architecture REST API + PostgreSQL Docker](/blog/golang-clean-api-01-setup-clean-arch) yang memiliki endpoint Auth JWT, CRUD Todo, dan Upload Avatar) dengan skenario realistis multi-workload, lalu membongkar **4 bottleneck paling sering ditemukan di dunia nyata** beserta cara membuktikan perbaikannya (*Before vs After*)!

## 1. Menyiapkan Target API (Pakai Go API Asli atau Target Lokal Cepat)

Jika kamu sudah menjalankan proyek Go Clean Architecture REST API kita sebelumnya di `http://localhost:8080`, kamu bisa langsung mengujinya! Jika belum dan ingin langsung mencoba di laptop dalam 10 detik, jalankan target resmi Grafana **`quickpizza`** secara lokal via Docker:

```bash
docker run --rm -p 3333:3333 ghcr.io/grafana/quickpizza:latest
```

Pada contoh di bawah ini kita memakai struktur endpoint lengkap Go Clean Architecture API (`http://localhost:8080/api/v1`) dengan 3 alur bisnis nyata yang berjalan paralel:
1. **`setup()`**: mendaftarkan pool 20 akun test (`POST /auth/register`) & mengambil pasangan JWT mereka sekali saja.
2. **Scenario 1 (`todo_crud_flow` - Open Model `ramping-arrival-rate`)**: simulasi user normal: List Todos -> Create Todo -> Update Todo -> Delete Todo.
3. **Scenario 2 (`avatar_upload_flow` - `constant-vus`)**: simulasi user mengganti foto profil multipart (`PUT /profile`).
4. **Scenario 3 (`spike_read_flow` - `ramping-arrival-rate`)**: simulasi lonjakan baca cepat (`GET /todos`) di tengah tes.

## 2. Struktur File Praktek Asli

```text
k6-e2e-practice/
├── fixtures/
│   └── avatar.png           # gambar kecil ~20 KB untuk uji upload
├── src/
│   ├── clients/
│   │   └── apiClient.js     # helper HTTP + auto-tag endpoint
│   └── tests/
│       └── e2e-load.test.js # script multi-scenario lengkap + handleSummary
└── reports/                 # hasil report HTML & JSON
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

// Baca binary gambar 1x di init context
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

// Setup 1x: siapkan 20 akun test dan token JWT-nya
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
    throw new Error(`Gagal login ke ${BASE_URL}. Pastikan API server sudah berjalan!`);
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
    const res = api.createTodo(token, `Task ${unique}`, 'Dibuat oleh k6 E2E load test');
    const ok = check(res, {
      'create 201': (r) => r.status === 201,
      'id returned': (r) => Boolean(r.json('data.id')),
    });
    if (ok) createdId = res.json('data.id');
  });

  if (createdId) {
    group('03_Update_And_Delete_Todo', () => {
      const upd = api.updateTodo(token, createdId, 'Task Selesai', true);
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
  console.log(`Selesai menguji dengan ${data.accounts.length} akun paralel.`);
}
```

### C. Menjalankan Praktek Asli Lengkap dengan Live Dashboard & HTML Report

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

## 3. Cara Membaca Gejala & Mendiagnosis 4 Bottleneck Paling Umum

Menjalankan load test baru setengah pekerjaan; kemampuan **membaca penyebab bottleneck** adalah nilai tambah sesungguhnya:

| Gejala di Grafik k6 | Penyebab Paling Mungkin di Backend/DB | Cara Memperbaiki |
|---|---|---|
| `http_req_waiting` (TTFB) melompat tajam saat RPS > 50, CPU API rendah, tapi DB penuh | **Missing Composite Index** di PostgreSQL (Seq Scan pada `WHERE user_id = ? ORDER BY created_at DESC`) | Buat index `CREATE INDEX idx_todos_user_created ON todos(user_id, created_at DESC)` lalu uji ulang! |
| `http_req_duration` antre naik linear & muncul timeout `500/503` saat spike | **Database Connection Pool terlalu kecil** (misal `MaxOpenConns(5)`) atau koneksi tidak di-close | Tuning `SetMaxOpenConns`, `SetMaxIdleConns`, atau pasang **PgBouncer** |
| Endpoint `/auth/login` saja yang lambat & CPU API mentok 100% | **`bcrypt` cost terlalu tinggi** (misal cost 14 memakan >500ms/request!) | Pakai cost 10-12 yang seimbang + rate limiter + jangan panggil login di tiap request |
| `upload_avatar` membuat seluruh endpoint lain ikut melambat | **Disk I/O synchronous / image resize blocking** di thread request utama | Batasi ukuran file, streaming langsung ke object storage (S3/MinIO), atau offloading resize ke RabbitMQ worker! |

## 4. Siklus Wajib: Before vs After Optimization

Selalu dokumentasikan perbandingan objektif setelah melakukan optimasi:

```text
Metrik (Target 100 RPS)     | Baseline (Before) | After Index + Pool Tuning | Delta
----------------------------+-------------------+---------------------------+--------
list_todos p(95)            | 412 ms            | 28 ms                     | -93.2%
create_todo p(95)           | 195 ms            | 41 ms                     | -79.0%
http_req_failed             | 3.40%             | 0.00%                     | -100%
Max Throughput (RPS)        | 64 req/s          | 215 req/s                 | +3.36x
```

## Referensi Dokumentasi Resmi

- [k6 Running Large Tests & Realistic Workloads](https://grafana.com/docs/k6/latest/testing-guides/running-large-tests/)
- [Automated Performance Testing Best Practices](https://grafana.com/docs/k6/latest/testing-guides/automated-performance-testing/)

## Challenge

### Challenge 1: Kenapa Kita Menghapus Todo yang Baru Dibuat di Akhir `runTodoCrudFlow`?

Apa yang terjadi pada hasil **Soak Test 4 jam** jika script `createTodo` terus-menerus menambah jutaan baris ke tabel `todos` tanpa pernah menghapus atau meresetnya?

<details>
<summary>Lihat solusi</summary>

Tabel `todos` dan ukuran index akan terus membengkak tanpa batas, membuat `listTodos` melambat dari menit ke menit bukan karena bug performa kode, melainkan karena pertumbuhan dataset tak terkendali (dan berisiko memenuhi disk staging!). Membersihkan data uji di dalam flow (Create -> Update -> Delete) atau saat `teardown()` menjaga kondisi dataset tetap konsisten dan dapat direproduksi.

</details>

### Challenge 2: Tambahkan Check Waktu Respon Khusus pada `runReadSpikeFlow`

Bagaimana memastikan ketika terjadi Read Spike 100 RPS, setiap respon `GET /todos` bukan hanya berstatus `200`, tetapi juga mengembalikan array `data` yang valid dan `timings.duration < 200`?

<details>
<summary>Lihat solusi</summary>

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

## Ringkasan

- Bangun pengujian E2E nyata dengan memisahkan **API Client**, **`setup()` account pool**, dan **multi-scenario paralel** (CRUD + Upload Multipart + Read Spike).
- Selalu baca korelasi antara `http_req_waiting`, error rate, CPU, dan database query plan (`EXPLAIN ANALYZE`) untuk menemukan akar bottleneck.
- Buktikan setiap optimasi backend/DB secara objektif lewat tabel **Before vs After**.

Lanjut ke [CI/CD Regression Gate (GitHub Actions), Distributed Execution (k6 Operator Kubernetes), & Troubleshooting Produksi](/blog/k6-dasar-10-cicd-github-actions-distributed-tuning).
