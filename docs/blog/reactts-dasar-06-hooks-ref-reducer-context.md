---
title: "useRef, useReducer, dan Context API dengan TypeScript"
---

# useRef, useReducer, dan Context API dengan TypeScript

Saat aplikasi mulai berkembang, `useState` saja kadang terasa kurang rapi: kamu perlu mengakses elemen DOM langsung, mengelola transisi state yang kompleks, atau membagikan state global seperti tema dan autentikasi tanpa prop drilling. Di part ini kita pelajari `useRef`, `useReducer`, dan `Context API` dengan TypeScript.

## `useRef`: Akses DOM dan Nilai Mutable tanpa Re-render

`useRef` punya dua kegunaan utama:

1. **Referensi elemen DOM** (berikan tipe elemen HTML spesifik dan nilai awal `null`):

```tsx
import { useRef } from 'react'

export function FocusInput() {
  const inputRef = useRef<HTMLInputElement>(null)

  function handleFocus() {
    inputRef.current?.focus()
  }

  return (
    <div>
      <input ref={inputRef} placeholder="Ketik sesuatu..." />
      <button type="button" onClick={handleFocus}>
        Fokus ke Input
      </button>
    </div>
  )
}
```

2. **Menyimpan nilai mutable lintas render** (seperti ID timer atau nilai sebelumnya) tanpa memicu re-render:

```tsx
const timerIdRef = useRef<number | null>(null)
```

Berbeda dengan `useState`, mengubah `ref.current` **tidak** membuat komponen di-render ulang.


## `useReducer` dengan Discriminated Union Action

Jika satu state memiliki banyak jenis aksi dan aturan transisi yang saling terkait, `useReducer` lebih terstruktur dibanding beberapa `useState`. Gabungkan dengan **discriminated union** agar TypeScript memvalidasi setiap `action.type` beserta payload-nya:

```tsx
import { useReducer } from 'react'

type CartItem = {
  id: string
  name: string
  qty: number
}

type CartState = {
  items: CartItem[]
}

type CartAction =
  | { type: 'add'; payload: { id: string; name: string } }
  | { type: 'remove'; payload: { id: string } }
  | { type: 'clear' }

function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'add': {
      const exists = state.items.find((i) => i.id === action.payload.id)
      if (exists) {
        return {
          items: state.items.map((i) =>
            i.id === action.payload.id ? { ...i, qty: i.qty + 1 } : i
          )
        }
      }
      return {
        items: [...state.items, { ...action.payload, qty: 1 }]
      }
    }
    case 'remove':
      return {
        items: state.items.filter((i) => i.id !== action.payload.id)
      }
    case 'clear':
      return { items: [] }
  }
}

export function MiniCart() {
  const [state, dispatch] = useReducer(cartReducer, { items: [] })

  return (
    <div>
      <button
        type="button"
        onClick={() => dispatch({ type: 'add', payload: { id: 'book-1', name: 'Buku ReactTS' } })}
      >
        Tambah Buku
      </button>
      <button type="button" onClick={() => dispatch({ type: 'clear' })}>
        Kosongkan
      </button>
      <p>Total item jenis: {state.items.length}</p>
    </div>
  )
}
```


## Context API Bertipe Aman dengan Custom Hook

Pola terbaik untuk `createContext` di TypeScript adalah menginisialisasinya dengan `undefined`, lalu membungkus aksesnya ke dalam custom hook yang melakukan pengecekan. Dengan begitu komponen pemakai tidak perlu terus-terusan mengecek `null`/`undefined`:

```tsx
import { createContext, useContext, useState, type ReactNode } from 'react'

type Theme = 'light' | 'dark'

type ThemeContextValue = {
  theme: Theme
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>('light')

  function toggleTheme() {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) {
    throw new Error('useTheme harus digunakan di dalam ThemeProvider')
  }
  return ctx
}
```

Di komponen mana pun di dalam `<ThemeProvider>`, cukup panggil `const { theme, toggleTheme } = useTheme()`.


## Challenge

### Challenge 1: Reducer untuk Counter dengan Step

Buat `useReducer` yang mendukung 3 action: `increment` (opsional `step?: number`), `decrement`, dan `reset`.

<details>
<summary>Lihat solusi</summary>

```tsx
import { useReducer } from 'react'

type State = { count: number }

type Action =
  | { type: 'increment'; step?: number }
  | { type: 'decrement'; step?: number }
  | { type: 'reset' }

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'increment':
      return { count: state.count + (action.step ?? 1) }
    case 'decrement':
      return { count: state.count - (action.step ?? 1) }
    case 'reset':
      return { count: 0 }
  }
}

export function ReducerCounter() {
  const [state, dispatch] = useReducer(reducer, { count: 0 })

  return (
    <div>
      <p>Count: {state.count}</p>
      <button type="button" onClick={() => dispatch({ type: 'increment', step: 5 })}>
        +5
      </button>
      <button type="button" onClick={() => dispatch({ type: 'decrement' })}>
        -1
      </button>
      <button type="button" onClick={() => dispatch({ type: 'reset' })}>
        Reset
      </button>
    </div>
  )
}
```

</details>

### Challenge 2: `AuthContext` Sederhana

Buat `AuthContext` dengan `user: { name: string } | null`, fungsi `login(name: string)`, dan `logout()`, lalu buat hook `useAuth()` yang melempar error jika dipakai di luar `AuthProvider`.

<details>
<summary>Lihat solusi</summary>

```tsx
import { createContext, useContext, useState, type ReactNode } from 'react'

type AuthUser = { name: string }

type AuthContextValue = {
  user: AuthUser | null
  login: (name: string) => void
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)

  const login = (name: string) => setUser({ name })
  const logout = () => setUser(null)

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider')
  return ctx
}
```

</details>


## Ringkasan

- `useRef<HTMLInputElement>(null)` untuk referensi DOM; perubahan `ref.current` tidak memicu re-render.
- `useReducer` + discriminated union action menjaga logika state kompleks tetap terpusat dan type-safe.
- Bungkus `useContext` dalam custom hook dengan guard error agar pemanggil selalu mendapat tipe non-undefined.

Lanjut ke [Custom Hooks, Generic Component, dan Utility Types](/blog/reactts-dasar-07-custom-hooks-generics).
