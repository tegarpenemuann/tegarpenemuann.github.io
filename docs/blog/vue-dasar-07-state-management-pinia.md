---
title: "State Management Modern dengan Pinia (Setup Stores, Getters, Actions, & Persistence)"
---

# State Management Modern dengan Pinia (Setup Stores, Getters, Actions, & Persistence)

Ketika state seperti data user login, keranjang belanja, atau daftar notifikasi perlu dibaca dan diubah dari banyak halaman (navbar, sidebar, profil, dan guard router), kita memakai **Pinia**, library state management resmi Vue 3 yang super ringan, modular, dan mendukung TypeScript penuh tanpa boilerplate `mutations` ala Vuex!

## 1. Setup Store: Cara Paling Modern Menulis Store di Pinia

Di Pinia, **Setup Store** memakai sintaks yang 100% sama dengan Composition API (`ref`, `computed`, `function`):
- `ref()` menjadi **State**
- `computed()` menjadi **Getters**
- `function()` menjadi **Actions**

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

## 2. Aturan Wajib `storeToRefs()` Saat Destructuring!

Kesalahan nomor 1 pengguna baru Pinia: men-destructure state/getter langsung dari store!

```vue
<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useNotificationStore } from '@/stores/useNotificationStore'

const notificationStore = useNotificationStore()

// BENAR: state & getter wajib lewat storeToRefs() agar tetap reaktif!
const { toasts, hasToasts } = storeToRefs(notificationStore)

// BENAR: action (fungsi) boleh langsung di-destructure biasa!
const { push, dismiss } = notificationStore
</script>

<template>
  <button type="button" @click="push('Data berhasil disimpan!', 'success')">
    Tampilkan Toast
  </button>

  <ul v-if="hasToasts">
    <li v-for="t in toasts" :key="t.id" @click="dismiss(t.id)">
      [{{ t.type }}] {{ t.text }}
    </li>
  </ul>
</template>
```

## 3. Memisahkan Store per Domain & Menyimpan Preferensi UI

Hindari membuat 1 store raksasa berisi semua hal. Pecah berdasarkan domain:
- `useAuthStore`: status user login & session hydration (tanpa menyimpan token sensitif di `localStorage`!).
- `useTodoStore`: daftar todo, filter, pagination, dan optimistic update.
- `usePreferenceStore`: preferensi UI non-sensitif seperti tema terang/gelap (`theme: 'light' | 'dark'`).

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

> **Catatan keamanan**: `localStorage` aman untuk preferensi UI seperti Dark Mode atau lebar sidebar, **tetapi JANGAN pernah menyimpan JWT Access/Refresh Token di `localStorage`** karena rawan dicuri lewat XSS! Di bagian 09 dan 10 nanti kita memakai **HttpOnly Cookie**.

## 4. Menggunakan Store di Luar Komponen (Misalnya di `router.beforeEach`)

Pastikan `useAuthStore()` dipanggil **di dalam callback guard** (setelah `app.use(createPinia())` dijalankan di `main.ts`), bukan di level paling atas file `router/index.ts`!

```ts
router.beforeEach(async (to) => {
  // BENAR: dipanggil saat navigasi berjalan, setelah Pinia aktif!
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

## Referensi Dokumentasi Resmi

- [Pinia Official Docs: Defining a Store (Setup Stores)](https://pinia.vuejs.org/core-concepts/)
- [Using a Store Outside of a Component](https://pinia.vuejs.org/core-concepts/outside-component-usage.html)

## Challenge

### Challenge 1: Kenapa `const { count } = useCounterStore()` Menghilangkan Reaktivitas?

Jelaskan penyebab UI tidak ikut berubah saat `count` di-destructure langsung dari store Pinia, dan tunjukkan cara memperbaikinya.

<details>
<summary>Lihat solusi</summary>

Store Pinia dibungkus oleh `reactive()`. Sama seperti object `reactive` biasa, men-destructure properti primitif langsung dari store hanya menyalin nilai statisnya saat itu dan memutus koneksi proxy. Perbaikannya adalah memakai **`const { count } = storeToRefs(useCounterStore())`** untuk state/getters, sementara actions tetap bisa di-destructure langsung.

</details>

### Challenge 2: Tambahkan Action `$reset` Manual pada Setup Store

Pinia hanya menyediakan `$reset()` otomatis pada Options Store. Bagaimana cara menyediakan fungsi `reset()` bersih di dalam Setup Store `useFilterStore`?

<details>
<summary>Lihat solusi</summary>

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

## Ringkasan

- Gunakan **Setup Store (`defineStore(id, () => { ... })`)** untuk pengalaman TypeScript & Composition API yang konsisten.
- Selalu gunakan **`storeToRefs(store)`** saat men-destructure state atau getter.
- Panggil `use*Store()` di dalam callback `router.beforeEach`, bukan di top-level modul router.

Lanjut ke [Unit & Component Testing (Vitest + Vue Test Utils), Teleport/Transition, dan Optimasi Build Produksi](/blog/vue-dasar-08-testing-vitest-optimasi-build).
