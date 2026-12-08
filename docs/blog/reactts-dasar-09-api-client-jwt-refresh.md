---
title: "Integrasi API Go: Axios Client, Type DTO, dan Auto Refresh Token JWT"
---

# Integrasi API Go: Axios Client, Type DTO, dan Auto Refresh Token JWT

Di lanjutan seri **Belajar ReactTS dari Dasar** (bagian 09 sampai 12) ini, kita akan menghubungkan frontend React + TypeScript langsung ke backend [Go Clean Architecture REST API](/blog/golang-clean-api-01-setup-clean-arch) yang sudah kita bangun (Auth JWT + Refresh Token Rotation, Update Profile dengan Avatar Image, dan Todo CRUD). Langkah pertama adalah menyiapkan konfigurasi CORS, tipe DTO, dan Axios client dengan **auto-refresh token saat `401`**.

## Persiapan CORS di Backend Go dan Dependency Frontend

Karena frontend ReactTS berjalan di `http://localhost:5173` sedangkan API Go berjalan di `http://localhost:8080`, pastikan backend Go memasang middleware CORS (misalnya `github.com/gin-contrib/cors`) yang mengizinkan origin frontend beserta header `Authorization` dan `Content-Type`.

Di proyek ReactTS kamu, pasang `axios` dan `react-router-dom`:

```bash
npm install axios react-router-dom
```

Buat file `.env` di root proyek Vite:

```dotenv
VITE_API_BASE_URL=http://localhost:8080
```

## Definisi Tipe DTO (`src/types/api.ts`)

Samakan kontrak tipe TypeScript persis dengan struct DTO JSON dari backend Go agar seluruh layer UI mendapatkan autocomplete penuh:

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

## Penyimpanan Token (`src/lib/tokenStorage.ts`)

Pisahkan akses penyimpanan token ke satu modul agar mudah diubah jika suatu saat kamu berpindah ke HTTP-only cookie:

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

## Axios Client dengan Auto-Refresh Queue (`src/lib/apiClient.ts`)

Saat `access_token` kedaluwarsa (15 menit), beberapa request paralel bisa menerima `401 Unauthorized` secara bersamaan. Karena backend Go menerapkan **Refresh Token Rotation** (token sekali pakai!), kita wajib memakai **antrean refresh (`refreshPromise`)** agar hanya **satu** panggilan `POST /api/v1/auth/refresh` yang dikirim, lalu semua request yang tertunda diulang memakai `access_token` baru:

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

// Sisipkan Access Token pada setiap request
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
    throw new Error('Refresh token tidak tersedia')
  }

  // Pakai instance axios murni agar tidak masuk loop interceptor
  const res = await axios.post<ApiEnvelope<AuthData>>(
    `${API_BASE_URL}/api/v1/auth/refresh`,
    { refresh_token: refreshToken }
  )

  const authData = res.data.data
  if (!authData) {
    throw new Error('Response refresh token tidak valid')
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

export function getApiErrorMessage(err: unknown, fallback = 'Terjadi kesalahan'): string {
  if (axios.isAxiosError<ApiEnvelope<unknown>>(err)) {
    return err.response?.data?.message || err.message || fallback
  }
  if (err instanceof Error) return err.message
  return fallback
}
```

Perhatikan `window.dispatchEvent(new Event('auth:expired'))`: jika refresh token gagal atau dicabut di server, `AuthContext` cukup mendengarkan event ini untuk otomatis mengarahkan user kembali ke halaman login.

## Referensi Dokumentasi Resmi

- [Dokumentasi Axios Interceptors](https://axios-http.com/docs/interceptors)
- [Vite Environment Variables (`VITE_*`)](https://vite.dev/guide/env-and-mode)
- [Gin CORS Middleware (`gin-contrib/cors`)](https://github.com/gin-contrib/cors)

## Challenge

### Challenge 1: Helper URL Gambar Lengkap

Buat helper `resolveAssetUrl(path: string): string` di `src/lib/apiClient.ts` yang menggabungkan `API_BASE_URL` dengan `avatar_url` (contoh `/uploads/avatars/abc.jpg`), dan mengembalikan string kosong jika `path` kosong.

<details>
<summary>Lihat solusi</summary>

```ts
export function resolveAssetUrl(path: string): string {
  if (!path) return ''
  if (path.startsWith('http://') || path.startsWith('https://')) return path
  return `${API_BASE_URL}${path}`
}
```

</details>

### Challenge 2: Kenapa `refreshPromise` Penting pada Refresh Token Rotation?

Jelaskan bug yang akan muncul saat halaman memuat `/api/v1/profile` dan `/api/v1/todos` secara bersamaan ketika `access_token` expired, jika kita tidak memakai `refreshPromise` bersama.

<details>
<summary>Lihat solusi</summary>

Tanpa `refreshPromise` bersama, kedua request `401` akan memanggil `/api/v1/auth/refresh` dengan refresh token yang sama. Request pertama berhasil dan merotasi token (menandai token lama `revoked = true`), sedangkan request kedua mengirim token yang baru saja revoked sehingga memicu **reuse detection** di backend Go dan mencabut seluruh sesi user secara paksa.

</details>

## Ringkasan

- Tipe DTO TypeScript di `src/types/api.ts` menjaga konsistensi penuh dengan envelope JSON backend Go.
- Axios request interceptor menyisipkan `Bearer <access_token>` secara otomatis.
- Response interceptor dengan `refreshPromise` bersama melakukan auto-refresh token secara aman tanpa melanggar aturan Refresh Token Rotation di backend Go.

Lanjut ke [Auth Flow di ReactTS: AuthContext, Register, Login, Logout, dan Protected Route](/blog/reactts-dasar-10-auth-login-register-route).
