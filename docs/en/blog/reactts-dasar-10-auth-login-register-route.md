---
title: "Auth Flow in ReactTS: AuthContext, Register, Login, Logout, and Protected Routes"
---

# Auth Flow in ReactTS: AuthContext, Register, Login, Logout, and Protected Routes

With our Axios client and auto-refresh queue ready, we now build the complete ReactTS authentication flow: `authService`, `AuthContext` (with session hydration on page reload and `auth:expired` handling), `ProtectedRoute`, and the `LoginPage` and `RegisterPage` screens.

## Auth Service (`src/services/authService.ts`)

Keep HTTP calls inside `src/services/` so UI components remain focused on presentation:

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

`AuthContext` hydrates the signed-in user on startup (if tokens exist), exposes `login`, `register`, `logout`, and `setUser`, and listens for `auth:expired` events emitted by the Axios interceptor:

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

- `AuthContext` keeps session state synchronized across reloads and expired-token events.
- `logout()` calls `POST /api/v1/auth/logout` to revoke the refresh token in PostgreSQL before clearing local storage.
- `ProtectedRoute` guards Profile and Todo routes so only authenticated users can access them.

Next: [Profile Update and Avatar Image CRUD with FormData in ReactTS](/en/blog/reactts-dasar-11-profile-avatar-upload).
