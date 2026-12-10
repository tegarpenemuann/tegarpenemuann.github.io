---
title: "k6 Browser Testing & Hybrid Performance Testing (Backend Load + Frontend Core Web Vitals)"
---

# k6 Browser Testing & Hybrid Performance Testing (Backend Load + Frontend Core Web Vitals)

API backend yang merespon dalam `80ms` belum tentu terasa cepat di mata pengguna! Bisa jadi bundle JavaScript terlalu gemuk, layout melompat-lompat (CLS tinggi), atau proses rendering React macet saat API mulai melambat. Dengan modul bawaan **`k6/browser`**, kamu bisa mengotomatisasi browser Chromium asli (API bergaya Playwright) sekaligus melakukan **Hybrid Performance Testing**: membombardir backend pakai 300 VU HTTP **sambil** mengukur Core Web Vitals nyata di browser!

## 1. Apa Itu `k6/browser` dan Core Web Vitals?

`k6/browser` mengontrol Chromium/Chrome nyata melalui Chrome DevTools Protocol (CDP) dan otomatis mengumpulkan **Web Vitals** standar Google:

| Metrik Web Vitals di k6 | Singkatan | Target Sehat (Google) | Arti untuk User |
|---|---|---|---|
| `browser_web_vital_lcp` | **LCP** (Largest Contentful Paint) | `< 2500ms` | Seberapa cepat konten utama terlihat |
| `browser_web_vital_fcp` | **FCP** (First Contentful Paint) | `< 1800ms` | Kapan elemen pertama muncul di layar |
| `browser_web_vital_ttfb` | **TTFB** (Time to First Byte) | `< 800ms` | Kecepatan respon awal server HTML |
| `browser_web_vital_cls` | **CLS** (Cumulative Layout Shift) | `< 0.1` | Seberapa stabil layout (tidak lompat) |
| `browser_web_vital_inp` | **INP** (Interaction to Next Paint) | `< 200ms` | Responsivitas saat tombol diklik |

## 2. Script Pertama `k6/browser`: Login & Cek UI Nyata

Pastikan Google Chrome atau Chromium sudah terpasang di mesin kamu (pada Linux CI, bisa memakai image Docker `grafana/k6:latest-with-browser`).

Buat file `07-browser-test.js`:

```javascript
import { browser } from 'k6/browser';
import { check } from 'k6';

export const options = {
  scenarios: {
    ui_check: {
      executor: 'shared-iterations',
      vus: 1,
      iterations: 3,
      options: {
        browser: {
          type: 'chromium',
        },
      },
    },
  },
  thresholds: {
    browser_web_vital_lcp: ['p(95)<2500'],
    browser_web_vital_cls: ['p(95)<0.1'],
    checks: ['rate==1.0'],
  },
};

export default async function () {
  const page = await browser.newPage();

  try {
    await page.goto('https://quickpizza.grafana.com/', { waitUntil: 'networkidle' });

    // Klik tombol utama di UI
    const ctaButton = page.locator('button[name="pizza-please"]');
    await ctaButton.click();

    // Tunggu hasil rekomendasi pizza muncul di DOM
    const resultHeading = page.locator('#recommendations');
    await resultHeading.waitFor({ state: 'visible', timeout: 5000 });

    const text = await resultHeading.textContent();
    check(text, {
      'rekomendasi tampil di UI': (t) => t && t.trim().length > 0,
    });
  } catch (err) {
    // Simpan screenshot otomatis jika test UI gagal!
    await page.screenshot({ path: 'screenshots/failure.png' });
    throw err;
  } finally {
    await page.close();
  }
}
```

Jalankan dalam mode headless (default):

```bash
k6 run 07-browser-test.js
```

Ingin melihat jendela Chrome terbuka langsung saat debugging lokal? Tambahkan `K6_BROWSER_HEADLESS=false`:

```bash
K6_BROWSER_HEADLESS=false k6 run 07-browser-test.js
```

## 3. Superpower k6: Hybrid Performance Testing (Backend Load + Browser UI!)

Kenapa tidak menjalankan 500 browser Chromium sekaligus untuk load testing? Karena 1 tab Chromium memakan ~100-300 MB RAM + 1 CPU core! Menjalankan 500 browser membutuhkan puluhan server mahal.

Pendekatan **Hybrid Performance Testing** yang direkomendasikan Grafana jauh lebih cerdas dan hemat biaya:
1. **Scenario 1 (`api_load`)**: jalankan **200-500 VU protocol-level HTTP** untuk menekan backend API & database hingga beban puncak nyata.
2. **Scenario 2 (`browser_ux`)**: jalankan **1-3 VU real browser Chromium** di saat bersamaan untuk membuka halaman SPA frontend dan mencatat **LCP, INP, dan CLS** ketika server sedang dalam tekanan tinggi!

```javascript
import http from 'k6/http';
import { browser } from 'k6/browser';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const API_URL = __ENV.API_URL || 'http://localhost:8080';

export const options = {
  scenarios: {
    // 1. Beban utama: 100 RPS protocol-level ke API
    backend_load: {
      executor: 'constant-arrival-rate',
      exec: 'hitApi',
      rate: 100,
      timeUnit: '1s',
      duration: '1m',
      preAllocatedVUs: 50,
      maxVUs: 150,
    },
    // 2. Pengukuran UX browser asli saat backend sedang sibuk!
    frontend_ux: {
      executor: 'constant-vus',
      exec: 'measureBrowserUx',
      vus: 2,
      duration: '1m',
      options: {
        browser: { type: 'chromium' },
      },
    },
  },
  thresholds: {
    'http_req_duration{scenario:backend_load}': ['p(95)<250'],
    browser_web_vital_lcp: ['p(95)<2500'],
    browser_web_vital_inp: ['p(95)<200'],
    browser_web_vital_cls: ['p(95)<0.1'],
  },
};

export function hitApi() {
  const res = http.get(`${API_URL}/api/v1/todos`);
  check(res, { 'API 200': (r) => r.status === 200 });
}

export async function measureBrowserUx() {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();

  try {
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' });
    const title = await page.locator('h1').textContent();
    check(title, { 'dashboard rendered': (t) => Boolean(t && t.length > 0) });
  } finally {
    await page.close();
    await context.close();
  }

  sleep(2);
}
```

## Referensi Dokumentasi Resmi

- [k6 Browser Testing Overview](https://grafana.com/docs/k6/latest/using-k6-browser/)
- [Browser Metrics & Core Web Vitals](https://grafana.com/docs/k6/latest/using-k6-browser/browser-metrics/)
- [Hybrid Performance Testing Guide](https://grafana.com/docs/k6/latest/testing-guides/test-types/browser-testing/#hybrid-testing)

## Challenge

### Challenge 1: Kenapa Kita Selalu Menutup `page.close()` di Dalam Blok `finally`?

Apa dampak buruknya jika `await page.close()` ditaruh di luar `try/finally` lalu sebuah selector timeout atau error di tengah jalan?

<details>
<summary>Lihat solusi</summary>

Jika terjadi error sebelum `page.close()`, tab Chromium yang macet **tidak pernah ditutup** (**browser tab/memory leak**). Setelah beberapa iterasi, puluhan tab zombie akan menghabiskan RAM mesin dan membuat proses Chromium crash. Menaruh `await page.close()` di blok `finally` menjamin tab selalu dibersihkan meskipun terjadi exception.

</details>

### Challenge 2: Pasang Threshold Khusus Core Web Vitals untuk Halaman Checkout

Tambahkan threshold yang memastikan:
- LCP `p(95)` di bawah `2.0 detik` (`2000ms`),
- CLS `p(95)` di bawah `0.05`,
- dan FCP `p(95)` di bawah `1.2 detik` (`1200ms`).

<details>
<summary>Lihat solusi</summary>

```javascript
export const options = {
  thresholds: {
    browser_web_vital_lcp: ['p(95)<2000'],
    browser_web_vital_cls: ['p(95)<0.05'],
    browser_web_vital_fcp: ['p(95)<1200'],
  },
};
```

</details>

## Ringkasan

- **`k6/browser`** membawa pengujian browser Chromium asli (API ala Playwright) + metrik **Core Web Vitals** (`LCP`, `FCP`, `CLS`, `INP`, `TTFB`) langsung ke dalam k6.
- Gunakan pola **Hybrid Testing** (ratusan VU protocol-level HTTP + 1-3 VU real browser) untuk mengukur pengalaman frontend nyata saat backend sedang digempur beban puncak dengan konsumsi resource yang hemat.

Lanjut ke [Real-Time Observability: Web Dashboard Bawaan, Docker Compose Prometheus + Grafana, dan HTML Report](/blog/k6-dasar-08-observability-grafana-prometheus-influxdb).
