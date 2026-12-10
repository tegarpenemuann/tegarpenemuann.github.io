---
title: "Vue Router 4: Dynamic Routes, Nested Layouts, Lazy Loading, and Navigation Guards"
---

# Vue Router 4: Dynamic Routes, Nested Layouts, Lazy Loading, and Navigation Guards

**Vue Router 4** is Vue 3's official router for building multi-page Single Page Applications (SPAs) with persistent nested layouts (navbar + sidebar), automatic per-route code splitting, and centralized authentication protection via **Navigation Guards**.

## 1. Configuring `src/router/index.ts`

```ts
import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import AppLayout from '@/layouts/AppLayout.vue'

// TypeScript module augmentation for typed route meta!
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
    // Lazy loading: page chunk is downloaded only when visited!
    component: () => import('@/views/LoginView.vue'),
    meta: { guestOnly: true, title: 'Sign In' },
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('@/views/RegisterView.vue'),
    meta: { guestOnly: true, title: 'Create Account' },
  },
  {
    // Nested Layout: all child routes share AppLayout (navbar + sidebar)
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
        meta: { title: 'My Tasks' },
      },
      {
        // Dynamic route param + props: true passes id straight as a prop!
        path: 'todos/:id',
        name: 'todo-detail',
        component: () => import('@/views/TodoDetailView.vue'),
        props: true,
        meta: { title: 'Task Detail' },
      },
      {
        path: 'profile',
        name: 'profile',
        component: () => import('@/views/ProfileView.vue'),
        meta: { title: 'My Profile' },
      },
    ],
  },
  {
    // Catch-all 404 route
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/views/NotFoundView.vue'),
    meta: { title: 'Page Not Found' },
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

## 2. Using `<RouterLink>`, `<RouterView>`, `useRoute`, and `useRouter`

In `src/layouts/AppLayout.vue`:

```vue
<template>
  <div class="app-shell">
    <nav class="navbar">
      <RouterLink :to="{ name: 'todos' }">Todos</RouterLink>
      <RouterLink :to="{ name: 'profile' }">Profile</RouterLink>
    </nav>
    <main class="content">
      <!-- Child route (TodosView / ProfileView) mounts here -->
      <RouterView />
    </main>
  </div>
</template>
```

Inside any page `<script setup>`:

```ts
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()    // reactive access to params, query, and meta
const router = useRouter()  // programmatic navigation (push, replace, back)

function openDetail(todoId: string) {
  router.push({ name: 'todo-detail', params: { id: todoId } })
}

// Read query parameter ?page=2
console.log('Active page:', route.query.page)
```

> **Styling tip**: Vue Router automatically applies `.router-link-active` and `.router-link-exact-active` classes to active `<RouterLink>` items!

## 3. Global Navigation Guard (`router.beforeEach`)

In modern Vue Router 4, simply **return** a redirect target (or `true` to proceed) instead of using error-prone `next()` callbacks!

```ts
router.beforeEach(async (to) => {
  // Automatically update browser tab title from route meta
  if (to.meta.title) {
    document.title = `${to.meta.title} | Vue Todo App`
  }

  const isAuthenticated = Boolean(sessionState.user)

  // 1. Protected route visited by guest -> redirect to /login with return path
  if (to.meta.requiresAuth && !isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  // 2. Guest-only route visited by logged-in user -> redirect to /todos
  if (to.meta.guestOnly && isAuthenticated) {
    return { name: 'todos' }
  }

  return true
})
```

## Official Documentation References

- [Vue Router 4 Essentials](https://router.vuejs.org/guide/)
- [Nested Routes & Lazy Loading](https://router.vuejs.org/guide/advanced/lazy-loading.html)
- [Navigation Guards & Route Meta Fields](https://router.vuejs.org/guide/advanced/navigation-guards.html)

## Challenges

### Challenge 1: Safely Redirect Back to the Intended Route After Login

When a guest opens `/profile`, the guard redirects them to `/login?redirect=%2Fprofile`. Write the post-login navigation code in `LoginView.vue` that returns them safely to `/profile` (or `/todos` by default).

<details>
<summary>Show solution</summary>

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

Checking `.startsWith('/')` prevents *Open Redirect* attacks to malicious external URLs!

</details>

### Challenge 2: Why Is `props: true` Cleaner on Dynamic Routes Like `/todos/:id`?

What is the benefit of `props: true` over reading `useRoute().params.id` directly inside `TodoDetailView.vue`?

<details>
<summary>Show solution</summary>

With `props: true`, `TodoDetailView.vue` simply declares `const { id } = defineProps<{ id: string }>()`, decoupling the component from Vue Router so it is far easier to unit test or reuse inside a drawer/modal.

</details>

## Summary

- Lazy-load every route view (`() => import(...)`) to keep initial bundle size small.
- Share persistent shells with **Nested Routes** (`AppLayout.vue`) and protect pages via typed **`RouteMeta`**.
- Use return-based **`router.beforeEach`** guards for auth checks and dynamic `document.title` updates.

Next: [Modern State Management with Pinia (Setup Stores, Getters, Actions, & Persistence)](/en/blog/vue-dasar-07-state-management-pinia).
