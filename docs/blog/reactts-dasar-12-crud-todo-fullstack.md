---
title: "Integrasi CRUD Todo Fullstack: Search, Filter, Pagination, dan Error Handling"
---

# Integrasi CRUD Todo Fullstack: Search, Filter, Pagination, dan Error Handling

Di bagian penutup seri ReactTS ini, kita melengkapi integrasi penuh dengan backend Go melalui **CRUD Todo**: menampilkan daftar dengan pagination, filter status (`all`/`active`/`completed`), pencarian debounced (`useDebounce`), tambah todo, toggle selesai, edit, dan hapus, lalu merangkai seluruh rute di `App.tsx`.

## Todo Service (`src/services/todoService.ts`)

```ts
import { apiClient } from '../lib/apiClient'
import type { ApiEnvelope, Todo, TodoListData } from '../types/api'

export type ListTodosParams = {
  page?: number
  limit?: number
  completed?: boolean
  q?: string
}

export const todoService = {
  async list(params: ListTodosParams): Promise<TodoListData> {
    const res = await apiClient.get<ApiEnvelope<TodoListData>>('/api/v1/todos', {
      params
    })
    return res.data.data!
  },

  async create(title: string, description: string): Promise<Todo> {
    const res = await apiClient.post<ApiEnvelope<Todo>>('/api/v1/todos', {
      title,
      description
    })
    return res.data.data!
  },

  async update(
    id: number,
    payload: { title: string; description: string; completed: boolean }
  ): Promise<Todo> {
    const res = await apiClient.put<ApiEnvelope<Todo>>(`/api/v1/todos/${id}`, payload)
    return res.data.data!
  },

  async remove(id: number): Promise<void> {
    await apiClient.delete(`/api/v1/todos/${id}`)
  }
}
```

## Halaman Todos Lengkap (`src/pages/TodosPage.tsx`)

Kita memanfaatkan custom hook `useDebounce` (dari bagian 07) agar pencarian tidak menembak API Go di setiap ketikan huruf:

```tsx
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useDebounce } from '../hooks/useDebounce'
import { getApiErrorMessage } from '../lib/apiClient'
import { todoService } from '../services/todoService'
import type { Todo } from '../types/api'

type FilterStatus = 'all' | 'active' | 'completed'

export function TodosPage() {
  const { user } = useAuth()

  const [todos, setTodos] = useState<Todo[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const limit = 10

  const [filter, setFilter] = useState<FilterStatus>('all')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 350)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchTodos = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const completed =
        filter === 'all' ? undefined : filter === 'completed'
      const data = await todoService.list({
        page,
        limit,
        completed,
        q: debouncedSearch || undefined
      })
      setTodos(data.items)
      setTotal(data.total)
    } catch (err) {
      setError(getApiErrorMessage(err, 'Gagal memuat todo'))
    } finally {
      setLoading(false)
    }
  }, [page, filter, debouncedSearch])

  useEffect(() => {
    fetchTodos()
  }, [fetchTodos])

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!title.trim()) return

    try {
      await todoService.create(title.trim(), description.trim())
      setTitle('')
      setDescription('')
      setPage(1)
      await fetchTodos()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Gagal menambah todo'))
    }
  }

  async function handleToggle(todo: Todo) {
    try {
      const updated = await todoService.update(todo.id, {
        title: todo.title,
        description: todo.description,
        completed: !todo.completed
      })
      setTodos((prev) => prev.map((t) => (t.id === todo.id ? updated : t)))
    } catch (err) {
      setError(getApiErrorMessage(err, 'Gagal memperbarui todo'))
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm('Hapus todo ini?')) return
    try {
      await todoService.remove(id)
      await fetchTodos()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Gagal menghapus todo'))
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <main>
      <header>
        <h1>Todo Saya ({total})</h1>
        <p>
          Masuk sebagai <strong>{user?.name}</strong> |{' '}
          <Link to="/profile">Edit Profil & Avatar</Link>
        </p>
      </header>

      <form onSubmit={handleCreate}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Judul todo baru..."
          required
        />
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Deskripsi singkat (opsional)"
        />
        <button type="submit">Tambah</button>
      </form>

      <div>
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
          placeholder="Cari todo..."
        />
        {(['all', 'active', 'completed'] as const).map((status) => (
          <button
            key={status}
            type="button"
            disabled={filter === status}
            onClick={() => {
              setFilter(status)
              setPage(1)
            }}
          >
            {status}
          </button>
        ))}
      </div>

      {error && <p role="alert">{error}</p>}

      {loading ? (
        <p>Memuat daftar todo...</p>
      ) : todos.length === 0 ? (
        <p>Belum ada todo yang sesuai.</p>
      ) : (
        <ul>
          {todos.map((todo) => (
            <li key={todo.id}>
              <label>
                <input
                  type="checkbox"
                  checked={todo.completed}
                  onChange={() => handleToggle(todo)}
                />
                <span>{todo.title}</span>
              </label>
              {todo.description && <p>{todo.description}</p>}
              <button type="button" onClick={() => handleDelete(todo.id)}>
                Hapus
              </button>
            </li>
          ))}
        </ul>
      )}

      <div>
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => setPage((p) => p - 1)}
        >
          Sebelumnya
        </button>
        <span>
          Halaman {page} dari {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => setPage((p) => p + 1)}
        >
          Berikutnya
        </button>
      </div>
    </main>
  )
}
```

## Merangkai Semua Route di `src/App.tsx`

```tsx
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './components/ProtectedRoute'
import { AuthProvider } from './context/AuthContext'
import { LoginPage } from './pages/LoginPage'
import { ProfilePage } from './pages/ProfilePage'
import { RegisterPage } from './pages/RegisterPage'
import { TodosPage } from './pages/TodosPage'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/todos" element={<TodosPage />} />
            <Route path="/profile" element={<ProfilePage />} />
          </Route>

          <Route path="*" element={<Navigate to="/todos" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
```

## Referensi Dokumentasi Resmi

- [TanStack Query (langkah lanjut untuk caching & optimistik)](https://tanstack.com/query/latest)
- [React Router Routes & Outlets](https://reactrouter.com/start/declarative/routing)

## Challenge

### Challenge 1: Tambah Fitur Edit Judul Todo Inline

Tambahkan state `editingId: number | null` dan `editTitle: string` di `TodosPage` agar pengguna bisa mengedit judul todo langsung lalu menyimpannya lewat `todoService.update`.

<details>
<summary>Lihat solusi</summary>

```tsx
const [editingId, setEditingId] = useState<number | null>(null)
const [editTitle, setEditTitle] = useState('')

async function handleSaveEdit(todo: Todo) {
  const trimmed = editTitle.trim()
  if (!trimmed) return
  const updated = await todoService.update(todo.id, {
    title: trimmed,
    description: todo.description,
    completed: todo.completed
  })
  setTodos((prev) => prev.map((t) => (t.id === todo.id ? updated : t)))
  setEditingId(null)
}
```

</details>

### Challenge 2: Uji Fullstack End-to-End Bersama Backend Go

Jalankan backend Go via `docker compose up -d --build` (dari seri Go bagian 16) dan frontend ReactTS via `npm run dev`, lalu verifikasi seluruh skenario: register, upload avatar, buat & filter todo, tunggu atau paksa expired access token untuk memastikan auto-refresh bekerja, dan logout.

<details>
<summary>Lihat solusi</summary>

```bash
# Terminal 1 (folder backend Go)
docker compose up -d --build

# Terminal 2 (folder frontend ReactTS)
npm run dev
```

Untuk menguji auto-refresh cepat, ubah sementara `JWT_ACCESS_TTL_MINUTES=1` di backend Go, login di ReactTS, tunggu 1 menit, lalu klik filter todo dan cek tab Network browser bahwa `/api/v1/auth/refresh` otomatis dipanggil sebelum request `/api/v1/todos` diulang dan sukses `200 OK`.

</details>

## Ringkasan

- Frontend ReactTS kini terhubung penuh ke REST API Go Clean Architecture: Auth JWT + Auto Refresh Rotation, Profile Avatar Upload/Delete, dan Todo CRUD dengan search/filter/pagination.
- Memisahkan `lib/apiClient.ts`, `services/`, `context/`, `hooks/`, dan `pages/` menjaga kode frontend bersih dan mudah dikembangkan.
- Langkah lanjut: migrasi server state ke TanStack Query, validasi form dengan React Hook Form + Zod, dan tambahkan E2E test memakai Playwright.
