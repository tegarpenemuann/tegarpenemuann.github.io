---
title: "Vue Router 4: Dynamic Routes, Nested Layouts, Lazy Loading, dan Navigation Guards"
---

# Vue Router 4: Dynamic Routes, Nested Layouts, Lazy Loading, dan Navigation Guards

**Vue Router 4** adalah router resmi Vue 3 untuk membangun Single Page Application (SPA) multi-halaman lengkap dengan nested layout (seperti sidebar + navbar tetap), code-splitting otomatis per halaman, dan proteksi autentikasi lewat **Navigation Guards**.

## 1. Struktur Konfigurasi `src/router/index.ts`

```ts
import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import AppLayout from '@/layouts/AppLayout.vue'

// Augmentasi TypeScript agar meta route punya autocomplete!
declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    guestOnly?: boolean
    title?: string
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    // Lazy loading: file JS halaman ini baru diunduh saat route dibuka!
    component: () => import('@/views/LoginView.vue'),
    meta: { guestOnly: true, title: 'Masuk' },
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('@/views/RegisterView.vue'),
    meta: { guestOnly: true, title: 'Daftar Akun' },
  },
  {
    // Nested Layout: seluruh child route otomatis memakai AppLayout (navbar + sidebar)
    path: '/',
    component: AppLayout,
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        redirect: { name: 'todos' },
      },
      {
        path: 'todos',
        name: 'todos',
        component: () => import('@/views/TodosView.vue'),
        meta: { title: 'Daftar Tugas' },
      },
      {
        // Dynamic route param + props: true -> id langsung dikirim sebagai prop!
        path: 'todos/:id',
        name: 'todo-detail',
        component: () => import('@/views/TodoDetailView.vue'),
        props: true,
        meta: { title: 'Detail Tugas' },
      },
      {
        path: 'profile',
        name: 'profile',
        component: () => import('@/views/ProfileView.vue'),
        meta: { title: 'Profil Saya' },
      },
    ],
  },
  {
    // Catch-all 404 page
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/views/NotFoundView.vue'),
    meta: { title: 'Halaman Tidak Ditemukan' },
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(_to, _from, savedPosition) {
    return savedPosition ?? { top: 0 }
  },
})

export default router
```

## 2. Menggunakan `<RouterLink>`, `<RouterView>`, `useRoute`, dan `useRouter`

Di `src/layouts/AppLayout.vue`:

```vue
<template>
  <div class="app-shell">
    <nav class="navbar">
      <RouterLink :to="{ name: 'todos' }">Todos</RouterLink>
      <RouterLink :to="{ name: 'profile' }">Profil</RouterLink>
    </nav>
    <main class="content">
      <!-- Child route (TodosView / ProfileView) dirender di sini -->
      <RouterView />
    </main>
  </div>
</template>
```

Di dalam `<script setup>` komponen halaman:

```ts
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()    // membaca params, query, meta secara reaktif
const router = useRouter()  // navigasi programatik (push, replace, back)

function openDetail(todoId: string) {
  router.push({ name: 'todo-detail', params: { id: todoId } })
}

// Contoh membaca query string ?page=2
console.log('Halaman aktif:', route.query.page)
```

> **Perhatian**: Vue Router otomatis menambahkan class `.router-link-active` dan `.router-link-exact-active` pada `<RouterLink>` yang sedang aktif, sehingga styling menu aktif di navbar sangat mudah!

## 3. Navigation Guard Global (`router.beforeEach`) untuk Proteksi Route

Di Vue Router 4 modern, cukup **return** nilai tujuan redirect (atau `true` untuk mengizinkan), tanpa perlu callback `next()` yang rawan dipanggil ganda!

```ts
router.beforeEach(async (to) => {
  // Update judul tab browser otomatis dari route meta
  if (to.meta.title) {
    document.title = `${to.meta.title} | Vue Todo App`
  }

  const isAuthenticated = Boolean(sessionState.user)

  // 1. Jika halaman butuh login tapi user belum login -> arahkan ke /login + simpan redirect
  if (to.meta.requiresAuth && !isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  // 2. Jika user sudah login tapi membuka /login atau /register -> arahkan ke /todos
  if (to.meta.guestOnly && isAuthenticated) {
    return { name: 'todos' }
  }

  return true
})
```

## Referensi Dokumentasi Resmi

- [Vue Router 4 Essentials](https://router.vuejs.org/guide/)
- [Nested Routes & Lazy Loading](https://router.vuejs.org/guide/advanced/lazy-loading.html)
- [Navigation Guards & Route Meta Fields](https://router.vuejs.org/guide/advanced/navigation-guards.html)

## Challenge

### Challenge 1: Redirect Kembali ke Halaman Tujuan Awal Setelah Login Berhasil

Ketika guest membuka `/profile`, guard mengarahkannya ke `/login?redirect=%2Fprofile`. Bagaimana kode di `LoginView.vue` setelah login sukses agar langsung kembali ke `/profile` (atau `/todos` jika tidak ada query `redirect`)?

<details>
<summary>Lihat solusi</summary>

```ts
const route = useRoute()
const router = useRouter()

async function onLoginSuccess() {
  const target = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/')
    ? route.query.redirect
    : '/todos'
  await router.replace(target)
}
```

Validasi `.startsWith('/')` mencegah serangan *Open Redirect* ke domain eksternal berbahaya!

</details>

### Challenge 2: Kenapa Memakai `props: true` pada Dynamic Route `/todos/:id` Lebih Bersih?

Apa keuntungan mengaktifkan `props: true` pada definisi route dibanding selalu membaca `useRoute().params.id` di dalam `TodoDetailView.vue`?

<details>
<summary>Lihat solusi</summary>

Dengan `props: true`, `TodoDetailView.vue` cukup menerima `const { id } = defineProps<{ id: string }>()` sehingga komponen tidak terikat erat (decoupled) ke objek Vue Router dan jauh lebih mudah diuji lewat unit test maupun dipakai ulang di dalam drawer/modal.

</details>

## Ringkasan

- Gunakan **lazy loading** (`() => import(...)`) pada setiap view agar ukuran bundle awal tetap kecil.
- Manfaatkan **Nested Routes** untuk berbagi layout (`AppLayout.vue`) dan **`RouteMeta` typed** untuk proteksi `requiresAuth` / `guestOnly`.
- Gunakan return-based **`router.beforeEach`** untuk autentikasi dan update `document.title` secara terpusat.

Lanjut ke [State Management Modern dengan Pinia (Setup Stores, Getters, Actions, & Persistence)](/blog/vue-dasar-07-state-management-pinia).
