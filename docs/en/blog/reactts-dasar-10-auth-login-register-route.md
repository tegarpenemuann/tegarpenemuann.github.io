---
title: "Auth Flow in ReactTS: AuthContext, Register, Login, Logout, and Protected Routes"
---

# Auth Flow in ReactTS: AuthContext, Register, Login, Logout, and Protected Routes

With our Axios client (`withCredentials: true`) and HttpOnly Cookie auto-refresh queue ready, we now build the complete ReactTS authentication flow: `authService`, `AuthContext` (with session hydration on page reload via `GET /api/v1/profile` and `auth:expired` handling), `ProtectedRoute`, and the `LoginPage` and `RegisterPage` screens.

## Auth Service (`src/services/authService.ts`)

Keep HTTP calls inside `src/services/`. Because the browser manages `access_token` and `refresh_token` automatically via **HttpOnly Cookies**, `logout()` needs no manual token payload:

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

  async logout(): Promise<void> {
    await apiClient.post('/api/v1/auth/logout')
  },

  async getProfile(): Promise<User> {
    const res = await apiClient.get<ApiEnvelope<User>>('/api/v1/profile')
    return res.data.data!
  }
}
```

## AuthContext (`src/context/AuthContext.tsx`)

Because JavaScript cannot inspect **HttpOnly Cookies**, the standard way to restore sessions on startup (`hydrateSession`) is calling `GET /api/v1/profile` directly:
- If the `access_token` cookie is valid, the profile returns immediately.
- If `access_token` expired while the `refresh_token` cookie is still valid, our Axios interceptor automatically calls `/api/v1/auth/refresh` and retries `/api/v1/profile`.
- If the visitor is not signed in, the call fails with `401` and `user` is cleanly set to `null`.

```tsx
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode
} from 'react'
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
      try {
        const profile = await authService.getProfile()
        setUser(profile)
      } catch {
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
    // Browser automatically stores HttpOnly Cookies from Set-Cookie headers
    setUser(data.user)
  }, [])

  const register = useCallback(async (name: string, email: string, password: string) => {
    const data = await authService.register(name, email, password)
    setUser(data.user)
  }, [])

  const logout = useCallback(async () => {
    try {
      // Backend revokes the refresh token in PostgreSQL and clears both cookies (MaxAge=-1)
      await authService.logout()
    } finally {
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
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
```

## Protected Route and Login / Register Pages

Create `src/components/ProtectedRoute.tsx`:

```tsx
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export function ProtectedRoute() {
  const { user, isLoading } = useAuth()

  if (isLoading) return <p>Checking session...</p>
  if (!user) return <Navigate to="/login" replace />

  return <Outlet />
}
```

Create `src/pages/LoginPage.tsx`:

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
      setError(getApiErrorMessage(err, 'Login failed'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main>
      <h1>Sign In</h1>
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
          {submitting ? 'Signing in...' : 'Sign In'}
        </button>
      </form>
      <p>
        No account yet? <Link to="/register">Register</Link>
      </p>
    </main>
  )
}
```

Create `src/pages/RegisterPage.tsx` following the same pattern (`name`, `email`, `password` min 8 chars, calling `register(name, email, password)` then navigating to `/todos`).

## Official Documentation

- [React Router Documentation](https://reactrouter.com/)
- [React `useContext` Reference](https://react.dev/reference/react/useContext)

## Challenges

### Challenge 1: Build `RegisterPage.tsx`

Implement `RegisterPage` with client-side minimum password length validation (8 characters) before calling the Go API.

<details>
<summary>Show solution</summary>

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
      setError('Password must be at least 8 characters')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      await register(name, email, password)
      navigate('/todos', { replace: true })
    } catch (err) {
      setError(getApiErrorMessage(err, 'Registration failed'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main>
      <h1>Create Account</h1>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={handleSubmit}>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Full name"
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
          placeholder="Password (min. 8 characters)"
          required
        />
        <button type="submit" disabled={submitting}>
          {submitting ? 'Creating account...' : 'Register'}
        </button>
      </form>
      <p>
        Already have an account? <Link to="/login">Sign In</Link>
      </p>
    </main>
  )
}
```

</details>

### Challenge 2: `GuestRoute` Wrapper

Create a `GuestRoute` component that automatically redirects signed-in users to `/todos` if they visit `/login` or `/register`.

<details>
<summary>Show solution</summary>

```tsx
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export function GuestRoute() {
  const { user, isLoading } = useAuth()

  if (isLoading) return <p>Loading...</p>
  if (user) return <Navigate to="/todos" replace />

  return <Outlet />
}
```

</details>

## Summary

- `AuthContext` safely restores sessions through `GET /api/v1/profile` without ever reading or storing tokens in `localStorage`.
- `logout()` calls `POST /api/v1/auth/logout` so the Go backend revokes the refresh token in PostgreSQL and clears both HttpOnly Cookies in the browser.
- `ProtectedRoute` guards Profile and Todo routes so only authenticated users can access them.

Next: [Profile Update and Avatar Image CRUD with FormData in ReactTS](/en/blog/reactts-dasar-11-profile-avatar-upload).
