---
title: "Modern State Management with Pinia (Setup Stores, Getters, Actions, & Persistence)"
---

# Modern State Management with Pinia (Setup Stores, Getters, Actions, & Persistence)

When shared state like the authenticated user, shopping cart, or toast notifications must be accessed across multiple pages (navbar, sidebar, profile, and route guards), use **Pinia**: Vue 3's official, lightweight, fully TypeScript-native state management library with zero Vuex `mutations` boilerplate!

## 1. Setup Stores: The Modern Way to Write Pinia Stores

In Pinia, a **Setup Store** uses the exact same Composition API primitives you already know (`ref`, `computed`, `function`):
- `ref()` becomes **State**
- `computed()` becomes **Getters**
- `function()` becomes **Actions**

```ts
// src/stores/useNotificationStore.ts
import { ref, computed } from 'vue'
import { defineStore } from 'pinia'

export interface ToastMessage {
  id: number
  text: string
  type: 'success' | 'error' | 'info'
}

export const useNotificationStore = defineStore('notification', () => {
  // State
  const toasts = ref<ToastMessage[]>([])
  let nextId = 1

  // Getter
  const hasToasts = computed(() => toasts.value.length > 0)

  // Actions
  function push(text: string, type: ToastMessage['type'] = 'info', durationMs = 3500) {
    const id = nextId++
    toasts.value.push({ id, text, type })
    setTimeout(() => dismiss(id), durationMs)
  }

  function dismiss(id: number) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  return { toasts, hasToasts, push, dismiss }
})
```

## 2. The Mandatory `storeToRefs()` Rule When Destructuring!

The #1 Pinia beginner pitfall is destructuring state/getters directly off a store!

```vue
<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useNotificationStore } from '@/stores/useNotificationStore'

const notificationStore = useNotificationStore()

// RIGHT: state & getters MUST go through storeToRefs() to stay reactive!
const { toasts, hasToasts } = storeToRefs(notificationStore)

// RIGHT: actions (functions) can be destructured directly!
const { push, dismiss } = notificationStore
</script>

<template>
  <button type="button" @click="push('Saved successfully!', 'success')">
    Show Toast
  </button>

  <ul v-if="hasToasts">
    <li v-for="t in toasts" :key="t.id" @click="dismiss(t.id)">
      [{{ t.type }}] {{ t.text }}
    </li>
  </ul>
</template>
```

## 3. Splitting Stores by Domain & Persisting Non-Sensitive UI Preferences

Never dump everything into one giant store. Organize by domain:
- `useAuthStore`: logged-in user & session hydration (never store sensitive tokens in `localStorage`!).
- `useTodoStore`: todos list, filters, pagination, and optimistic updates.
- `usePreferenceStore`: non-sensitive UI preferences like light/dark theme (`theme: 'light' | 'dark'`).

```ts
// src/stores/usePreferenceStore.ts
import { ref, watch } from 'vue'
import { defineStore } from 'pinia'

export const usePreferenceStore = defineStore('preference', () => {
  const saved = localStorage.getItem('app-theme')
  const theme = ref<'light' | 'dark'>(saved === 'dark' ? 'dark' : 'light')

  watch(
    theme,
    (val) => {
      localStorage.setItem('app-theme', val)
      document.documentElement.classList.toggle('dark', val === 'dark')
    },
    { immediate: true }
  )

  function toggleTheme() {
    theme.value = theme.value === 'dark' ? 'light' : 'dark'
  }

  return { theme, toggleTheme }
})
```

> **Security note**: `localStorage` is great for UI preferences like Dark Mode, **but NEVER store JWT Access or Refresh Tokens in `localStorage`** because XSS can steal them! In parts 09 and 10 we use **`HttpOnly` Cookies**.

## 4. Calling Stores Outside Components (e.g., `router.beforeEach`)

Always invoke `useAuthStore()` **inside the navigation guard callback** (after `app.use(createPinia())` runs in `main.ts`), never at the top level of `router/index.ts`!

```ts
router.beforeEach(async (to) => {
  // RIGHT: called during navigation once Pinia is active!
  const auth = useAuthStore()
  if (!auth.isHydrated) {
    await auth.fetchProfile()
  }
  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  return true
})
```

## Official Documentation References

- [Pinia Official Docs: Defining a Store (Setup Stores)](https://pinia.vuejs.org/core-concepts/)
- [Using a Store Outside of a Component](https://pinia.vuejs.org/core-concepts/outside-component-usage.html)

## Challenges

### Challenge 1: Why Does `const { count } = useCounterStore()` Break Reactivity?

Explain why the UI stops reacting when `count` is destructured directly from a Pinia store, and show the fix.

<details>
<summary>Show solution</summary>

A Pinia store is wrapped in `reactive()`. Just like any `reactive()` object, destructuring a primitive property directly copies its snapshot value and detaches it from the reactive proxy. Always use **`const { count } = storeToRefs(useCounterStore())`** for state and getters (while actions can be destructured normally).

</details>

### Challenge 2: Add a Clean `reset()` Action to a Setup Store

Pinia only provides built-in `$reset()` on Options Stores. How do you expose a clean `reset()` action in a `useFilterStore` Setup Store?

<details>
<summary>Show solution</summary>

```ts
export const useFilterStore = defineStore('filter', () => {
  const search = ref('')
  const status = ref<'all' | 'active' | 'done'>('all')

  function reset() {
    search.value = ''
    status.value = 'all'
  }

  return { search, status, reset }
})
```

</details>

## Summary

- Use **Setup Stores (`defineStore(id, () => { ... })`)** for clean Composition API & TypeScript ergonomics.
- Always wrap destructured state and getters with **`storeToRefs(store)`**.
- Invoke `use*Store()` inside `router.beforeEach`, never at module top level.

Next: [Unit & Component Testing (Vitest + Vue Test Utils), Teleport/Transition, and Production Build Optimization](/en/blog/vue-dasar-08-testing-vitest-optimasi-build).
