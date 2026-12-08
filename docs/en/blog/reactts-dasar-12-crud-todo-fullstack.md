---
title: "Fullstack Todo CRUD Integration: Search, Filter, Pagination, and Error Handling"
---

# Fullstack Todo CRUD Integration: Search, Filter, Pagination, and Error Handling

In the final part of the ReactTS series, we complete the fullstack integration with our Go backend by building **Todo CRUD**: paginated list, status filters (`all`/`active`/`completed`), debounced search (`useDebounce`), create, completion toggle, delete, and full routing in `App.tsx`.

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

## Complete Todos Page (`src/pages/TodosPage.tsx`)

We reuse our `useDebounce` custom hook (from part 07) so typing in the search bar does not fire an API request on every keystroke:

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
      setError(getApiErrorMessage(err, 'Failed to load todos'))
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
      setError(getApiErrorMessage(err, 'Failed to add todo'))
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
      setError(getApiErrorMessage(err, 'Failed to update todo'))
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm('Delete this todo?')) return
    try {
      await todoService.remove(id)
      await fetchTodos()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to delete todo'))
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <main>
      <header>
        <h1>My Todos ({total})</h1>
        <p>
          Signed in as <strong>{user?.name}</strong> |{' '}
          <Link to="/profile">Edit Profile & Avatar</Link>
        </p>
      </header>

      <form onSubmit={handleCreate}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="New todo title..."
          required
        />
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short description (optional)"
        />
        <button type="submit">Add</button>
      </form>

      <div>
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
          placeholder="Search todos..."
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
        <p>Loading todos...</p>
      ) : todos.length === 0 ? (
        <p>No matching todos found.</p>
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
                Delete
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
          Previous
        </button>
        <span>
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </button>
      </div>
    </main>
  )
}
```

## Wiring All Routes in `src/App.tsx`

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

## Official Documentation

- [TanStack Query (next step for caching & optimistic updates)](https://tanstack.com/query/latest)
- [React Router Routes & Outlets](https://reactrouter.com/start/declarative/routing)

## Challenges

### Challenge 1: Add Inline Todo Title Editing

Add `editingId: number | null` and `editTitle: string` state in `TodosPage` so users can edit a todo title inline and persist it through `todoService.update`.

<details>
<summary>Show solution</summary>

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

### Challenge 2: Run Fullstack End-to-End Against the Go Backend

Boot the Go backend with `docker compose up -d --build` (from Go series part 16) and start ReactTS with `npm run dev`, then verify the full journey: register, upload an avatar, create & filter todos, test auto-refresh after access token expiry, and log out.

<details>
<summary>Show solution</summary>

```bash
# Terminal 1 (Go backend folder)
docker compose up -d --build

# Terminal 2 (ReactTS frontend folder)
npm run dev
```

To test auto-refresh quickly, temporarily set `JWT_ACCESS_TTL_MINUTES=1` on the Go backend, sign in on ReactTS, wait 1 minute, click a todo filter, and watch the Network tab confirm `/api/v1/auth/refresh` runs automatically before `/api/v1/todos` retries and returns `200 OK`.

</details>

## Summary

- Your ReactTS frontend is now fully integrated with the Go Clean Architecture REST API: JWT Auth + Auto Refresh Rotation, Profile Avatar Upload/Delete, and Todo CRUD with search, filtering, and pagination.
- Separating `lib/apiClient.ts`, `services/`, `context/`, `hooks/`, and `pages/` keeps the codebase modular.
- Next steps: adopt TanStack Query for server caching, React Hook Form + Zod for complex form schemas, and Playwright for E2E tests.
