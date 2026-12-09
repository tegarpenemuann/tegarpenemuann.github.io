---
title: "Integrasi API Go: Axios Client, Type DTO, dan Auto Refresh Token dengan HttpOnly Cookie"
---

# Integrasi API Go: Axios Client, Type DTO, dan Auto Refresh Token dengan HttpOnly Cookie

Di lanjutan seri **Belajar ReactTS dari Dasar** (bagian 09 sampai 12) ini, kita menghubungkan frontend React + TypeScript langsung ke backend [Go Clean Architecture REST API](/blog/golang-clean-api-01-setup-clean-arch) yang sudah kita bangun (Auth JWT + Refresh Token Rotation, Update Profile dengan Avatar Image, dan Todo CRUD). Untuk keamanan produksi di browser, kita menyimpan JWT di **HttpOnly Cookie** (bukan `localStorage`) dan memakai Axios `withCredentials: true` bersama antrean **auto-refresh saat `401`**.

## Kenapa HttpOnly Cookie (Bukan `localStorage`)?

Menyimpan `access_token` atau `refresh_token` di `localStorage` di aplikasi web berisiko tinggi terhadap serangan **XSS (Cross-Site Scripting)**: jika satu saja library pihak ketiga atau celah input berhasil menjalankan JavaScript di halamanmu, penyerang bisa langsung mencuri seluruh token lewat `localStorage.getItem(...)`.

Dengan **HttpOnly Cookie** (sudah disiapkan di [Go Auth Handler](/blog/golang-clean-api-04-auth-register-login) dan [Auth Middleware](/blog/golang-clean-api-03-jwt-refresh-token)):

- **Tidak bisa dibaca JavaScript**: `document.cookie` sama sekali tidak bisa mengakses `access_token` maupun `refresh_token`.
- **Dikirim otomatis oleh browser**: cukup aktifkan `withCredentials: true` pada Axios.
- **Ruang lingkup ketat**: cookie `refresh_token` dibatasi `Path=/api/v1/auth` (hanya dikirim ke `/refresh` dan `/logout`), serta memakai `SameSite=Lax` dan `Secure` di HTTPS produksi untuk mencegah CSRF dan penyadapan jaringan.

## Persiapan CORS di Backend Go dan Dependency Frontend

Karena frontend ReactTS berjalan di `http://localhost:5173` sedangkan API Go berjalan di `http://localhost:8080`, pastikan backend Go memasang CORS dengan **`AllowCredentials: true`** dan origin eksplisit (browser **menolak** cookie jika origin berupa wildcard `*`):

```go
r.Use(cors.New(cors.Config{
	AllowOrigins:     []string{"http://localhost:5173"},
	AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
	AllowHeaders:     []string{"Origin", "Content-Type", "Authorization"},
	AllowCredentials: true,
	MaxAge:           12 * time.Hour,
}))
```

Di proyek ReactTS kamu, pasang `axios` dan `react-router-dom`:

```bash
npm install axios react-router-dom
```

Buat file `.env` di root proyek Vite:

```dotenv
VITE_API_BASE_URL=http://localhost:8080
```

## Definisi Tipe DTO (`src/types/api.ts`)

Samakan kontrak tipe TypeScript dengan struct DTO JSON dari backend Go agar seluruh layer UI mendapatkan autocomplete penuh. Karena web tidak pernah membaca token di JavaScript, frontend cukup memakai objek `user`:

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

## Axios Client dengan `withCredentials` & Auto-Refresh Queue (`src/lib/apiClient.ts`)

Perhatikan betapa bersihnya kode Axios saat memakai HttpOnly Cookie: tidak ada `tokenStorage.ts`, tidak ada `localStorage`, dan tidak perlu request interceptor untuk menempelkan header `Authorization` secara manual.

Saat `access_token` cookie kedaluwarsa (15 menit), beberapa request paralel bisa menerima `401 Unauthorized` bersamaan. Karena backend Go menerapkan **Refresh Token Rotation** (token sekali pakai!), kita tetap wajib memakai **antrean refresh (`refreshPromise`)** agar hanya **satu** panggilan `POST /api/v1/auth/refresh` yang dikirim, browser menerima cookie baru via `Set-Cookie`, lalu semua request yang tertunda diulang otomatis:

```ts
import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { ApiEnvelope } from '../types/api'

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: true // kirim & terima HttpOnly Cookie secara otomatis
})

type RetryableConfig = InternalAxiosRequestConfig & { _retry?: boolean }

let refreshPromise: Promise<void> | null = null

async function requestSessionRefresh(): Promise<void> {
  // Pakai instance axios murni agar tidak masuk loop interceptor.
  // Browser otomatis menyertakan HttpOnly Cookie refresh_token dan menyimpan cookie baru dari Set-Cookie.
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
      // Request ulang: browser otomatis menyertakan access_token HttpOnly Cookie yang baru
      return apiClient(originalRequest)
    } catch (refreshError) {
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

Perhatikan `window.dispatchEvent(new Event('auth:expired'))`: jika refresh cookie gagal atau dicabut di server, `AuthContext` mendengarkan event ini untuk otomatis mengarahkan user kembali ke halaman login.

## Referensi Dokumentasi Resmi

- [OWASP HTML5 Security Cheat Sheet (Local Storage vs Cookies)](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html#local-storage)
- [MDN: Using HTTP Cookies (`HttpOnly`, `Secure`, `SameSite`)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies)
- [Dokumentasi Axios Interceptors](https://axios-http.com/docs/interceptors)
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

### Challenge 2: Kenapa `AllowOrigins: ["*"]` Tidak Boleh Dipakai Bersama `withCredentials: true`?

Jelaskan apa yang terjadi di browser jika backend Go mengatur `AllowOrigins: ["*"]` bersamaan dengan `AllowCredentials: true`, dan kenapa `refreshPromise` tetap wajib dipakai meski token disimpan di HttpOnly Cookie.

<details>
<summary>Lihat solusi</summary>

1. **Aturan CORS Browser**: spesifikasi Fetch/CORS melarang wildcard `*` saat kredensial (`Cookie`) dikirim demi mencegah situs asing membaca respons terautentikasi; browser akan memblokir request. Origin frontend harus didaftarkan eksplisit (misal `http://localhost:5173` atau domain produksi).
2. **Alasan `refreshPromise`**: meski `refresh_token` dikirim lewat HttpOnly Cookie, dua request paralel yang sama-sama menerima `401` tetap akan memanggil `/api/v1/auth/refresh` dua kali dengan cookie lama yang sama dan memicu **reuse detection** di backend Go jika tidak disatukan dalam satu `refreshPromise`.

</details>

## Ringkasan

- Menyimpan JWT di **HttpOnly Cookie** (`SameSite=Lax`, `Secure` di produksi) melindungi token dari pencurian JavaScript/XSS dibandingkan `localStorage`.
- Axios cukup mengaktifkan `withCredentials: true` dan backend Go mengaktifkan CORS `AllowCredentials: true` dengan origin eksplisit.
- Response interceptor dengan `refreshPromise` bersama melakukan auto-refresh sesi secara transparan tanpa melanggar Refresh Token Rotation di backend Go.

Lanjut ke [Auth Flow di ReactTS: AuthContext, Register, Login, Logout, dan Protected Route](/blog/reactts-dasar-10-auth-login-register-route).
