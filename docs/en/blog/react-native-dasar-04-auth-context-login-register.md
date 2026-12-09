---
title: "Auth Flow in React Native: AuthContext, Login, Register, Logout, and Auto-Login"
---

# Auth Flow in React Native: AuthContext, Login, Register, Logout, and Auto-Login

With `apiClient` and `tokenStorage` ready, we now build **`authService`**, **`AuthContext`** (handling startup auto-login and Expo Router redirects), plus the **`Login`** and **`Register`** screens.

## Auth Service (`src/services/authService.ts`)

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

```tsx
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode
} from 'react'
import { setSessionExpiredHandler } from '../lib/apiClient'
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
    setSessionExpiredHandler(() => {
      setUser(null)
    })

    async function hydrate() {
      const [access, refresh] = await Promise.all([
        tokenStorage.getAccess(),
        tokenStorage.getRefresh()
      ])
      if (!access && !refresh) {
        setIsLoading(false)
        return
      }
      try {
        const profile = await authService.getProfile()
        setUser(profile)
      } catch {
        await tokenStorage.clear()
        setUser(null)
      } finally {
        setIsLoading(false)
      }
    }

    hydrate()
    return () => setSessionExpiredHandler(null)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const data = await authService.login(email.trim(), password)
    await tokenStorage.setTokens(data.access_token, data.refresh_token)
    setUser(data.user)
  }, [])

  const register = useCallback(async (name: string, email: string, password: string) => {
    const data = await authService.register(name.trim(), email.trim(), password)
    await tokenStorage.setTokens(data.access_token, data.refresh_token)
    setUser(data.user)
  }, [])

  const logout = useCallback(async () => {
    const refresh = await tokenStorage.getRefresh()
    try {
      if (refresh) {
        await authService.logout(refresh)
      }
    } catch {
      // Clear local tokens even when offline
    } finally {
      await tokenStorage.clear()
      setUser(null)
    }
  }, [])

  return (
    <AuthContext.Provider value={{ user, isLoading, login, register, logout, setUser }}>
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

## Automatic Route Protection in Root Layout (`app/_layout.tsx`)

Watch `user`, `isLoading`, and `segments` inside `app/_layout.tsx` to redirect seamlessly between `(auth)` and `(app)`:

```tsx
import { Slot, useRouter, useSegments } from 'expo-router'
import { useEffect } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { AuthProvider, useAuth } from '../src/context/AuthContext'

function AuthGate() {
  const { user, isLoading } = useAuth()
  const segments = useSegments()
  const router = useRouter()

  useEffect(() => {
    if (isLoading) return

    const inAuthGroup = segments[0] === '(auth)'
    if (!user && !inAuthGroup) {
      router.replace('/(auth)/login')
    } else if (user && inAuthGroup) {
      router.replace('/(app)')
    }
  }, [user, isLoading, segments, router])

  if (isLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color="#6366f1" />
      </View>
    )
  }

  return <Slot />
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  )
}
```

## Login Screen (`app/(auth)/login.tsx`)

```tsx
import { Link } from 'expo-router'
import { useState } from 'react'
import { Alert, Pressable, StyleSheet, Text, TextInput } from 'react-native'
import { FormScreenContainer } from '../../components/FormScreenContainer'
import { useAuth } from '../../src/context/AuthContext'
import { getApiErrorMessage } from '../../src/lib/apiClient'

export default function LoginScreen() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleLogin() {
    if (!email.includes('@') || !password) {
      Alert.alert('Validation', 'Please enter a valid email and password.')
      return
    }
    setSubmitting(true)
    try {
      await login(email, password)
    } catch (err) {
      Alert.alert('Sign In Failed', getApiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <FormScreenContainer>
      <Text style={styles.heading}>Sign In</Text>

      <TextInput
        style={styles.input}
        placeholder="Email"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />

      <TextInput
        style={styles.input}
        placeholder="Password"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />

      <Pressable
        style={[styles.button, submitting && styles.buttonDisabled]}
        disabled={submitting}
        onPress={handleLogin}
      >
        <Text style={styles.buttonText}>
          {submitting ? 'Signing in...' : 'Sign In'}
        </Text>
      </Pressable>

      <Link href="/(auth)/register" style={styles.link}>
        No account yet? Register
      </Link>
    </FormScreenContainer>
  )
}

const styles = StyleSheet.create({
  heading: { fontSize: 24, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 12,
    fontSize: 15
  },
  button: {
    backgroundColor: '#6366f1',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#ffffff', fontWeight: '700', fontSize: 15 },
  link: { color: '#4f46e5', textAlign: 'center', marginTop: 12, fontWeight: '600' }
})
```

## Official Documentation

- [Expo Router Authentication Guide](https://docs.expo.dev/router/reference/authentication/)
- [React Native `TextInput`](https://reactnative.dev/docs/textinput)

## Challenges

### Challenge 1: Implement `app/(auth)/register.tsx`

Build `RegisterScreen` with `name`, `email`, and `password` (minimum 8 characters), calling `register(name, email, password)`.

<details>
<summary>Show solution</summary>

```tsx
import { Link } from 'expo-router'
import { useState } from 'react'
import { Alert, Pressable, StyleSheet, Text, TextInput } from 'react-native'
import { FormScreenContainer } from '../../components/FormScreenContainer'
import { useAuth } from '../../src/context/AuthContext'
import { getApiErrorMessage } from '../../src/lib/apiClient'

export default function RegisterScreen() {
  const { register } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleRegister() {
    if (name.trim().length < 2) {
      Alert.alert('Validation', 'Name must be at least 2 characters.')
      return
    }
    if (!email.includes('@') || password.length < 8) {
      Alert.alert('Validation', 'Enter a valid email and a password of at least 8 characters.')
      return
    }
    setSubmitting(true)
    try {
      await register(name, email, password)
    } catch (err) {
      Alert.alert('Registration Failed', getApiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <FormScreenContainer>
      <Text style={styles.heading}>Create Account</Text>
      <TextInput
        style={styles.input}
        placeholder="Full Name"
        value={name}
        onChangeText={setName}
      />
      <TextInput
        style={styles.input}
        placeholder="Email"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        style={styles.input}
        placeholder="Password (min. 8 characters)"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />
      <Pressable
        style={[styles.button, submitting && styles.buttonDisabled]}
        disabled={submitting}
        onPress={handleRegister}
      >
        <Text style={styles.buttonText}>
          {submitting ? 'Creating account...' : 'Register'}
        </Text>
      </Pressable>
      <Link href="/(auth)/login" style={styles.link}>
        Already have an account? Sign In
      </Link>
    </FormScreenContainer>
  )
}

const styles = StyleSheet.create({
  heading: { fontSize: 24, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 12,
    fontSize: 15
  },
  button: {
    backgroundColor: '#6366f1',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#ffffff', fontWeight: '700', fontSize: 15 },
  link: { color: '#4f46e5', textAlign: 'center', marginTop: 12, fontWeight: '600' }
})
```

</details>

### Challenge 2: Why Use `router.replace` Instead of `router.push` in `AuthGate`?

Explain the Android back button behavior difference if `AuthGate` called `router.push('/(app)')` instead of `router.replace('/(app)')`.

<details>
<summary>Show solution</summary>

`router.push` leaves the Login screen underneath on the navigation stack, so pressing Android's Back button after signing in would send the user back to Login. `router.replace` swaps the stack cleanly so Login is removed from history.

</details>

## Summary

- `AuthContext` restores sessions from `SecureStore` on launch and responds to `setSessionExpiredHandler`.
- `AuthGate` in `app/_layout.tsx` redirects users cleanly between `(auth)` and `(app)` route groups.
- `logout()` revokes the refresh token in PostgreSQL before wiping local tokens.

Next: [Profile Update and Avatar Image CRUD with expo-image-picker and FormData](/en/blog/react-native-dasar-05-image-picker-avatar-crud).
