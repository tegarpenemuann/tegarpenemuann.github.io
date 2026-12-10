---
title: "Studi Kasus Fullstack: CRUD Todo Terproteksi, Filter/Pagination, Optimistic Toggle, & Toast UX"
---

# Studi Kasus Fullstack: CRUD Todo Terproteksi, Filter/Pagination, Optimistic Toggle, & Toast UX

Di bagian penutup ini kita menggabungkan seluruh keahlian dari bagian 01 sampai 11 menjadi fitur **CRUD Todo Fullstack** yang cepat, terasa instan di tangan user berkat **Optimistic UI Update dengan Auto-Rollback**, pencarian debounced (`useDebounce`), pagination, serta komponen **Global Toast via `<Teleport to="body">`**!

## 1. Todo API Service (`src/services/todoService.ts`)

```ts
// src/services/todoService.ts
import { api } from './api'

export interface Todo {
  id: string
  title: string
  description: string
  completed: boolean
  created_at: string
}

export interface TodoListResponse {
  data: Todo[]
  meta: {
    page: number
    limit: number
    total: number
    total_pages: number
  }
}

export const todoService = {
  async list(params: { page?: number; limit?: number; search?: string; completed?: string }) {
    const { data } = await api.get<TodoListResponse>('/todos', { params })
    return data
  },
  async create(payload: { title: string; description?: string }): Promise<Todo> {
    const { data } = await api.post<{ data: Todo }>('/todos', payload)
    return data.data
  },
  async update(id: string, payload: Partial<Pick<Todo, 'title' | 'description' | 'completed'>>): Promise<Todo> {
    const { data } = await api.put<{ data: Todo }>(`/todos/${id}`, payload)
    return data.data
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/todos/${id}`)
  },
}
```

## 2. Pinia Todo Store dengan Optimistic Toggle + Rollback (`src/stores/useTodoStore.ts`)

Saat user mengklik checkbox selesai, jangan biarkan mereka menunggu spinner 300ms! Ubah status di UI **seketika (optimistic)**, lalu kirim `PUT /todos/:id` di belakang layar. Jika server gagal, **kembalikan (rollback)** ke status semula dan munculkan Toast error!

```ts
// src/stores/useTodoStore.ts
import { ref } from 'vue'
import { defineStore } from 'pinia'
import { todoService, type Todo } from '@/services/todoService'
import { useNotificationStore } from './useNotificationStore'
import { getApiErrorMessage } from '@/services/errorHelper'

export const useTodoStore = defineStore('todo', () => {
  const toast = useNotificationStore()

  const items = ref<Todo[]>([])
  const page = ref(1)
  const totalPages = ref(1)
  const isLoading = ref(false)

  async function fetchTodos(filters: { page?: number; search?: string; status?: 'all' | 'active' | 'done' }) {
    isLoading.value = true
    try {
      const completedParam =
        filters.status === 'done' ? 'true' : filters.status === 'active' ? 'false' : undefined
      const res = await todoService.list({
        page: filters.page ?? page.value,
        limit: 10,
        search: filters.search || undefined,
        completed: completedParam,
      })
      items.value = res.data
      page.value = res.meta.page
      totalPages.value = Math.max(1, res.meta.total_pages)
    } catch (err) {
      toast.push(getApiErrorMessage(err, 'Gagal memuat daftar tugas'), 'error')
    } finally {
      isLoading.value = false
    }
  }

  async function addTodo(title: string, description = '') {
    const created = await todoService.create({ title, description })
    items.value.unshift(created)
    toast.push('Tugas baru ditambahkan!', 'success')
  }

  async function toggleTodo(id: string) {
    const target = items.value.find((t) => t.id === id)
    if (!target) return

    const previousState = target.completed
    // 1. Optimistic UI update: langsung berubah 0ms!
    target.completed = !previousState

    try {
      await todoService.update(id, { completed: target.completed })
    } catch (err) {
      // 2. Rollback otomatis bila server menolak / jaringan putus!
      target.completed = previousState
      toast.push(getApiErrorMessage(err, 'Gagal memperbarui status tugas'), 'error')
    }
  }

  async function removeTodo(id: string) {
    const snapshot = [...items.value]
    items.value = items.value.filter((t) => t.id !== id)
    try {
      await todoService.remove(id)
      toast.push('Tugas dihapus.', 'info')
    } catch (err) {
      items.value = snapshot
      toast.push(getApiErrorMessage(err, 'Gagal menghapus tugas'), 'error')
    }
  }

  return { items, page, totalPages, isLoading, fetchTodos, addTodo, toggleTodo, removeTodo }
})
```

## 3. Halaman Utama Todo Fullstack (`src/views/TodosView.vue`)

```vue
<script setup lang="ts">
import { ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useTodoStore } from '@/stores/useTodoStore'
import { useDebounce } from '@/composables/useDebounce'
import TodoItemCard from '@/components/TodoItemCard.vue'

const todoStore = useTodoStore()
const { items, page, totalPages, isLoading } = storeToRefs(todoStore)

const newTitle = ref('')
const searchInput = ref('')
const statusFilter = ref<'all' | 'active' | 'done'>('all')
const isCreating = ref(false)

const debouncedSearch = useDebounce(searchInput, 350)

// Reset ke halaman 1 setiap kali keyword atau filter berubah
watch([debouncedSearch, statusFilter], () => {
  page.value = 1
  todoStore.fetchTodos({ page: 1, search: debouncedSearch.value, status: statusFilter.value })
}, { immediate: true })

function goToPage(nextPage: number) {
  if (nextPage < 1 || nextPage > totalPages.value) return
  page.value = nextPage
  todoStore.fetchTodos({ page: nextPage, search: debouncedSearch.value, status: statusFilter.value })
}

async function handleCreate() {
  if (!newTitle.value.trim()) return
  isCreating.value = true
  try {
    await todoStore.addTodo(newTitle.value.trim())
    newTitle.value = ''
  } finally {
    isCreating.value = false
  }
}
</script>

<template>
  <section class="todos-page">
    <header class="todos-header">
      <h1>Daftar Tugas Saya</h1>
      <div class="filters">
        <input v-model="searchInput" type="search" placeholder="Cari tugas..." />
        <select v-model="statusFilter">
          <option value="all">Semua</option>
          <option value="active">Aktif</option>
          <option value="done">Selesai</option>
        </select>
      </div>
    </header>

    <form class="create-form" @submit.prevent="handleCreate">
      <input
        v-model.trim="newTitle"
        type="text"
        placeholder="Tulis tugas baru lalu tekan Enter..."
        required
      />
      <button type="submit" :disabled="isCreating">
        {{ isCreating ? 'Menambah...' : 'Tambah' }}
      </button>
    </form>

    <p v-if="isLoading">Memuat daftar tugas...</p>
    <p v-else-if="items.length === 0">Belum ada tugas yang cocok dengan filter ini.</p>

    <div v-else class="todo-list">
      <TodoItemCard
        v-for="todo in items"
        :key="todo.id"
        :todo="todo"
        @toggle="todoStore.toggleTodo"
        @remove="todoStore.removeTodo"
      />
    </div>

    <nav class="pagination" aria-label="Navigasi halaman">
      <button type="button" :disabled="page <= 1" @click="goToPage(page - 1)">Sebelumnya</button>
      <span>Halaman {{ page }} dari {{ totalPages }}</span>
      <button type="button" :disabled="page >= totalPages" @click="goToPage(page + 1)">Berikutnya</button>
    </nav>
  </section>
</template>
```

## 4. Global Toast Container via `<Teleport to="body">` (`src/components/ToastContainer.vue`)

Pasang `<ToastContainer />` sekali di `App.vue` sehingga seluruh halaman dan store dapat memunculkan notifikasi tanpa duplikasi markup:

```vue
<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useNotificationStore } from '@/stores/useNotificationStore'

const notificationStore = useNotificationStore()
const { toasts } = storeToRefs(notificationStore)
</script>

<template>
  <Teleport to="body">
    <div class="toast-stack" aria-live="polite">
      <div
        v-for="toast in toasts"
        :key="toast.id"
        :class="['toast', `toast-${toast.type}`]"
        @click="notificationStore.dismiss(toast.id)"
      >
        {{ toast.text }}
      </div>
    </div>
  </Teleport>
</template>
```

## Referensi Dokumentasi Resmi

- [Vue 3 Production Deployment & Checklist](https://vuejs.org/guide/best-practices/production-deployment.html)
- [Vue 3 Accessibility & ARIA Live Regions](https://vuejs.org/guide/best-practices/accessibility.html)

## Challenge

### Challenge 1: Kenapa Kita Mereset `page.value = 1` Saat User Mengubah `debouncedSearch`?

Apa bug yang terjadi jika user sedang berada di halaman `5`, lalu mengetik kata kunci baru yang hanya memiliki `3` hasil di halaman `1`, tanpa mereset `page.value = 1`?

<details>
<summary>Lihat solusi</summary>

Aplikasi akan meminta `GET /todos?page=5&search=kata` ke server dan mendapatkan **array kosong `[]`**, sehingga user mengira data tidak ditemukan padahal hasilnya ada di halaman 1! Mereset `page.value = 1` setiap kali pencarian atau filter status berubah menjamin user selalu melihat hasil dari halaman pertama.

</details>

### Challenge 2: Tambahkan Konfirmasi Sebelum Menghapus Todo

Bagaimana menambahkan konfirmasi ringan sebelum memanggil `todoStore.removeTodo(id)` agar user tidak tidak sengaja menghapus tugas penting?

<details>
<summary>Lihat solusi</summary>

Buat handler perantara di `TodosView.vue` (atau hubungkan dengan `BaseModal` dari bagian 08):

```ts
async function confirmRemove(id: string) {
  if (!window.confirm('Yakin ingin menghapus tugas ini?')) return
  await todoStore.removeTodo(id)
}
```

Lalu ganti `@remove="todoStore.removeTodo"` menjadi `@remove="confirmRemove"`.

</details>

## Ringkasan Seri Belajar Vue 3

Selamat! Kamu telah menuntaskan seluruh 12 bagian **Belajar Vue 3 + TypeScript Zero to Hero hingga Integrasi Fullstack Go API**:
- **Fondasi Modern Vue 3**: `<script setup lang="ts">`, `ref`/`computed`/`watch`, Directives & `v-model`, Typed `defineProps`/`defineEmits`/`defineModel`/Slots, Lifecycle + `useTemplateRef` + Composables (`use*`).
- **Skala Aplikasi & Kualitas**: Vue Router 4 + Navigation Guards, Pinia Setup Stores + `storeToRefs`, Vitest + Vue Test Utils, `<Teleport>`/`<Transition>`, dan optimasi Vite.
- **Fullstack Nyata & Aman**: Axios `withCredentials` **`HttpOnly` Cookie** + Refresh Queue, Session Hydration, Upload Multipart Avatar + Live Preview, dan CRUD Todo dengan Optimistic Update + Debounced Search.

Kembali ke [Daftar Artikel Blog](/blog/).
