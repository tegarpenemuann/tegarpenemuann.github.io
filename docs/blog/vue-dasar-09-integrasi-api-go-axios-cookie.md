---
title: "Integrasi API Go: Axios Client, withCredentials HttpOnly Cookie, dan Auto Refresh Interceptor"
---

# Integrasi API Go: Axios Client, `withCredentials` HttpOnly Cookie, dan Auto Refresh Interceptor

Sekarang kita masuk ke fase **Fullstack Integration**: menghubungkan frontend **Vue 3 + TypeScript** ke backend [Go Clean Architecture REST API](/blog/golang-clean-api-01-setup-clean-arch) yang memiliki endpoint Auth JWT + Refresh Token, Update Profile + Avatar Image, dan CRUD Todo.

Demi keamanan produksi, kita **TIDAK menyimpan JWT di `localStorage`** (karena JavaScript pihak ketiga / XSS dapat mencurinya). Sebaliknya, backend Go mengirim token lewat **`HttpOnly; SameSite=Lax` Cookie** dan Axios di Vue cukup mengaktifkan **`withCredentials: true`**!

## 1. Install Axios & Konfigurasi Vite Dev Proxy

Install Axios:

```bash
npm install axios
```

Agar saat development di `http://localhost:5173` seluruh request `/api/*` diteruskan mulus ke backend Go `http://localhost:8080` sebagai **same-origin** (sehingga `HttpOnly` cookie berjalan lancar tanpa hambatan cross-site cookie!), tambahkan proxy di `vite.config.ts`:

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

> **Untuk produksi lintas subdomain** (misal `app.domain.com` -> `api.domain.com`): pastikan backend Go mengatur CORS `AllowOrigins: ["https://app.domain.com"]` (bukan wildcard `*`) dan `AllowCredentials: true`, serta atribut cookie `HttpOnly; Secure; SameSite=Lax; Domain=.domain.com`.

## 2. Membangun Axios Client + Auto Refresh Queue Anti-Race-Condition (`src/services/api.ts`)

Apa yang terjadi jika halaman dashboard memanggil `GET /api/v1/profile` dan `GET /api/v1/todos` bersamaan tepat saat `access_token` cookie baru saja kadaluwarsa (`401`)?

- **Tanpa queue**: kedua request sama-sama memanggil `POST /api/v1/auth/refresh` bersamaan -> refresh token rotasi pertama sukses, yang kedua gagal (`401`) dan user ter-logout paksa!
- **Dengan refresh queue (`isRefreshing` + `failedQueue`)**: hanya **1 kali** `POST /api/v1/auth/refresh` dikirim, sementara request lain menunggu di antrean lalu otomatis di-retry setelah cookie baru diterima!

```ts
// src/services/api.ts
import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'

interface RetryableRequest extends InternalAxiosRequestConfig {
  _retry?: boolean
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  withCredentials: true, // WAJIB agar browser otomatis mengirim & menerima HttpOnly Cookie!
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

// Callback opsional untuk membersihkan Pinia auth store jika refresh ikut gagal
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
        // Antrekan request paralel sambil menunggu 1 proses refresh selesai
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
        // Backend membaca refresh_token dari HttpOnly Cookie & mengeset access_token baru!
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

## 3. Helper Ekstraksi Pesan Error API (`src/services/errorHelper.ts`)

Buat helper konsisten agar komponen Vue selalu menampilkan pesan error ramah dari backend Go (`{ error: "..." }` atau `{ message: "..." }`):

```ts
// src/services/errorHelper.ts
import axios from 'axios'

export function getApiErrorMessage(err: unknown, fallback = 'Terjadi kesalahan pada server'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string; error?: string } | undefined
    return data?.message || data?.error || err.message || fallback
  }
  return err instanceof Error ? err.message : fallback
}
```

## Referensi Dokumentasi Resmi

- [Axios Interceptors & Request Config (`withCredentials`)](https://axios-http.com/docs/interceptors)
- [Vite Server Proxy Configuration](https://vite.dev/config/server-options.html#server-proxy)
- [OWASP: HttpOnly Cookie & XSS Protection](https://owasp.org/www-community/HttpOnly)

## Challenge

### Challenge 1: Kenapa Kita Mengecualikan `/auth/refresh` dan `/auth/login` di Response Interceptor?

Apa yang terjadi jika kita lupa menambahkan `!isAuthEndpoint` saat menangkap status `401` di Axios interceptor?

<details>
<summary>Lihat solusi</summary>

1. Jika `/auth/refresh` sendiri mengembalikan `401` (refresh token sudah kadaluwarsa), interceptor akan terus memanggil `/auth/refresh` lagi tanpa henti (**infinite loop**!).
2. Jika user salah memasukkan password di `/auth/login` (`401`), interceptor malah mencoba memanggil `/auth/refresh` alih-alih langsung menampilkan pesan "Email atau password salah".

</details>

### Challenge 2: Kenapa `HttpOnly` Cookie Lebih Aman daripada `localStorage` untuk Token JWT?

Jelaskan secara singkat mekanisme perlindungan `HttpOnly` Cookie terhadap serangan XSS.

<details>
<summary>Lihat solusi</summary>

Token di `localStorage` dapat dibaca dengan mudah lewat `localStorage.getItem('token')` oleh script jahat XSS (misal dari dependency npm yang disusupi atau celah HTML injection). Sebaliknya, cookie bertanda **`HttpOnly`** **sama sekali tidak bisa diakses oleh `document.cookie` maupun JavaScript mana pun**; browser mengirimkannya secara otomatis hanya pada HTTP request ke domain/origin yang sah.

</details>

## Ringkasan

- Gunakan **`withCredentials: true`** pada Axios + **Vite proxy** saat development agar autentikasi berbasis **`HttpOnly` Cookie** bekerja mulus tanpa `localStorage`.
- Terapkan **refresh queue (`isRefreshing` + `failedQueue`)** di Axios response interceptor agar request paralel saat `401` hanya memicu 1 kali `POST /auth/refresh`.

Lanjut ke [Auth Flow Lengkap: Pinia Auth Store, Login/Register Form, Session Hydration, & Protected Routes](/blog/vue-dasar-10-auth-flow-pinia-router-guard).
