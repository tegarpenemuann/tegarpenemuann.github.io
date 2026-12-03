---
title: "useRef, useReducer, and Context API with TypeScript"
---

# useRef, useReducer, and Context API with TypeScript

As an application grows, `useState` alone isn't always the cleanest fit: sometimes you need direct DOM access, structured multi-action state transitions, or shared app-wide state like theme and authentication without prop drilling. In this part we cover `useRef`, `useReducer`, and `Context API` with TypeScript.

## `useRef`: DOM Access and Mutable Values Without Re-renders

`useRef` serves two primary purposes:

1. **DOM element references** (pass the specific HTML element type with an initial value of `null`):

```tsx
import { useRef } from 'react'

export function FocusInput() {
  const inputRef = useRef<HTMLInputElement>(null)

  function handleFocus() {
    inputRef.current?.focus()
  }

  return (
    <div>
      <input ref={inputRef} placeholder="Type something..." />
      <button type="button" onClick={handleFocus}>
        Focus Input
      </button>
    </div>
  )
}
```

2. **Storing mutable values across renders** (such as timer IDs or previous values) without triggering a re-render:

```tsx
const timerIdRef = useRef<number | null>(null)
```

Unlike `useState`, mutating `ref.current` does **not** cause the component to re-render.


## `useReducer` with Discriminated Union Actions

When one state object supports multiple related actions, `useReducer` keeps transitions organized in a single pure function. Pair it with a **discriminated union** so TypeScript checks every `action.type` and payload:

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
        onClick={() => dispatch({ type: 'add', payload: { id: 'book-1', name: 'ReactTS Book' } })}
      >
        Add Book
      </button>
      <button type="button" onClick={() => dispatch({ type: 'clear' })}>
        Clear Cart
      </button>
      <p>Distinct items: {state.items.length}</p>
    </div>
  )
}
```


## Type-Safe Context API with a Custom Hook

The cleanest pattern for `createContext` in TypeScript is initializing it with `undefined` and wrapping `useContext` inside a custom hook that guards against missing providers. Consumers then always receive a guaranteed non-undefined value:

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
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return ctx
}
```

Any component inside `<ThemeProvider>` can simply call `const { theme, toggleTheme } = useTheme()`.


## Challenges

### Challenge 1: Counter Reducer with Optional Step

Implement a `useReducer` supporting three actions: `increment` (with optional `step?: number`), `decrement`, and `reset`.

<details>
<summary>Show solution</summary>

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

### Challenge 2: Simple `AuthContext`

Create an `AuthContext` holding `user: { name: string } | null`, `login(name: string)`, and `logout()`, along with a `useAuth()` hook that throws if called outside `AuthProvider`.

<details>
<summary>Show solution</summary>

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
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
```

</details>


## Summary

- Use `useRef<HTMLInputElement>(null)` for DOM nodes; updating `ref.current` does not trigger re-renders.
- `useReducer` paired with discriminated union actions keeps complex state logic centralized and type-safe.
- Wrap `useContext` in a guarded custom hook so consumers always get a non-undefined context type.

Next: [Custom Hooks, Generic Components, and Utility Types](/en/blog/reactts-dasar-07-custom-hooks-generics).
