---
title: "Auth Flow di ReactTS: AuthContext, Register, Login, Logout, dan Protected Route"
---

# Auth Flow di ReactTS: AuthContext, Register, Login, Logout, dan Protected Route

Dengan Axios client dan auto-refresh token sudah siap, sekarang kita membangun lapisan autentikasi ReactTS secara utuh: `authService`, `AuthContext` (mendukung auto-login saat reload halaman dan penanganan event `auth:expired`), `ProtectedRoute`, serta halaman `LoginPage` dan `RegisterPage`.

## Auth Service (`src/services/authService.ts`)

Pisahkan panggilan endpoint API ke folder `src/services/` agar komponen UI tetap bersih:

```ts
import { apiClient } from '../lib/apiClient'
import type { ApiEnvelope, AuthData, User } from '../types/api'

export const authService = {
  async register(name: string, email: string, password: string): Promise<AuthData> {
    const res = await apiClient.post<ApiEnvelope<AuthData>>('/api/v1/auth/register', {
      name,
      email,
      password
    })
    return res.data.data!
  },

  async login(email: string, password: string): Promise<AuthData> {
    const res = await apiClient.post<ApiEnvelope<AuthData>>('/api/v1/auth/login', {
      email,
      password
    })
    return res.data.data!
  },

  async logout(refreshToken: string): Promise<void> {
    await apiClient.post('/api/v1/auth/logout', {
      refresh_token: refreshToken
    })
  },

  async getProfile(): Promise<User> {
    const res = await apiClient.get<ApiEnvelope<User>>('/api/v1/profile')
    return res.data.data!
  }
}
```

## AuthContext (`src/context/AuthContext.tsx`)

`AuthContext` memuat profil user saat aplikasi pertama dibuka (jika token tersimpan di storage), menyimpan state `user`, menyediakan aksi `login`/`register`/`logout`/`setUser`, dan mendengarkan event `auth:expired` dari interceptor:

```tsx
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode
} from 'react'
import { tokenStorage } from '../lib/tokenStorage'
import { authService } from '../services/authService'
import type { User } from '../types/api'

type AuthContextValue = {
  user: User | null
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  setUser: (user: User) => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function hydrateSession() {
      if (!tokenStorage.getAccess() && !tokenStorage.getRefresh()) {
        setIsLoading(false)
        return
      }
      try {
        const profile = await authService.getProfile()
        setUser(profile)
      } catch {
        tokenStorage.clear()
        setUser(null)
      } finally {
        setIsLoading(false)
      }
    }

    hydrateSession()

    function handleExpired() {
      setUser(null)
    }
    window.addEventListener('auth:expired', handleExpired)
    return () => window.removeEventListener('auth:expired', handleExpired)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const data = await authService.login(email, password)
    tokenStorage.setTokens(data.access_token, data.refresh_token)
    setUser(data.user)
  }, [])

  const register = useCallback(async (name: string, email: string, password: string) => {
    const data = await authService.register(name, email, password)
    tokenStorage.setTokens(data.access_token, data.refresh_token)
    setUser(data.user)
  }, [])

  const logout = useCallback(async () => {
    const refresh = tokenStorage.getRefresh()
    try {
      if (refresh) {
        await authService.logout(refresh)
      }
    } finally {
      tokenStorage.clear()
      setUser(null)
    }
  }, [])

  return (
    <AuthContext.Provider
      value={{ user, isLoading, login, register, logout, setUser }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider')
  return ctx
}
```

## Protected Route dan Halaman Login / Register

Buat `src/components/ProtectedRoute.tsx`:

```tsx
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export function ProtectedRoute() {
  const { user, isLoading } = useAuth()

  if (isLoading) return <p>Memeriksa sesi...</p>
  if (!user) return <Navigate to="/login" replace />

  return <Outlet />
}
```

Buat `src/pages/LoginPage.tsx`:

```tsx
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getApiErrorMessage } from '../lib/apiClient'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await login(email, password)
      navigate('/todos', { replace: true })
    } catch (err) {
      setError(getApiErrorMessage(err, 'Login gagal'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main>
      <h1>Masuk</h1>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={handleSubmit}>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          required
        />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          required
        />
        <button type="submit" disabled={submitting}>
          {submitting ? 'Memproses...' : 'Masuk'}
        </button>
      </form>
      <p>
        Belum punya akun? <Link to="/register">Daftar</Link>
      </p>
    </main>
  )
}
```

Buat `src/pages/RegisterPage.tsx` dengan struktur serupa (field `name`, `email`, `password` minimal 8 karakter, memanggil `register(name, email, password)` lalu `navigate('/todos', { replace: true })`).

## Referensi Dokumentasi Resmi

- [Dokumentasi React Router](https://reactrouter.com/)
- [React `useContext` Reference](https://react.dev/reference/react/useContext)

## Challenge

### Challenge 1: Lengkapi `RegisterPage.tsx`

Buat komponen `RegisterPage` lengkap dengan validasi panjang password minimal 8 karakter di sisi client sebelum mengirim request ke backend Go.

<details>
<summary>Lihat solusi</summary>

```tsx
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getApiErrorMessage } from '../lib/apiClient'

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (password.length < 8) {
      setError('Password minimal 8 karakter')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      await register(name, email, password)
      navigate('/todos', { replace: true })
    } catch (err) {
      setError(getApiErrorMessage(err, 'Registrasi gagal'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main>
      <h1>Daftar Akun</h1>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={handleSubmit}>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nama lengkap"
          required
        />
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          required
        />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password (min. 8 karakter)"
          required
        />
        <button type="submit" disabled={submitting}>
          {submitting ? 'Mendaftar...' : 'Daftar'}
        </button>
      </form>
      <p>
        Sudah punya akun? <Link to="/login">Masuk</Link>
      </p>
    </main>
  )
}
```

</details>

### Challenge 2: Komponen `GuestRoute`

Buat wrapper `GuestRoute` agar user yang sudah login otomatis dialihkan ke `/todos` jika mencoba membuka `/login` atau `/register`.

<details>
<summary>Lihat solusi</summary>

```tsx
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export function GuestRoute() {
  const { user, isLoading } = useAuth()

  if (isLoading) return <p>Memuat...</p>
  if (user) return <Navigate to="/todos" replace />

  return <Outlet />
}
```

</details>

## Ringkasan

- `AuthContext` menjaga status sesi tetap sinkron lintas halaman, termasuk saat refresh browser dan saat sesi expired.
- `logout()` memanggil `POST /api/v1/auth/logout` untuk mencabut refresh token di PostgreSQL sebelum membersihkan storage lokal.
- `ProtectedRoute` memastikan halaman Profile dan Todo hanya bisa diakses oleh user terautentikasi.

Lanjut ke [Update Profile dan CRUD Gambar Avatar dengan FormData di ReactTS](/blog/reactts-dasar-11-profile-avatar-upload).
