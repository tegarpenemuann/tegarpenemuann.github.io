---
title: "Integrating Go API: Axios Client, Typed DTOs, and Auto JWT Refresh Token"
---

# Integrating Go API: Axios Client, Typed DTOs, and Auto JWT Refresh Token

In this continuation of **Learning ReactTS from Scratch** (parts 09 through 12), we connect our React + TypeScript frontend directly to the [Go Clean Architecture REST API](/en/blog/golang-clean-api-01-setup-clean-arch) built in the Go series (JWT Auth + Refresh Token Rotation, Profile Avatar Image CRUD, and Todo CRUD). First, we configure CORS, typed DTOs, and an Axios client with **automatic `401` token refresh**.

## Go CORS Setup and Frontend Dependencies

Because the ReactTS dev server runs on `http://localhost:5173` while the Go API runs on `http://localhost:8080`, make sure your Go backend registers a CORS middleware (such as `github.com/gin-contrib/cors`) allowing the frontend origin and `Authorization` + `Content-Type` headers.

Install `axios` and `react-router-dom` in your ReactTS project:

```bash
npm install axios react-router-dom
```

Create `.env` in your Vite project root:

```dotenv
VITE_API_BASE_URL=http://localhost:8080
```

## Typed DTO Definitions (`src/types/api.ts`)

Mirror the Go backend's JSON DTO structs so your entire UI layer gets strict autocomplete and compile-time safety:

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
  access_token: string
  refresh_token: string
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

## Token Storage (`src/lib/tokenStorage.ts`)

Centralize token persistence in one small module so swapping strategies later (such as HTTP-only cookies) stays localized:

```ts
const ACCESS_KEY = 'todo_access_token'
const REFRESH_KEY = 'todo_refresh_token'

export const tokenStorage = {
  getAccess(): string | null {
    return localStorage.getItem(ACCESS_KEY)
  },
  getRefresh(): string | null {
    return localStorage.getItem(REFRESH_KEY)
  },
  setTokens(accessToken: string, refreshToken: string) {
    localStorage.setItem(ACCESS_KEY, accessToken)
    localStorage.setItem(REFRESH_KEY, refreshToken)
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY)
    localStorage.removeItem(REFRESH_KEY)
  }
}
```

## Axios Client with Auto-Refresh Queue (`src/lib/apiClient.ts`)

When `access_token` expires (after 15 minutes), several parallel requests may receive `401 Unauthorized` simultaneously. Because our Go backend enforces **Refresh Token Rotation** (single-use refresh tokens), we deduplicate refreshes through a shared **`refreshPromise`** so only **one** `POST /api/v1/auth/refresh` call runs and every queued request retries with the fresh access token:

```ts
import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { ApiEnvelope, AuthData } from '../types/api'
import { tokenStorage } from './tokenStorage'

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000
})

// Attach Access Token to outgoing requests
apiClient.interceptors.request.use((config) => {
  const token = tokenStorage.getAccess()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

type RetryableConfig = InternalAxiosRequestConfig & { _retry?: boolean }

let refreshPromise: Promise<string> | null = null

async function requestNewAccessToken(): Promise<string> {
  const refreshToken = tokenStorage.getRefresh()
  if (!refreshToken) {
    throw new Error('Refresh token is missing')
  }

  // Use raw axios to avoid re-entering apiClient interceptors
  const res = await axios.post<ApiEnvelope<AuthData>>(
    `${API_BASE_URL}/api/v1/auth/refresh`,
    { refresh_token: refreshToken }
  )

  const authData = res.data.data
  if (!authData) {
    throw new Error('Invalid refresh token response')
  }

  tokenStorage.setTokens(authData.access_token, authData.refresh_token)
  return authData.access_token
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
        refreshPromise = requestNewAccessToken().finally(() => {
          refreshPromise = null
        })
      }

      const newAccessToken = await refreshPromise
      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`
      return apiClient(originalRequest)
    } catch (refreshError) {
      tokenStorage.clear()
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

Notice `window.dispatchEvent(new Event('auth:expired'))`: when a refresh fails or is revoked server-side, `AuthContext` listens for this event and cleanly signs the user out.

## Official Documentation

- [Axios Interceptors Documentation](https://axios-http.com/docs/interceptors)
- [Vite Environment Variables (`VITE_*`)](https://vite.dev/guide/env-and-mode)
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

### Challenge 2: Why Is a Shared `refreshPromise` Essential with Token Rotation?

Explain what breaks when a page requests `/api/v1/profile` and `/api/v1/todos` concurrently right after `access_token` expires if you do not share a single `refreshPromise`.

<details>
<summary>Show solution</summary>

Without a shared `refreshPromise`, both `401` responses fire `/api/v1/auth/refresh` with the exact same refresh token. The first succeeds and revokes the old token, while the second submits the newly revoked token and triggers **reuse detection** on the Go backend, revoking all sessions for that user.

</details>

## Summary

- Typed DTOs in `src/types/api.ts` match the Go backend JSON envelope verbatim.
- Axios request interceptors attach `Bearer <access_token>` automatically.
- Response interceptors with a shared `refreshPromise` perform safe token rotation without tripping reuse detection.

Next: [Auth Flow in ReactTS: AuthContext, Register, Login, Logout, and Protected Routes](/en/blog/reactts-dasar-10-auth-login-register-route).
