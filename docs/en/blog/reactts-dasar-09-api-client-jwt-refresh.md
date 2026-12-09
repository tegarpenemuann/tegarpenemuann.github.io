---
title: "Integrating Go API: Axios Client, Typed DTOs, and Auto JWT Refresh with HttpOnly Cookies"
---

# Integrating Go API: Axios Client, Typed DTOs, and Auto JWT Refresh with HttpOnly Cookies

In this continuation of **Learning ReactTS from Scratch** (parts 09 through 12), we connect our React + TypeScript frontend directly to the [Go Clean Architecture REST API](/en/blog/golang-clean-api-01-setup-clean-arch) built in the Go series (JWT Auth + Refresh Token Rotation, Profile Avatar Image CRUD, and Todo CRUD). For production-grade browser security, we store JWTs in **HttpOnly Cookies** (instead of `localStorage`) and configure Axios with `withCredentials: true` plus an **automatic `401` refresh queue**.

## Why HttpOnly Cookies Instead of `localStorage`?

Storing `access_token` or `refresh_token` in `localStorage` exposes web apps to **XSS (Cross-Site Scripting)** token theft: if a compromised third-party dependency or script injection runs JavaScript on your page, an attacker can immediately read every token via `localStorage.getItem(...)`.

With **HttpOnly Cookies** (already configured in our [Go Auth Handler](/en/blog/golang-clean-api-04-auth-register-login) and [Auth Middleware](/en/blog/golang-clean-api-03-jwt-refresh-token)):

- **Invisible to JavaScript**: `document.cookie` cannot read either `access_token` or `refresh_token`.
- **Attached automatically by the browser**: enable `withCredentials: true` on Axios.
- **Tightly scoped**: the `refresh_token` cookie is restricted to `Path=/api/v1/auth` (only sent to `/refresh` and `/logout`), with `SameSite=Lax` and `Secure` over production HTTPS to mitigate CSRF and network sniffing.

## Go CORS Setup and Frontend Dependencies

Because the ReactTS dev server runs on `http://localhost:5173` while the Go API runs on `http://localhost:8080`, ensure your Go backend registers CORS with **`AllowCredentials: true`** and an explicit origin allowlist (browsers **reject** cookies when the origin is wildcard `*`):

```go
r.Use(cors.New(cors.Config{
	AllowOrigins:     []string{"http://localhost:5173"},
	AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
	AllowHeaders:     []string{"Origin", "Content-Type", "Authorization"},
	AllowCredentials: true,
	MaxAge:           12 * time.Hour,
}))
```

Install `axios` and `react-router-dom` in your ReactTS project:

```bash
npm install axios react-router-dom
```

Create `.env` in your Vite project root:

```dotenv
VITE_API_BASE_URL=http://localhost:8080
```

## Typed DTO Definitions (`src/types/api.ts`)

Mirror the Go backend's JSON DTO structs so your entire UI layer gets strict autocomplete. Because web JavaScript never reads tokens, the frontend only consumes the `user` payload:

```ts
export type ApiEnvelope<T> = {
  success: boolean
  message: string
  data?: T
  error?: unknown
}

export type User = {
  id: number
  name: string
  email: string
  avatar_url: string
}

export type AuthData = {
  user: User
}

export type Todo = {
  id: number
  title: string
  description: string
  completed: boolean
  created_at: string
  updated_at: string
}

export type TodoListData = {
  items: Todo[]
  total: number
  page: number
  limit: number
}
```

## Axios Client with `withCredentials` & Auto-Refresh Queue (`src/lib/apiClient.ts`)

Notice how clean Axios becomes with HttpOnly Cookies: no `tokenStorage.ts`, no `localStorage`, and no request interceptor manually attaching an `Authorization` header.

When the `access_token` cookie expires (after 15 minutes), several parallel requests may receive `401 Unauthorized` simultaneously. Because our Go backend enforces **Refresh Token Rotation** (single-use refresh tokens), we still deduplicate refreshes through a shared **`refreshPromise`** so only **one** `POST /api/v1/auth/refresh` runs, the browser stores the rotated cookies from `Set-Cookie`, and every queued request retries automatically:

```ts
import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { ApiEnvelope } from '../types/api'

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: true // automatically send & receive HttpOnly Cookies
})

type RetryableConfig = InternalAxiosRequestConfig & { _retry?: boolean }

let refreshPromise: Promise<void> | null = null

async function requestSessionRefresh(): Promise<void> {
  // Use raw axios to avoid re-entering apiClient interceptors.
  // The browser automatically attaches the refresh_token HttpOnly cookie and saves rotated cookies.
  await axios.post(
    `${API_BASE_URL}/api/v1/auth/refresh`,
    {},
    { withCredentials: true }
  )
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableConfig | undefined

    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      originalRequest.url?.includes('/api/v1/auth/')
    ) {
      return Promise.reject(error)
    }

    originalRequest._retry = true

    try {
      if (!refreshPromise) {
        refreshPromise = requestSessionRefresh().finally(() => {
          refreshPromise = null
        })
      }

      await refreshPromise
      // Retry request: the browser automatically sends the fresh access_token HttpOnly cookie
      return apiClient(originalRequest)
    } catch (refreshError) {
      window.dispatchEvent(new Event('auth:expired'))
      return Promise.reject(refreshError)
    }
  }
)

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError<ApiEnvelope<unknown>>(err)) {
    return err.response?.data?.message || err.message || fallback
  }
  if (err instanceof Error) return err.message
  return fallback
}
```

Notice `window.dispatchEvent(new Event('auth:expired'))`: when a refresh cookie fails or is revoked server-side, `AuthContext` listens for this event and cleanly signs the user out.

## Official Documentation

- [OWASP HTML5 Security Cheat Sheet (Local Storage vs Cookies)](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html#local-storage)
- [MDN: Using HTTP Cookies (`HttpOnly`, `Secure`, `SameSite`)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies)
- [Axios Interceptors Documentation](https://axios-http.com/docs/interceptors)
- [Gin CORS Middleware (`gin-contrib/cors`)](https://github.com/gin-contrib/cors)

## Challenges

### Challenge 1: Full Asset URL Helper

Write a `resolveAssetUrl(path: string): string` helper in `src/lib/apiClient.ts` that prefixes relative paths like `/uploads/avatars/abc.jpg` with `API_BASE_URL` and returns `''` when `path` is empty.

<details>
<summary>Show solution</summary>

```ts
export function resolveAssetUrl(path: string): string {
  if (!path) return ''
  if (path.startsWith('http://') || path.startsWith('https://')) return path
  return `${API_BASE_URL}${path}`
}
```

</details>

### Challenge 2: Why Can't `AllowOrigins: ["*"]` Be Used with `withCredentials: true`?

Explain what browsers do when a Go backend combines `AllowOrigins: ["*"]` with `AllowCredentials: true`, and why a shared `refreshPromise` is still mandatory even with HttpOnly Cookies.

<details>
<summary>Show solution</summary>

1. **Browser CORS Rule**: the Fetch/CORS specification forbids wildcard `*` whenever credentials (`Cookie`) are included so arbitrary origins cannot read authenticated responses; browsers block the request unless the exact frontend origin is whitelisted (e.g. `http://localhost:5173` or your production domain).
2. **Why `refreshPromise` still matters**: even when `refresh_token` travels in an HttpOnly Cookie, two parallel `401` responses would still trigger two `/api/v1/auth/refresh` calls carrying the exact same old cookie, tripping **reuse detection** on the Go backend unless deduplicated via `refreshPromise`.

</details>

## Summary

- Storing JWTs in **HttpOnly Cookies** (`SameSite=Lax`, `Secure` in production) protects tokens from JavaScript/XSS exfiltration compared to `localStorage`.
- Axios only needs `withCredentials: true`, paired with Go CORS `AllowCredentials: true` and an explicit origin allowlist.
- Response interceptors with a shared `refreshPromise` perform safe session rotation transparently without tripping reuse detection.

Next: [Auth Flow in ReactTS: AuthContext, Register, Login, Logout, and Protected Routes](/en/blog/reactts-dasar-10-auth-login-register-route).
