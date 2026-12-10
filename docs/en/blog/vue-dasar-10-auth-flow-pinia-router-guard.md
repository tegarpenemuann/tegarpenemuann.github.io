---
title: "Complete Auth Flow: Pinia Auth Store, Login/Register Forms, Session Hydration, & Protected Routes"
---

# Complete Auth Flow: Pinia Auth Store, Login/Register Forms, Session Hydration, & Protected Routes

Because `HttpOnly` Cookies are invisible to JavaScript, how does a Vue SPA know whether the user is still logged in after a page refresh (`F5`)? The answer is **Session Hydration**: on app startup, `useAuthStore` calls `GET /api/v1/profile`. If the server replies `200`, the session is active and the user's profile loads directly into Pinia!

## 1. Auth Service & Types (`src/services/authService.ts`)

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

## 2. Building `useAuthStore` in Pinia (`src/stores/useAuthStore.ts`)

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

  // Runs once on app boot / page reload (Session Hydration)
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
      // Backend set the HttpOnly Cookies; now hydrate the user profile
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

  // Register handler for when refresh token also expires inside Axios interceptor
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

## 3. Wiring `useAuthStore` to Vue Router Guards

In `src/router/index.ts`, wait for `hydrateSession()` before deciding whether to allow or redirect navigation:

```ts
import { useAuthStore } from '@/stores/useAuthStore'

router.beforeEach(async (to) => {
  const auth = useAuthStore()

  // Hydrate once on initial page load / refresh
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

## 4. Login Page (`src/views/LoginView.vue`)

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
    errorMessage.value = getApiErrorMessage(err, 'Invalid email or password')
  }
}
</script>

<template>
  <main class="auth-page">
    <form class="auth-card" @submit.prevent="handleLogin">
      <h1>Sign In</h1>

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
        {{ auth.isLoading ? 'Signing in...' : 'Sign In' }}
      </button>

      <p class="footer-link">
        New here? <RouterLink :to="{ name: 'register' }">Create an account</RouterLink>
      </p>
    </form>
  </main>
</template>
```

## Official Documentation References

- [Pinia Actions & Async State](https://pinia.vuejs.org/core-concepts/actions.html)
- [Vue Router Navigation Guards (Async Auth)](https://router.vuejs.org/guide/advanced/navigation-guards.html#Global-Before-Guards)

## Challenges

### Challenge 1: Redirect Immediately to `/login` When a Session Expires Mid-Use

If a user is viewing `/todos` and their refresh token expires (`401`), `registerSessionExpiredHandler` clears `user`, yet the browser remains on `/todos`. How do you redirect them automatically?

<details>
<summary>Show solution</summary>

Invoke `router.replace` inside the registered session-expired callback (or watch `auth.isAuthenticated` inside `AppLayout.vue`):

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

### Challenge 2: Why Does the `isHydrated` Flag Matter in `useAuthStore`?

What happens to UX if `router.beforeEach` calls `await auth.getProfile()` on every single route transition without checking `if (!auth.isHydrated)`?

<details>
<summary>Show solution</summary>

Without `isHydrated`, every client-side navigation (`/todos` -> `/profile` -> `/todos/1`) would block behind a redundant `GET /profile` round trip, making the SPA feel sluggish. With `isHydrated`, session verification executes **only once** on boot/reload!

</details>

## Summary

- **Session Hydration** (`GET /api/v1/profile` once on boot) lets your SPA restore login state seamlessly with **`HttpOnly` Cookies**.
- Combine **`useAuthStore`** + **`router.beforeEach`** + **`registerSessionExpiredHandler`** for airtight route protection.

Next: [Profile Update & Avatar Image CRUD with `FormData`, Live Preview, and Upload Progress](/en/blog/vue-dasar-11-profile-avatar-multipart-upload).
