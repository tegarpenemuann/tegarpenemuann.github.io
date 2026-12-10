---
title: "Custom Metrics (Trend, Rate, Counter, Gauge), Groups, Tags, dan Struktur Proyek Modular"
---

# Custom Metrics (`Trend`, `Rate`, `Counter`, `Gauge`), Groups, Tags, dan Struktur Proyek Modular

Saat proyek load testing berkembang dari 1 file menjadi puluhan endpoint lintas microservice, kamu butuh lebih dari sekadar `http_req_duration`. Di bagian ini kita membahas **4 tipe Custom Metrics** untuk mengukur KPI bisnis, **`group()`**, solusi anti-ledakan **High Cardinality Tags**, serta **struktur proyek modular + dukungan TypeScript native di k6**.

## 1. 4 Tipe Custom Metrics di `k6/metrics`

Selain metrik HTTP bawaan, kamu bisa membuat metrik kustom untuk melacak hal spesifik domain bisnis:

1. **`Counter`**: angka kumulatif yang terus bertambah (contoh: jumlah order sukses, jumlah stok habis).
2. **`Gauge`**: nilai terakhir, min, dan max (contoh: sisa stok barang saat ini, ukuran payload terbesar).
3. **`Rate`**: persentase kejadian bernilai `true` (contoh: rasio cache hit, tingkat keberhasilan alur bisnis checkout).
4. **`Trend`**: distribusi statistik (`min`, `avg`, `med`, `p(90)`, `p(95)`, `max`) untuk mengukur durasi kustom (contoh: total durasi alur login + create + verify).

```javascript
import http from 'k6/http';
import { check, group } from 'k6';
import { Counter, Gauge, Rate, Trend } from 'k6/metrics';

// Deklarasi Custom Metrics WAJIB di init context
const ordersCreated = new Counter('biz_orders_created');
const cacheHitRate = new Rate('biz_cache_hit_rate');
const latestStock = new Gauge('biz_latest_stock');
const checkoutFlowDuration = new Trend('biz_checkout_duration', true); // true = format waktu (ms)

export const options = {
  vus: 10,
  duration: '20s',
  thresholds: {
    biz_cache_hit_rate: ['rate>0.80'],          // minimal 80% cache hit
    biz_checkout_duration: ['p(95)<600'],       // total durasi alur checkout < 600ms
    biz_orders_created: ['count>50'],           // minimal 50 order tercipta
  },
};

export default function () {
  const start = Date.now();

  group('01_Browse_Product', () => {
    const res = http.get('http://localhost:8080/api/v1/products/42', {
      tags: { name: 'GET /products/:id' },
    });
    // Catat apakah header X-Cache bernilai HIT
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

## 2. Jebakan Mematikan: High Cardinality URL & Solusi `http.url`

Bayangkan kamu memanggil `GET /api/v1/todos/${id}` untuk **50.000 ID berbeda**. Secara default, k6 memberi tag `name` berupa URL lengkapnya (`/api/v1/todos/1`, `/api/v1/todos/2`, ..., `/api/v1/todos/50000`).

Akibatnya:
- Prometheus / InfluxDB langsung meledak membuat **50.000 time-series terpisah** (**High Cardinality Explosion**) hingga kehabisan RAM!

**Solusi bersih di k6**: gunakan tagged template literal **`http.url`** (otomatis menormalisasi tag `name` menjadi `/api/v1/todos/${}`) atau pasang `tags: { name: '...' }` secara eksplisit!

```javascript
import http from 'k6/http';

export default function () {
  const id = Math.floor(Math.random() * 50000);

  // Otomatis men-tag name = "http://localhost:8080/api/v1/todos/${}"
  const res = http.get(http.url`http://localhost:8080/api/v1/todos/${id}`);
}
```

## 3. Struktur Folder Proyek k6 Skala Tim (Modular & Reusable)

Hindari menumpuk 1.000 baris kode di satu file `test.js`. Pisahkan berdasarkan tanggung jawab agar komponen client & flow bisa dipakai ulang untuk Smoke, Load, Stress, dan Soak Test:

```text
loadtests/
├── data/
│   └── users.json
├── fixtures/
│   └── avatar.png
├── src/
│   ├── config/
│   │   ├── env.js           # BASE_URL, timeout, kredensial dari __ENV
│   │   └── profiles.js      # Preset stages: smoke, load, stress, spike, soak
│   ├── clients/
│   │   ├── authClient.js    # Wrapper HTTP /auth/login, /auth/refresh
│   │   └── todoClient.js    # Wrapper HTTP /todos CRUD
│   ├── flows/
│   │   └── todoJourney.js   # Alur bisnis: login -> list -> create -> delete
│   └── tests/
│       ├── smoke.test.js
│       ├── load.test.js
│       └── spike.test.js
└── package.json
```

### Contoh `src/config/profiles.js` (1 Script untuk Semua Profil!)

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

Lalu di file test utama, cukup pilih profil lewat CLI:

```bash
k6 run -e PROFILE=smoke src/tests/main.test.js
k6 run -e PROFILE=stress src/tests/main.test.js
```

## 4. Menulis Script k6 dengan TypeScript Native

Sejak Grafana k6 v0.52+, k6 sudah memiliki **dukungan TypeScript native (strip types otomatis)** tanpa perlu setup webpack/babel rumit! Kamu cukup menginstal `@types/k6` untuk autocomplete VS Code:

```bash
npm init -y
npm install -D @types/k6
```

Lalu tulis langsung file `smoke.test.ts`:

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

Jalankan langsung:

```bash
k6 run smoke.test.ts
```

## Referensi Dokumentasi Resmi

- [Custom Metrics (`Counter`, `Gauge`, `Rate`, `Trend`)](https://grafana.com/docs/k6/latest/using-k6/metrics/create-custom-metrics/)
- [Tags and Groups (`http.url` & Cardinality)](https://grafana.com/docs/k6/latest/using-k6/tags-and-groups/)
- [Using TypeScript in k6](https://grafana.com/docs/k6/latest/using-k6/javascript-typescript-compatibility-mode/#typescript)

## Challenge

### Challenge 1: Buat Custom Metric `Rate` untuk Melacak Rasio Respon "Stok Habis" (`409 Conflict`)

Dalam simulasi flash sale, saat stok habis server mengembalikan status `409`. Buat custom metric `outOfStockRate` bertipe `Rate` dan tambahkan `http.expectedStatuses(201, 409)` agar respon `409` tidak dihitung sebagai server error (`http_req_failed`).

<details>
<summary>Lihat solusi</summary>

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

### Challenge 2: Perbaiki Bug High Cardinality pada Endpoint Dinamis

Pada kode `http.get(\`${BASE}/orders/${orderId}/items/${itemId}\`)`, bagaimana mencegah 100.000 kombinasi URL membengkakkan memori Prometheus?

<details>
<summary>Lihat solusi</summary>

Gunakan tagged template **`http.url`** atau pasang `tags.name` statis:

```javascript
// Cara 1: http.url template literal
http.get(http.url`${BASE}/orders/${orderId}/items/${itemId}`);

// Cara 2: eksplisit tags.name
http.get(`${BASE}/orders/${orderId}/items/${itemId}`, {
  tags: { name: 'GET /orders/:orderId/items/:itemId' },
});
```

</details>

## Ringkasan

- Gunakan 4 custom metrics (`Counter`, `Gauge`, `Rate`, `Trend`) untuk mengukur KPI bisnis dan memasukkannya ke `thresholds`.
- Cegah ledakan cardinality di time-series database dengan **`http.url`** atau `tags: { name: '...' }` pada semua endpoint berparameter ID.
- Pisahkan `config`, `clients`, `flows`, dan `tests` dalam folder modular, dan manfaatkan **TypeScript native k6** + `@types/k6`.

Lanjut ke [Menguji Auth (JWT + Auto Refresh & HttpOnly Cookie), WebSocket, dan gRPC di k6](/blog/k6-dasar-06-auth-jwt-cookie-websocket-grpc).
