---
title: "Auth Flow Lengkap: Pinia Auth Store, Login/Register Form, Session Hydration, & Protected Routes"
---

# Auth Flow Lengkap: Pinia Auth Store, Login/Register Form, Session Hydration, & Protected Routes

Karena `HttpOnly` Cookie tidak dapat dibaca oleh JavaScript, bagaimana aplikasi Vue tahu apakah user masih login ketika halaman di-refresh (`F5`)? Jawabannya adalah **Session Hydration**: saat aplikasi pertama kali terbuka, `useAuthStore` memanggil `GET /api/v1/profile`. Jika respon `200`, sesi aktif dan profil user langsung dimuat ke Pinia!

## 1. Membuat Auth Service & Type (`src/services/authService.ts`)

```ts
// src/services/authService.ts
import { api } from './api'

export interface UserProfile {
  id: string
  name: string
  email: string
  avatar_url?: string
}

export interface LoginPayload {
  email: string
  password: string
}

export interface RegisterPayload {
  name: string
  email: string
  password: string
}

export const authService = {
  async register(payload: RegisterPayload) {
    const { data } = await api.post('/auth/register', payload)
    return data
  },
  async login(payload: LoginPayload) {
    const { data } = await api.post('/auth/login', payload)
    return data
  },
  async logout() {
    await api.post('/auth/logout')
  },
  async getProfile(): Promise<UserProfile> {
    const { data } = await api.get<{ data: UserProfile }>('/profile')
    return data.data
  },
}
```

## 2. Membangun `useAuthStore` di Pinia (`src/stores/useAuthStore.ts`)

```ts
// src/stores/useAuthStore.ts
import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { authService, type LoginPayload, type RegisterPayload, type UserProfile } from '@/services/authService'
import { registerSessionExpiredHandler } from '@/services/api'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<UserProfile | null>(null)
  const isHydrated = ref(false)
  const isLoading = ref(false)

  const isAuthenticated = computed(() => user.value !== null)

  // Dipanggil 1x saat boot / navigasi pertama (Session Hydration)
  async function hydrateSession() {
    if (isHydrated.value) return
    try {
      user.value = await authService.getProfile()
    } catch {
      user.value = null
    } finally {
      isHydrated.value = true
    }
  }

  async function login(payload: LoginPayload) {
    isLoading.value = true
    try {
      await authService.login(payload)
      // Backend sudah menyetel HttpOnly Cookie; sekarang ambil data profil terbaru
      user.value = await authService.getProfile()
      isHydrated.value = true
    } finally {
      isLoading.value = false
    }
  }

  async function register(payload: RegisterPayload) {
    isLoading.value = true
    try {
      await authService.register(payload)
    } finally {
      isLoading.value = false
    }
  }

  async function logout() {
    try {
      await authService.logout()
    } finally {
      user.value = null
    }
  }

  function clearLocalUser() {
    user.value = null
  }

  // Daftarkan callback jika refresh token ikut kadaluwarsa di Axios interceptor
  registerSessionExpiredHandler(clearLocalUser)

  return {
    user,
    isHydrated,
    isLoading,
    isAuthenticated,
    hydrateSession,
    login,
    register,
    logout,
    clearLocalUser,
  }
})
```

## 3. Menghubungkan `useAuthStore` dengan Vue Router Guard

Di `src/router/index.ts`, pastikan `hydrateSession()` selesai dieksekusi sebelum guard memutuskan mengizinkan atau me-redirect halaman:

```ts
import { useAuthStore } from '@/stores/useAuthStore'

router.beforeEach(async (to) => {
  const auth = useAuthStore()

  // Hydrate 1x saat halaman pertama kali dibuka / di-refresh
  if (!auth.isHydrated) {
    await auth.hydrateSession()
  }

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  if (to.meta.guestOnly && auth.isAuthenticated) {
    return { name: 'todos' }
  }

  return true
})
```

## 4. Halaman Login (`src/views/LoginView.vue`)

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/useAuthStore'
import { getApiErrorMessage } from '@/services/errorHelper'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const email = ref('')
const password = ref('')
const errorMessage = ref('')

async function handleLogin() {
  errorMessage.value = ''
  try {
    await auth.login({ email: email.value, password: password.value })
    const redirect =
      typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/')
        ? route.query.redirect
        : '/todos'
    await router.replace(redirect)
  } catch (err) {
    errorMessage.value = getApiErrorMessage(err, 'Email atau password salah')
  }
}
</script>

<template>
  <main class="auth-page">
    <form class="auth-card" @submit.prevent="handleLogin">
      <h1>Masuk ke Akun</h1>

      <p v-if="errorMessage" role="alert" class="alert-error">{{ errorMessage }}</p>

      <label>
        Email
        <input v-model.trim="email" type="email" required autocomplete="email" />
      </label>

      <label>
        Password
        <input v-model="password" type="password" required minlength="6" autocomplete="current-password" />
      </label>

      <button type="submit" :disabled="auth.isLoading">
        {{ auth.isLoading ? 'Memproses...' : 'Masuk' }}
      </button>

      <p class="footer-link">
        Belum punya akun? <RouterLink :to="{ name: 'register' }">Daftar di sini</RouterLink>
      </p>
    </form>
  </main>
</template>
```

## Referensi Dokumentasi Resmi

- [Pinia Actions & Async State](https://pinia.vuejs.org/core-concepts/actions.html)
- [Vue Router Navigation Guards (Async Auth)](https://router.vuejs.org/guide/advanced/navigation-guards.html#Global-Before-Guards)

## Challenge

### Challenge 1: Tangani Redirect ke `/login` Saat Sesi Expired di Tengah Pemakaian Aplikasi

Jika user sedang membuka `/todos`, lalu refresh token ikut expired (`401`), `registerSessionExpiredHandler` memanggil `clearLocalUser()`, tetapi user masih berada di URL `/todos`. Bagaimana otomatis mengarahkannya ke `/login`?

<details>
<summary>Lihat solusi</summary>

Tambahkan `watch` pada `auth.isAuthenticated` di `AppLayout.vue` (atau di `registerSessionExpiredHandler` langsung memanggil `router.replace`):

```ts
import router from '@/router'

registerSessionExpiredHandler(() => {
  user.value = null
  if (router.currentRoute.value.meta.requiresAuth) {
    router.replace({ name: 'login', query: { redirect: router.currentRoute.value.fullPath } })
  }
})
```

</details>

### Challenge 2: Kenapa Flag `isHydrated` Penting di `useAuthStore`?

Apa dampak performanya jika `router.beforeEach` selalu memanggil `await auth.getProfile()` tanpa mengecek `if (!auth.isHydrated)`?

<details>
<summary>Lihat solusi</summary>

Tanpa `isHydrated`, setiap perpindahan halaman (`/todos` -> `/profile` -> `/todos/1`) akan memblokir navigasi dengan 1 HTTP request `GET /profile` yang tidak perlu, membuat SPA terasa lambat seperti website multipage biasa. Dengan `isHydrated`, request pengecekan sesi hanya berjalan **1 kali** saat boot/reload!

</details>

## Ringkasan

- **Session Hydration** (`GET /api/v1/profile` sekali saat boot) memungkinkan status login bekerja mulus bersama **`HttpOnly` Cookie** tanpa membaca token di JS.
- Gabungkan **`useAuthStore`** + **`router.beforeEach`** + **`registerSessionExpiredHandler`** untuk proteksi route dan auto-redirect yang solid.

Lanjut ke [Update Profile & CRUD Image Avatar dengan `FormData`, Live Preview, dan Upload Progress](/blog/vue-dasar-11-profile-avatar-multipart-upload).
