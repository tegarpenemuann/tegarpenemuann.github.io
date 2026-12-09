---
title: "Auth Flow di React Native: AuthContext, Login, Register, Logout, dan Auto-Login"
---

# Auth Flow di React Native: AuthContext, Login, Register, Logout, dan Auto-Login

Dengan `apiClient` dan `tokenStorage` siap pakai, sekarang kita bangun **`authService`**, **`AuthContext`** (termasuk auto-login saat aplikasi dibuka dan redirect otomatis dengan Expo Router), serta layar **`Login`** dan **`Register`**.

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
      // Tetap bersihkan token lokal meski sedang offline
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
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider')
  return ctx
}
```

## Proteksi Rute Otomatis di Root Layout (`app/_layout.tsx`)

Di Expo Router, cukup pantau `user`, `isLoading`, dan `segments` di `app/_layout.tsx` untuk memindahkan user secara otomatis antara grup `(auth)` dan `(app)`:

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

## Layar Login (`app/(auth)/login.tsx`)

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
      Alert.alert('Validasi', 'Masukkan email dan password yang valid.')
      return
    }
    setSubmitting(true)
    try {
      await login(email, password)
    } catch (err) {
      Alert.alert('Login Gagal', getApiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <FormScreenContainer>
      <Text style={styles.heading}>Masuk ke Akun</Text>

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
          {submitting ? 'Memproses...' : 'Masuk'}
        </Text>
      </Pressable>

      <Link href="/(auth)/register" style={styles.link}>
        Belum punya akun? Daftar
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

## Referensi Dokumentasi Resmi

- [Expo Router Authentication Guide](https://docs.expo.dev/router/reference/authentication/)
- [React Native `TextInput`](https://reactnative.dev/docs/textinput)

## Challenge

### Challenge 1: Lengkapi Layar `app/(auth)/register.tsx`

Buat layar `RegisterScreen` dengan input `name`, `email`, dan `password` (minimal 8 karakter), lalu panggil `register(name, email, password)`.

<details>
<summary>Lihat solusi</summary>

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
      Alert.alert('Validasi', 'Nama minimal 2 karakter.')
      return
    }
    if (!email.includes('@') || password.length < 8) {
      Alert.alert('Validasi', 'Email harus valid dan password minimal 8 karakter.')
      return
    }
    setSubmitting(true)
    try {
      await register(name, email, password)
    } catch (err) {
      Alert.alert('Registrasi Gagal', getApiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <FormScreenContainer>
      <Text style={styles.heading}>Daftar Akun Baru</Text>
      <TextInput
        style={styles.input}
        placeholder="Nama Lengkap"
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
        placeholder="Password (min. 8 karakter)"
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
          {submitting ? 'Mendaftar...' : 'Daftar'}
        </Text>
      </Pressable>
      <Link href="/(auth)/login" style={styles.link}>
        Sudah punya akun? Masuk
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

### Challenge 2: Kenapa Memakai `router.replace` Bukan `router.push` di `AuthGate`?

Jelaskan perbedaan perilaku tombol Back Android jika `AuthGate` memakai `router.push('/(app)')` alih-alih `router.replace('/(app)')`.

<details>
<summary>Lihat solusi</summary>

`router.push` menumpuk layar baru di atas layar Login, sehingga menekan tombol Back Android setelah login akan membawa pengguna kembali ke layar Login. `router.replace` mengganti stack agar layar Login tidak lagi ada di riwayat navigasi.

</details>

## Ringkasan

- `AuthContext` memulihkan sesi secara otomatis dari `SecureStore` saat aplikasi dibuka dan mendengarkan callback `setSessionExpiredHandler`.
- `AuthGate` di `app/_layout.tsx` menjaga perpindahan otomatis antara grup rute `(auth)` dan `(app)`.
- `logout()` mencabut refresh token di PostgreSQL sebelum membersihkan token lokal.

Lanjut ke [Update Profile dan CRUD Avatar Image dengan expo-image-picker dan FormData](/blog/react-native-dasar-05-image-picker-avatar-crud).
