---
title: "Axios Client, Expo SecureStore, and Auto JWT Refresh Token for Go API"
---

# Axios Client, Expo SecureStore, and Auto JWT Refresh Token for Go API

Now we build the networking bridge to our [Go Clean Architecture REST API](/en/blog/golang-clean-api-01-setup-clean-arch): platform-aware Base URLs, encrypted token storage with **`expo-secure-store`**, typed DTOs, and an **Axios Interceptor with a shared refresh queue** compatible with Go's Refresh Token Rotation.

## Installing Dependencies and Configuring Base URL

Install `axios` and `expo-secure-store`:

```bash
npm install axios
npx expo install expo-secure-store
```

Create `.env` in your Expo project root (`EXPO_PUBLIC_` variables are exposed to client code):

```dotenv
# Set to your machine's LAN IP for physical devices, e.g. http://192.168.1.10:8080
EXPO_PUBLIC_API_BASE_URL=
```

Create `src/lib/apiConfig.ts` so Android Emulators default to `10.0.2.2:8080` and iOS Simulators default to `localhost:8080`:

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

## Typed DTOs Matching the Go Backend (`src/types/api.ts`)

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

## Encrypted Token Storage (`src/lib/tokenStorage.ts`)

Never store JWTs in plain `AsyncStorage`. Use **`expo-secure-store`**, backed by Android Keystore and iOS Keychain:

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

## Axios Client with Auto-Refresh Queue (`src/lib/apiClient.ts`)

Because the Go backend enforces single-use **Refresh Token Rotation**, we deduplicate concurrent `401` refreshes through one shared `refreshPromise` and notify `AuthContext` via `setSessionExpiredHandler` if the refresh itself fails:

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
    throw new Error('Refresh token missing')
  }

  // Raw axios avoids re-entering apiClient interceptors
  const res = await axios.post<ApiEnvelope<AuthData>>(
    `${API_BASE_URL}/api/v1/auth/refresh`,
    { refresh_token: refreshToken }
  )

  const authData = res.data.data
  if (!authData) {
    throw new Error('Invalid refresh response')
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

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError<ApiEnvelope<unknown>>(err)) {
    if (!err.response) {
      return 'Unable to reach the server. Please check your internet connection.'
    }
    return err.response.data?.message || err.message || fallback
  }
  if (err instanceof Error) return err.message
  return fallback
}
```

## Official Documentation

- [Expo SecureStore Documentation](https://docs.expo.dev/versions/latest/sdk/securestore/)
- [Expo Environment Variables (`EXPO_PUBLIC_*`)](https://docs.expo.dev/guides/environment-variables/)
- [Axios Interceptors](https://axios-http.com/docs/interceptors)

## Challenges

### Challenge 1: Probe the Go Backend `/health` Endpoint

Start the Go backend with `docker compose up -d` and call `apiClient.get('/health')` from your React Native app to confirm connectivity.

<details>
<summary>Show solution</summary>

```tsx
useEffect(() => {
  apiClient
    .get<{ status: string }>('/health')
    .then((res) => console.log('Go Backend:', res.data.status))
    .catch((err) => console.warn(getApiErrorMessage(err)))
}, [])
```

</details>

### Challenge 2: Why Does `localhost` Fail on Physical Phones?

Explain why `http://localhost:8080` fails when testing in Expo Go on a physical phone connected to your laptop.

<details>
<summary>Show solution</summary>

On a physical phone, `localhost` resolves to the phone itself, not your development machine. Set `EXPO_PUBLIC_API_BASE_URL` to your laptop's LAN IP (such as `http://192.168.1.10:8080`) on the same Wi-Fi network and allow inbound port `8080` through your firewall.

</details>

## Summary

- `expo-secure-store` encrypts access and refresh tokens in the device Keystore/Keychain.
- `apiConfig.ts` handles Android emulator (`10.0.2.2`), iOS simulator (`localhost`), and physical device URLs via `EXPO_PUBLIC_API_BASE_URL`.
- A shared `refreshPromise` ensures safe JWT rotation on `401` without triggering backend reuse detection.

Next: [Auth Flow in React Native: AuthContext, Login, Register, Logout, and Auto-Login](/en/blog/react-native-dasar-04-auth-context-login-register).
