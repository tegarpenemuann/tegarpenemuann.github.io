---
title: "Scenarios, Executors, dan 6 Tipe Load Test (Smoke, Load, Stress, Spike, Soak, Breakpoint)"
---

# Scenarios, Executors, dan 6 Tipe Load Test (Smoke, Load, Stress, Spike, Soak, Breakpoint)

Inilah materi yang membedakan pengguna k6 biasa dengan **Performance Engineer sejati**. Banyak orang hanya memakai `vus` dan `duration`, lalu heran mengapa grafik RPS mereka turun sendiri saat server mulai melambat. Jawabannya ada pada **Open Model vs Closed Model Executors** dan **Multi-Scenario Workload Modeling**!

## 1. Closed Model vs Open Model (Mengatasi *Coordinated Omission*)

Ini konsep paling penting dalam load testing modern:

### A. Closed Model (`constant-vus`, `ramping-vus`)
- Jumlah VU tetap (misal 50 VU). Setiap VU mengirim request -> **menunggu respon selesai** -> baru mengirim request berikutnya.
- **Kelemahan tersembunyi (Coordinated Omission)**: saat server mulai lemot (latency naik dari 100ms ke 2000ms), 50 VU otomatis ikut melambat mengirim request (RPS turun drastis!). Akibatnya load generator justru "mengasihani" server yang sedang sekarat dan menyembunyikan masalah antrean nyata.

### B. Open Model (`constant-arrival-rate`, `ramping-arrival-rate`)
- Kamu menetapkan **target RPS (Arrival Rate)** (misal `200 iterasi/detik`), bukan sekadar jumlah VU.
- Bahkan ketika server mulai melambat, user baru **tetap datang di dunia nyata** sebesar 200 RPS! k6 otomatis mengalokasikan VU tambahan dari `preAllocatedVUs` hingga `maxVUs` demi menjaga target RPS tetap konstan.
- **Kapan pakai Open Model?** Hampir selalu untuk **API public, e-commerce, payment gateway, dan microservice** di mana traffic masuk tidak peduli apakah server sedang lambat atau cepat!

```javascript
export const options = {
  scenarios: {
    real_world_rps: {
      executor: 'ramping-arrival-rate',
      startRate: 10,        // mulai 10 iterasi/detik
      timeUnit: '1s',
      preAllocatedVUs: 50,  // VU awal yang disiapkan
      maxVUs: 300,          // batas maksimal VU jika respon server melambat
      stages: [
        { target: 100, duration: '1m' }, // naik ke 100 RPS
        { target: 100, duration: '3m' }, // tahan di 100 RPS
        { target: 0, duration: '30s' },  // turun perlahan
      ],
    },
  },
};
```

## 2. Daftar Lengkap 7 Executor k6

| Executor | Model | Kapan Dipakai? |
|---|---|---|
| `shared-iterations` | Closed | Total N iterasi dibagi ke seluruh VU (cocok untuk seeding/claim kupon 1x). |
| `per-vu-iterations` | Closed | Setiap VU menjalankan persis M iterasi. |
| `constant-vus` | Closed | Jumlah VU konstan selama durasi tertentu (Smoke / Soak sederhana). |
| `ramping-vus` | Closed | Naik-turun jumlah VU bertahap (`stages`). |
| `constant-arrival-rate` | **Open** | Menjaga throughput konstan X RPS (Soak / Load API realistis). |
| `ramping-arrival-rate` | **Open** | Naik-turun target RPS (Stress / Spike / Breakpoint Test!). |
| `externally-controlled` | Manual | Mengubah VU real-time lewat REST API k6 (`k6 pause/resume/scale`). |

## 3. 6 Tipe Load Test Industri & Konfigurasinya

Jangan hanya melakukan 1 jenis tes! Setiap tipe menjawab pertanyaan bisnis berbeda:

| Tipe Test | Tujuan Utama | Durasi & Pola Beban |
|---|---|---|
| **1. Smoke Test** | Memastikan script & sistem tidak error pada beban minimal | 1-5 VU, 30s-1m |
| **2. Average Load Test** | Mengukur performa pada traffic harian normal | Ramp up -> tahan 5-15m di traffic normal -> ramp down |
| **3. Stress Test** | Menguji di atas puncak normal (150%-200% peak) & melihat pemulihan | Bertahap naik melebihi kapasitas puncak lalu turun kembali |
| **4. Spike Test** | Simulasi lonjakan ekstrem mendadak (flash sale / notif blast) | 10 RPS -> lonjak ke 500 RPS dalam 10 detik -> turun lagi |
| **5. Soak (Endurance) Test** | Menemukan **memory leak**, connection leak, atau disk penuh | Traffic moderat stabil selama **2-12 jam** |
| **6. Breakpoint Test** | Mencari batas absolut titik di mana sistem mulai jebol | `ramping-arrival-rate` naik terus tanpa puncak + `abortOnFail` |

### Contoh Praktis: Spike Test (Simulasi Flash Sale 12.12)

```javascript
export const options = {
  scenarios: {
    flash_sale_spike: {
      executor: 'ramping-arrival-rate',
      startRate: 10,
      timeUnit: '1s',
      preAllocatedVUs: 100,
      maxVUs: 600,
      stages: [
        { target: 20, duration: '1m' },   // traffic normal sebelum jam 00:00
        { target: 400, duration: '15s' }, // LONJAKAN EKSTREM 20x dalam 15 detik!
        { target: 400, duration: '2m' },  // tahan puncak flash sale
        { target: 20, duration: '30s' },  // kembali normal: cek apakah sistem pulih!
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<600'],
  },
};
```

## 4. Multi-Scenario Paralel: Simulasi Traffic Campuran Dunia Nyata!

Di produksi, tidak semua user melakukan hal yang sama. Biasanya **80% hanya browsing**, **15% melakukan transaksi write**, dan **5% admin menarik laporan berat**. Di k6, semua itu dijalankan bersamaan dalam 1 script dengan **`scenarios` + `exec`**:

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    // Skenario 1: 80% traffic browsing (Open Model 80 RPS)
    browsers: {
      executor: 'constant-arrival-rate',
      exec: 'browseCatalog',
      rate: 80,
      timeUnit: '1s',
      duration: '3m',
      preAllocatedVUs: 40,
      maxVUs: 150,
      tags: { flow: 'browse' },
    },
    // Skenario 2: 15% traffic checkout (mulai 10 detik setelah warm-up)
    buyers: {
      executor: 'ramping-arrival-rate',
      exec: 'checkoutOrder',
      startTime: '10s',
      startRate: 5,
      timeUnit: '1s',
      preAllocatedVUs: 20,
      maxVUs: 80,
      stages: [
        { target: 15, duration: '1m' },
        { target: 15, duration: '1m50s' },
      ],
      tags: { flow: 'checkout' },
    },
    // Skenario 3: 5% admin report berjalan paralel
    admins: {
      executor: 'constant-vus',
      exec: 'adminReport',
      vus: 3,
      duration: '3m',
      gracefulStop: '15s',
      tags: { flow: 'admin' },
    },
  },
  thresholds: {
    'http_req_duration{flow:browse}': ['p(95)<150'],
    'http_req_duration{flow:checkout}': ['p(95)<500'],
    'http_req_duration{flow:admin}': ['p(95)<2000'],
    http_req_failed: ['rate<0.01'],
  },
};

export function browseCatalog() {
  const res = http.get('http://localhost:8080/api/v1/products');
  check(res, { 'browse 200': (r) => r.status === 200 });
}

export function checkoutOrder() {
  const res = http.post(
    'http://localhost:8080/api/v1/orders',
    JSON.stringify({ product_id: 1, qty: 1 }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  check(res, { 'checkout 201': (r) => r.status === 201 });
}

export function adminReport() {
  const res = http.get('http://localhost:8080/api/v1/admin/sales-summary');
  check(res, { 'report 200': (r) => r.status === 200 });
  sleep(5);
}
```

Perhatikan betapa bersihnya arsitektur ini: satu kali eksekusi langsung menguji interaksi nyata ketika query berat admin berjalan **bersamaan** dengan traffic browse dan checkout (seperti lock table di database!).

## Referensi Dokumentasi Resmi

- [Scenarios & Executors Overview](https://grafana.com/docs/k6/latest/using-k6/scenarios/)
- [Open vs Closed Models](https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/)
- [Load Testing Types (Smoke, Load, Stress, Spike, Soak, Breakpoint)](https://grafana.com/docs/k6/latest/testing-guides/test-types/)

## Challenge

### Challenge 1: Kenapa Warning `Insufficient VUs, reached maxVUs` Muncul pada `constant-arrival-rate`?

Saat kamu menjalankan `rate: 100`, `timeUnit: '1s'`, `preAllocatedVUs: 20`, `maxVUs: 50`, k6 mencetak warning: `Insufficient VUs, reached 50 active VUs and cannot initialize more`. Apa artinya dan bagaimana menghitung `maxVUs` minimal?

<details>
<summary>Lihat solusi</summary>

Artinya respon server lebih lambat daripada kapasitas 50 VU untuk mempertahankan 100 RPS! Rumus cepat berbasis **Little's Law**:

`VUs dibutuhkan = Target RPS x Durasi rata-rata 1 iterasi (detik)`

Jika target `100 RPS` dan rata-rata durasi iterasi melambat menjadi `1.2 detik`, maka k6 butuh minimal `100 x 1.2 = 120 VU` (tambahkan margin aman 50%, misal `maxVUs: 200`). Warning ini justru sinyal berharga bahwa server target mulai jenuh atau `maxVUs` terlalu kecil.

</details>

### Challenge 2: Pilih Jenis Load Test yang Tepat untuk Mendeteksi Memory Leak Go / Node.js

Tim kamu curiga ada goroutine leak atau koneksi database yang tidak pernah ditutup sehingga container restart sendiri setiap 6 jam di produksi. Tipe tes mana yang wajib dijalankan dan apa yang dipantau?

<details>
<summary>Lihat solusi</summary>

Jalankan **Soak Test (Endurance Test)** dengan beban moderat stabil (misal 60%-75% traffic normal) menggunakan `constant-arrival-rate` selama **2 hingga 6 jam**, sambil memantau grafik **RSS Memory container, jumlah goroutine / active DB connections, dan tren `p(95)` latency** di Grafana. Memory leak akan terlihat dari kurva RAM yang naik miring terus-menerus (sawtooth naik) dan tidak pernah kembali turun setelah garbage collection.

</details>

## Ringkasan

- Gunakan **Open Model (`constant-arrival-rate` / `ramping-arrival-rate`)** untuk menguji target RPS API secara jujur tanpa *Coordinated Omission*.
- Kuasai 6 tipe tes: **Smoke**, **Load**, **Stress**, **Spike**, **Soak**, dan **Breakpoint**.
- Gunakan **Multi-Scenario (`scenarios` + `exec` + `tags`)** untuk memodelkan campuran traffic realistis (read + write + report) sekaligus memasang threshold berbeda per alur bisnis.

Lanjut ke [Custom Metrics (`Trend`, `Rate`, `Counter`, `Gauge`), Groups, Tags, dan Struktur Proyek Modular](/blog/k6-dasar-05-custom-metrics-groups-tags-modular).
