---
title: "Axios Client, Expo SecureStore, dan Auto Refresh Token JWT untuk API Go"
---

# Axios Client, Expo SecureStore, dan Auto Refresh Token JWT untuk API Go

Sekarang kita bangun jembatan utama antara aplikasi React Native dan [REST API Go Clean Architecture](/blog/golang-clean-api-01-setup-clean-arch): konfigurasi Base URL lintas emulator/device, penyimpanan token terenkripsi dengan **`expo-secure-store`**, tipe DTO TypeScript, serta **Axios Interceptor dengan antrean auto-refresh JWT** yang kompatibel dengan Refresh Token Rotation di backend Go.

## Install Dependency dan Konfigurasi Base URL

Pasang `axios` dan `expo-secure-store`:

```bash
npm install axios
npx expo install expo-secure-store
```

Buat file `.env` di root proyek Expo (variabel berawalan `EXPO_PUBLIC_` otomatis tersedia di kode client):

```dotenv
# Ganti dengan IP LAN laptop jika testing di HP fisik, misalnya http://192.168.1.10:8080
EXPO_PUBLIC_API_BASE_URL=
```

Buat `src/lib/apiConfig.ts` agar Android Emulator otomatis memakai `10.0.2.2:8080` dan iOS Simulator memakai `localhost:8080` jika env belum diisi:

```ts
import { Platform } from 'react-native'

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ||
  (Platform.OS === 'android' ? 'http://10.0.2.2:8080' : 'http://localhost:8080')

export function resolveAssetUrl(path: string): string {
  if (!path) return ''
  if (path.startsWith('http://') || path.startsWith('https://')) return path
  return `${API_BASE_URL}${path}`
}
```

## Tipe DTO yang Cocok dengan Backend Go (`src/types/api.ts`)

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

## Penyimpanan Token Aman (`src/lib/tokenStorage.ts`)

Berbeda dari web yang memakai **HttpOnly Cookie**, di React Native jangan simpan JWT di `AsyncStorage` biasa karena tidak terenkripsi. Gunakan **`expo-secure-store`** (Android Keystore & iOS Keychain):

```ts
import * as SecureStore from 'expo-secure-store'

const ACCESS_KEY = 'todo_access_token'
const REFRESH_KEY = 'todo_refresh_token'

export const tokenStorage = {
  async getAccess(): Promise<string | null> {
    return SecureStore.getItemAsync(ACCESS_KEY)
  },
  async getRefresh(): Promise<string | null> {
    return SecureStore.getItemAsync(REFRESH_KEY)
  },
  async setTokens(accessToken: string, refreshToken: string): Promise<void> {
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_KEY, accessToken),
      SecureStore.setItemAsync(REFRESH_KEY, refreshToken)
    ])
  },
  async clear(): Promise<void> {
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_KEY),
      SecureStore.deleteItemAsync(REFRESH_KEY)
    ])
  }
}
```

## Axios Client dengan Auto-Refresh Queue (`src/lib/apiClient.ts`)

Karena backend Go menerapkan **Refresh Token Rotation** (token lama langsung `revoked` setelah dipakai), kita deduplikasi request refresh memakai satu `refreshPromise` bersama, dan menyediakan callback `setSessionExpiredHandler` agar `AuthContext` langsung tahu bila sesi benar-benar berakhir:

```ts
import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { ApiEnvelope, AuthData } from '../types/api'
import { API_BASE_URL } from './apiConfig'
import { tokenStorage } from './tokenStorage'

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000
})

let onSessionExpired: (() => void) | null = null

export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler
}

apiClient.interceptors.request.use(async (config) => {
  if (!config.url?.includes('/api/v1/auth/')) {
    const token = await tokenStorage.getAccess()
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
  }
  return config
})

type RetryableConfig = InternalAxiosRequestConfig & { _retry?: boolean }

let refreshPromise: Promise<string> | null = null

async function requestNewAccessToken(): Promise<string> {
  const refreshToken = await tokenStorage.getRefresh()
  if (!refreshToken) {
    throw new Error('Refresh token tidak ditemukan')
  }

  // Instance axios murni agar tidak masuk ke interceptor apiClient
  const res = await axios.post<ApiEnvelope<AuthData>>(
    `${API_BASE_URL}/api/v1/auth/refresh`,
    { refresh_token: refreshToken }
  )

  const authData = res.data.data
  if (!authData) {
    throw new Error('Response refresh tidak valid')
  }

  await tokenStorage.setTokens(authData.access_token, authData.refresh_token)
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
      await tokenStorage.clear()
      onSessionExpired?.()
      return Promise.reject(refreshError)
    }
  }
)

export function getApiErrorMessage(err: unknown, fallback = 'Terjadi kesalahan'): string {
  if (axios.isAxiosError<ApiEnvelope<unknown>>(err)) {
    if (!err.response) {
      return 'Tidak dapat terhubung ke server. Periksa koneksi internet kamu.'
    }
    return err.response.data?.message || err.message || fallback
  }
  if (err instanceof Error) return err.message
  return fallback
}
```

## Referensi Dokumentasi Resmi

- [Expo SecureStore Documentation](https://docs.expo.dev/versions/latest/sdk/securestore/)
- [Expo Environment Variables (`EXPO_PUBLIC_*`)](https://docs.expo.dev/guides/environment-variables/)
- [Axios Interceptors](https://axios-http.com/docs/interceptors)

## Challenge

### Challenge 1: Uji Koneksi ke `/health` Backend Go

Jalankan backend Go via `docker compose up -d`, lalu panggil `apiClient.get('/health')` dari layar awal React Native dan tampilkan statusnya.

<details>
<summary>Lihat solusi</summary>

```tsx
useEffect(() => {
  apiClient
    .get<{ status: string }>('/health')
    .then((res) => console.log('Backend Go:', res.data.status))
    .catch((err) => console.warn(getApiErrorMessage(err)))
}, [])
```

</details>

### Challenge 2: Kenapa Tidak Boleh Memakai `localhost` di HP Fisik?

Jelaskan mengapa `http://localhost:8080` gagal saat menjalankan Expo Go di HP fisik yang terhubung ke laptop kamu.

<details>
<summary>Lihat solusi</summary>

Di HP fisik, `localhost` menunjuk ke perangkat HP itu sendiri, bukan laptop tempat backend Go berjalan. Kamu harus mengisi `EXPO_PUBLIC_API_BASE_URL` dengan alamat IP LAN laptop (misalnya `http://192.168.1.10:8080`) pada jaringan Wi-Fi yang sama dan memastikan firewall mengizinkan port `8080`.

</details>

## Ringkasan

- `expo-secure-store` mengenkripsi access token dan refresh token di Keystore/Keychain perangkat.
- `apiConfig.ts` menangani perbedaan URL Android emulator (`10.0.2.2`), iOS simulator (`localhost`), dan device fisik via `EXPO_PUBLIC_API_BASE_URL`.
- Axios interceptor dengan `refreshPromise` tunggal merotasi JWT secara aman tanpa memicu reuse detection di backend Go.

Lanjut ke [Auth Flow di React Native: AuthContext, Login, Register, Logout, dan Auto-Login](/blog/react-native-dasar-04-auth-context-login-register).
