---
title: "Manajemen Data Uji Nyata: SharedArray, CSV/JSON, Parameterisasi Unik per VU, dan Environment Variables"
---

# Manajemen Data Uji Nyata: SharedArray, CSV/JSON, Parameterisasi Unik per VU, dan Environment Variables

Menguji API dengan 1 akun user dan 1 ID produk yang sama berulang-ulang sering menghasilkan angka performa **palsu** (terlalu cepat) karena database dan Redis cukup melayani 1 baris cache yang sama terus-menerus! Untuk hasil uji yang jujur, kamu butuh **ribuan data uji bervariasi** yang hemat RAM dan bebas tabrakan antar Virtual User.

## 1. Jebakan Memori `open()` Biasa vs `SharedArray`

Perhatikan bagaimana arsitektur k6 bekerja: setiap VU menjalankan init context-nya sendiri. Jika kamu punya file `users.json` berukuran **20 MB** dan menjalankan **500 VU**:

- **Cara SALAH (`const users = JSON.parse(open('./users.json'))`)**:
  500 VU x 20 MB = **10 GB RAM** habis seketika sebelum 1 request pun terkirim!
- **Cara BENAR (`SharedArray`)**:
  File hanya di-parse **1 kali** di memori read-only bersama, lalu dibagikan ke 500 VU -> pemakaian RAM tetap **~20 MB**!

```javascript
import { SharedArray } from 'k6/data';
import http from 'k6/http';
import { check } from 'k6';

// Hanya di-parse 1x di seluruh proses k6!
const users = new SharedArray('daftar_users', function () {
  return JSON.parse(open('./data/users.json'));
});

export const options = {
  vus: 50,
  duration: '30s',
};

export default function () {
  // Pilih user secara acak (cocok untuk read-heavy / browsing)
  const user = users[Math.floor(Math.random() * users.length)];

  const res = http.post(
    'http://localhost:8080/api/v1/auth/login',
    JSON.stringify({ email: user.email, password: user.password }),
    { headers: { 'Content-Type': 'application/json' } }
  );

  check(res, { 'login 200': (r) => r.status === 200 });
}
```

> **Batasan `SharedArray`**: isinya bersifat **read-only** (tidak bisa diubah/di-`push` di dalam VU) dan harus mengembalikan **Array**.

## 2. Membaca File CSV Besar dengan `papaparse` + `SharedArray`

Data export dari staging database biasanya berbentuk CSV (`users.csv`):

```csv
email,password,role
user1@demo.local,Secret123!,member
user2@demo.local,Secret123!,member
user3@demo.local,Secret123!,admin
```

Parse CSV di dalam `SharedArray` menggunakan `papaparse`:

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

> **Tips offline / CI stabil**: unduh `papaparse` ke folder lokal `src/vendor/papaparse.min.js` lalu import relatif agar pipeline CI tidak bergantung pada koneksi internet ke `jslib.k6.io`.

## 3. Data Unik Tanpa Tabrakan Antar VU dengan `k6/execution`

Pada skenario **Register**, **Claim Voucher 1x pakai**, atau **Checkout Order**, dua VU **tidak boleh** memakai email atau kode kupon yang sama! Manfaatkan modul bawaan **`k6/execution`**:

| Properti `exec` | Nilai | Kegunaan Utama |
|---|---|---|
| `exec.vu.idInTest` | `1, 2, 3, ...` (unik global per VU) | 1 akun tetap untuk 1 VU (misal VU #5 selalu pakai `users[4]`) |
| `exec.vu.iterationInInstance` | `0, 1, 2, ...` (counter iterasi VU ini) | Membuat ID/judul unik per iterasi VU |
| `exec.scenario.iterationInTest` | `0, 1, 2, ...` (unik global seluruh scenario!) | Membagi 1 baris CSV/kupon tepat 1x tanpa pernah duplikat! |

### Contoh A: Setiap Iterasi Mengambil 1 Baris Data Unik (Zero Collision)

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
      iterations: vouchers.length, // persis sebanyak jumlah voucher!
    },
  },
};

export default function () {
  // Dijamin unik 0, 1, 2, ... tanpa 2 VU mengambil indeks yang sama!
  const voucher = vouchers[exec.scenario.iterationInTest];

  http.post(
    'http://localhost:8080/api/v1/vouchers/claim',
    JSON.stringify({ code: voucher.code }),
    { headers: { 'Content-Type': 'application/json' } }
  );
}
```

### Contoh B: Generate Payload Dinamis Unik per Request (Tanpa File)

Untuk uji `POST /register` dengan puluhan ribu user baru, gabungkan `exec.vu.idInTest`, `exec.vu.iterationInInstance`, dan `Date.now()`:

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

## 4. Konfigurasi Fleksibel Lewat Environment Variables (`__ENV`)

Jangan pernah hardcode URL staging, API key, atau jumlah target RPS di dalam script! Baca semuanya lewat objek global **`__ENV`**:

```javascript
const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const API_KEY = __ENV.API_KEY;
const TARGET_VUS = Number(__ENV.VUS || 20);

if (!API_KEY) {
  throw new Error('Wajib set environment variable API_KEY, contoh: k6 run -e API_KEY=secret script.js');
}

export const options = {
  vus: TARGET_VUS,
  duration: __ENV.DURATION || '30s',
};
```

Jalankan dengan flag `-e`:

```bash
k6 run -e BASE_URL=https://staging-api.example.com -e API_KEY=rahasia123 -e VUS=50 -e DURATION=2m script.js
```

## Referensi Dokumentasi Resmi

- [Data Parameterization & `SharedArray`](https://grafana.com/docs/k6/latest/examples/data-parameterization/)
- [Execution Context (`k6/execution`)](https://grafana.com/docs/k6/latest/javascript-api/k6-execution/)
- [Environment Variables (`__ENV`)](https://grafana.com/docs/k6/latest/using-k6/environment-variables/)
- [k6-utils (`randomString`, `randomItem`, `randomIntBetween`)](https://grafana.com/docs/k6/latest/javascript-api/jslib/utils/)

## Challenge

### Challenge 1: Membagi 100 Akun ke 100 VU Tanpa Duplikat

Kamu punya `users` berisi 100 akun di dalam `SharedArray`, dan menjalankan test dengan `vus: 100`. Bagaimana memastikan setiap VU selalu login memakai 1 akun miliknya sendiri yang tidak pernah dipakai VU lain?

<details>
<summary>Lihat solusi</summary>

Gunakan **`exec.vu.idInTest - 1`** (karena `idInTest` dimulai dari `1`, sedangkan index array dimulai dari `0`):

```javascript
import exec from 'k6/execution';

export default function () {
  const myUser = users[(exec.vu.idInTest - 1) % users.length];
  // VU 1 -> users[0], VU 2 -> users[1], ..., VU 100 -> users[99]
}
```

</details>

### Challenge 2: Kenapa Memanggil `users.pop()` di Dalam `SharedArray` Gagal?

Seorang developer mencoba mengambil voucher unik dengan `const v = vouchers.pop()` pada `SharedArray` agar tidak terpakai dua kali, tetapi script error. Kenapa?

<details>
<summary>Lihat solusi</summary>

`SharedArray` bersifat **immutable / read-only** demi keamanan concurrency lintas goroutine VU tanpa lock mahal. Untuk mengambil elemen unik sekali pakai, gunakan indeks deterministik **`vouchers[exec.scenario.iterationInTest]`** bersama executor `shared-iterations`.

</details>

## Ringkasan

- Selalu bungkus pembacaan dataset JSON/CSV dengan **`SharedArray`** agar memori tidak dikalikan jumlah VU.
- Gunakan **`k6/execution`** (`exec.vu.idInTest`, `exec.scenario.iterationInTest`) untuk distribusi data unik tanpa tabrakan.
- Pisahkan URL, credential, dan parameter beban lewat **`__ENV`** agar satu script bisa dipakai di lokal, staging, maupun CI/CD.

Lanjut ke [Scenarios, Executors, dan 6 Tipe Load Test (Smoke, Load, Stress, Spike, Soak, Breakpoint)](/blog/k6-dasar-04-scenarios-executors-load-profiles).
