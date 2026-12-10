---
title: "k6 Browser Testing & Hybrid Performance Testing (Backend Load + Frontend Core Web Vitals)"
---

# k6 Browser Testing & Hybrid Performance Testing (Backend Load + Frontend Core Web Vitals)

An `80ms` backend API does not guarantee a fast user experience! Bloated JavaScript bundles, jumping layouts (high CLS), or slow React hydration can still frustrate real visitors. With k6's built-in **`k6/browser`** module, you can drive real Chromium browsers (Playwright-compatible API) and run **Hybrid Performance Testing**: hammering your backend with 300 protocol-level HTTP VUs **while** measuring real Core Web Vitals in Chromium!

## 1. What Is `k6/browser` and Core Web Vitals?

`k6/browser` controls real Chrome/Chromium via Chrome DevTools Protocol (CDP) and automatically records Google's **Core Web Vitals**:

| k6 Web Vital Metric | Acronym | Healthy Target (Google) | What Users Feel |
|---|---|---|---|
| `browser_web_vital_lcp` | **LCP** (Largest Contentful Paint) | `< 2500ms` | How quickly main content renders |
| `browser_web_vital_fcp` | **FCP** (First Contentful Paint) | `< 1800ms` | When the first pixel appears |
| `browser_web_vital_ttfb` | **TTFB** (Time to First Byte) | `< 800ms` | Initial HTML server response speed |
| `browser_web_vital_cls` | **CLS** (Cumulative Layout Shift) | `< 0.1` | Visual stability (no jumping elements) |
| `browser_web_vital_inp` | **INP** (Interaction to Next Paint) | `< 200ms` | Responsiveness to clicks & typing |

## 2. Your First `k6/browser` Script: Real UI Flow & Screenshot on Failure

Ensure Chrome or Chromium is installed locally (in Linux CI, use the official `grafana/k6:latest-with-browser` Docker image).

Create `07-browser-test.js`:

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

    // Click the primary CTA button
    const ctaButton = page.locator('button[name="pizza-please"]');
    await ctaButton.click();

    // Wait for recommendation output in the DOM
    const resultHeading = page.locator('#recommendations');
    await resultHeading.waitFor({ state: 'visible', timeout: 5000 });

    const text = await resultHeading.textContent();
    check(text, {
      'recommendation displayed in UI': (t) => t && t.trim().length > 0,
    });
  } catch (err) {
    // Capture diagnostic screenshot automatically on UI failure!
    await page.screenshot({ path: 'screenshots/failure.png' });
    throw err;
  } finally {
    await page.close();
  }
}
```

Run headless (default):

```bash
k6 run 07-browser-test.js
```

Want to watch Chrome live while debugging locally? Pass `K6_BROWSER_HEADLESS=false`:

```bash
K6_BROWSER_HEADLESS=false k6 run 07-browser-test.js
```

## 3. k6 Superpower: Hybrid Performance Testing (Backend Load + Browser UX!)

Why not spin up 500 Chromium instances for load testing? Because each Chromium tab consumes ~100-300 MB RAM + heavy CPU! Running 500 browsers requires massive expensive clusters.

Grafana's recommended **Hybrid Performance Testing** pattern is dramatically smarter and cheaper:
1. **Scenario 1 (`backend_load`)**: fire **200-500 lightweight protocol-level HTTP VUs** to push your API and database to peak production load.
2. **Scenario 2 (`frontend_ux`)**: run **1-3 real Chromium browser VUs** simultaneously to load your frontend SPA and record **LCP, INP, and CLS** under real backend stress!

```javascript
import http from 'k6/http';
import { browser } from 'k6/browser';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const API_URL = __ENV.API_URL || 'http://localhost:8080';

export const options = {
  scenarios: {
    // 1. Primary load: 100 RPS protocol-level against the API
    backend_load: {
      executor: 'constant-arrival-rate',
      exec: 'hitApi',
      rate: 100,
      timeUnit: '1s',
      duration: '1m',
      preAllocatedVUs: 50,
      maxVUs: 150,
    },
    // 2. Real browser UX measurement while backend is under heavy load!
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

## Official Documentation References

- [k6 Browser Testing Overview](https://grafana.com/docs/k6/latest/using-k6-browser/)
- [Browser Metrics & Core Web Vitals](https://grafana.com/docs/k6/latest/using-k6-browser/browser-metrics/)
- [Hybrid Performance Testing Guide](https://grafana.com/docs/k6/latest/testing-guides/test-types/browser-testing/#hybrid-testing)

## Challenges

### Challenge 1: Why Must `await page.close()` Always Live Inside a `finally` Block?

What goes wrong if `await page.close()` is placed outside `try/finally` and a locator times out midway through an iteration?

<details>
<summary>Show solution</summary>

Whenever an error is thrown before `page.close()`, the stalled Chromium tab **stays open forever** (**tab/memory leak**). Over multiple iterations, zombie browser pages exhaust machine RAM and crash Chromium. Wrapping cleanup in `finally` guarantees every tab and context is closed even on failure.

</details>

### Challenge 2: Define Strict Core Web Vitals Thresholds for a Checkout Page

Add thresholds ensuring:
- `p(95)` LCP stays under `2.0s` (`2000ms`),
- `p(95)` CLS stays under `0.05`,
- `p(95)` FCP stays under `1.2s` (`1200ms`).

<details>
<summary>Show solution</summary>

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

## Summary

- **`k6/browser`** brings real Chromium automation (Playwright-like API) and **Core Web Vitals** (`LCP`, `FCP`, `CLS`, `INP`, `TTFB`) natively into k6.
- Adopt **Hybrid Testing** (hundreds of protocol-level HTTP VUs + 1-3 real browser VUs) to verify true frontend UX under backend stress at minimal hardware cost.

Next: [Real-Time Observability: Built-in Web Dashboard, Docker Compose Prometheus + Grafana, and HTML Reports](/en/blog/k6-dasar-08-observability-grafana-prometheus-influxdb).
