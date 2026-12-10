---
title: "Go API Integration: Axios Client, withCredentials HttpOnly Cookies, and Auto Refresh Interceptor"
---

# Go API Integration: Axios Client, `withCredentials` HttpOnly Cookies, and Auto Refresh Interceptor

Now we enter **Fullstack Integration**: connecting our **Vue 3 + TypeScript** frontend to our [Go Clean Architecture REST API](/en/blog/golang-clean-api-01-setup-clean-arch) featuring JWT + Refresh Tokens, Profile & Avatar Uploads, and Protected Todo CRUD.

For production-grade security, we **DO NOT store JWT tokens in `localStorage`** (where XSS scripts can read them). Instead, the Go backend issues **`HttpOnly; SameSite=Lax` Cookies**, and Axios in Vue simply enables **`withCredentials: true`**!

## 1. Install Axios & Configure Vite Dev Proxy

Install Axios:

```bash
npm install axios
```

So that local dev requests from `http://localhost:5173/api/*` forward seamlessly to our Go backend on `http://localhost:8080` as **same-origin** (making `HttpOnly` cookies work smoothly in every browser!), configure `vite.config.ts`:

```ts
// vite.config.ts
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
})
```

> **Cross-subdomain production tip** (e.g. `app.example.com` -> `api.example.com`): configure Go CORS with explicit `AllowOrigins: ["https://app.example.com"]` (never `*`) plus `AllowCredentials: true`, and issue cookies with `HttpOnly; Secure; SameSite=Lax; Domain=.example.com`.

## 2. Axios Client with Race-Condition-Free Refresh Queue (`src/services/api.ts`)

What happens when a dashboard fires `GET /api/v1/profile` and `GET /api/v1/todos` in parallel right after the `access_token` cookie expires (`401`)?

- **Without a queue**: both calls trigger `POST /api/v1/auth/refresh` simultaneously -> refresh token rotation succeeds on the first and fails (`401`) on the second, logging the user out!
- **With a refresh queue (`isRefreshing` + `failedQueue`)**: only **one** `POST /api/v1/auth/refresh` runs while concurrent failed requests wait politely in the queue and automatically replay once fresh cookies arrive!

```ts
// src/services/api.ts
import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'

interface RetryableRequest extends InternalAxiosRequestConfig {
  _retry?: boolean
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  withCredentials: true, // REQUIRED so browser automatically sends & receives HttpOnly Cookies!
  timeout: 10000,
})

let isRefreshing = false
let failedQueue: Array<{
  resolve: () => void
  reject: (err: unknown) => void
}> = []

function flushQueue(error: unknown | null) {
  failedQueue.forEach((p) => (error ? p.reject(error) : p.resolve()))
  failedQueue = []
}

// Optional callback to reset Pinia auth store when refresh itself fails
let onSessionExpired: (() => void) | null = null
export function registerSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequest | undefined
    if (!originalRequest) return Promise.reject(error)

    const isAuthEndpoint =
      originalRequest.url?.includes('/auth/login') ||
      originalRequest.url?.includes('/auth/register') ||
      originalRequest.url?.includes('/auth/refresh')

    if (error.response?.status === 401 && !originalRequest._retry && !isAuthEndpoint) {
      if (isRefreshing) {
        // Queue parallel requests until the single refresh finishes
        return new Promise((resolve, reject) => {
          failedQueue.push({
            resolve: () => resolve(api(originalRequest)),
            reject,
          })
        })
      }

      originalRequest._retry = true
      isRefreshing = true

      try {
        // Backend reads refresh_token from HttpOnly Cookie & sets a fresh access_token cookie!
        await api.post('/auth/refresh')
        flushQueue(null)
        return api(originalRequest)
      } catch (refreshError) {
        flushQueue(refreshError)
        onSessionExpired?.()
        return Promise.reject(refreshError)
      } finally {
        isRefreshing = false
      }
    }

    return Promise.reject(error)
  }
)
```

## 3. Consistent API Error Extraction (`src/services/errorHelper.ts`)

```ts
// src/services/errorHelper.ts
import axios from 'axios'

export function getApiErrorMessage(err: unknown, fallback = 'Server error occurred'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string; error?: string } | undefined
    return data?.message || data?.error || err.message || fallback
  }
  return err instanceof Error ? err.message : fallback
}
```

## Official Documentation References

- [Axios Interceptors & Request Config (`withCredentials`)](https://axios-http.com/docs/interceptors)
- [Vite Server Proxy Configuration](https://vite.dev/config/server-options.html#server-proxy)
- [OWASP: HttpOnly Cookie & XSS Protection](https://owasp.org/www-community/HttpOnly)

## Challenges

### Challenge 1: Why Must `/auth/refresh` and `/auth/login` Be Excluded from the `401` Interceptor?

What breaks if we forget `!isAuthEndpoint` when handling `401` inside Axios's response interceptor?

<details>
<summary>Show solution</summary>

1. If `/auth/refresh` itself returns `401` (expired refresh token), the interceptor would keep calling `/auth/refresh` forever (**infinite loop**!).
2. If a user submits a wrong password to `/auth/login` (`401`), the interceptor would pointlessly call `/auth/refresh` instead of immediately showing "Invalid email or password".

</details>

### Challenge 2: Why Are `HttpOnly` Cookies Safer Than `localStorage` for JWTs?

Briefly explain how `HttpOnly` cookies defend against XSS token theft.

<details>
<summary>Show solution</summary>

Tokens stored in `localStorage` can be trivially exfiltrated via `localStorage.getItem('token')` by any injected XSS script. By contrast, an **`HttpOnly` cookie is completely invisible to `document.cookie` and all JavaScript code**; the browser attaches it automatically only on valid HTTP requests to the legitimate origin.

</details>

## Summary

- Configure Axios with **`withCredentials: true`** + **Vite dev proxy** so **`HttpOnly` Cookie** authentication works cleanly with zero `localStorage` token exposure.
- Implement a **refresh queue (`isRefreshing` + `failedQueue`)** in the response interceptor so parallel `401` responses trigger only one `/auth/refresh` call.

Next: [Complete Auth Flow: Pinia Auth Store, Login/Register Forms, Session Hydration, & Protected Routes](/en/blog/vue-dasar-10-auth-flow-pinia-router-guard).
