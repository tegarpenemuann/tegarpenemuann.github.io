---
title: "Custom Hooks, Generic Components, and Utility Types"
---

# Custom Hooks, Generic Components, and Utility Types

One of the biggest payoffs of ReactTS appears when you start building **reusable abstractions**: custom hooks for sharing stateful logic, generic components for flexible yet type-safe UI, and React/TypeScript utility types so you never rewrite standard HTML prop lists by hand.

## Building a Generic Custom Hook (`useLocalStorage`)

A custom hook is a function whose name starts with `use` and calls other React hooks inside. Adding a generic parameter `<T>` lets the hook work with any data type:

```tsx
import { useEffect, useState } from 'react'

export function useLocalStorage<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = window.localStorage.getItem(key)
      return saved ? (JSON.parse(saved) as T) : initialValue
    } catch {
      return initialValue
    }
  })

  useEffect(() => {
    window.localStorage.setItem(key, JSON.stringify(value))
  }, [key, value])

  return [value, setValue] as const
}
```

Notice **`as const`** on the `return` line: without it, TypeScript widens the return type to an array `(T | Dispatch<...>)[]` instead of the exact tuple `[T, Dispatch<SetStateAction<T>>]`.

Usage:

```tsx
const [name, setName] = useLocalStorage('username', 'Tegar')
```


## Generic Components for Reusable UI

Suppose you want a `List` component capable of rendering `User`, `Product`, or `Post` arrays while preserving full autocomplete for every item:

```tsx
import type { ReactNode } from 'react'

type ListProps<T> = {
  items: T[]
  getKey: (item: T) => string | number
  renderItem: (item: T) => ReactNode
  emptyText?: string
}

export function List<T>({
  items,
  getKey,
  renderItem,
  emptyText = 'No items found.'
}: ListProps<T>) {
  if (items.length === 0) return <p>{emptyText}</p>

  return (
    <ul>
      {items.map((item) => (
        <li key={getKey(item)}>{renderItem(item)}</li>
      ))}
    </ul>
  )
}
```

When rendered:

```tsx
type Member = { id: number; name: string }

const members: Member[] = [
  { id: 1, name: 'Tegar' },
  { id: 2, name: 'Dina' }
]

<List
  items={members}
  getKey={(m) => m.id}
  renderItem={(m) => <span>{m.name}</span>}
/>
```

TypeScript automatically infers `m` as `Member` without any manual annotation.


## React and TypeScript Utility Types

When wrapping native HTML elements (such as `<button>` or `<input>`), don't manually redeclare `disabled`, `onClick`, `aria-*`, and other attributes. Use `ComponentPropsWithoutRef`:

```tsx
import type { ComponentPropsWithoutRef } from 'react'

type ButtonProps = ComponentPropsWithoutRef<'button'> & {
  variant?: 'primary' | 'ghost'
}

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`btn btn-${variant} ${className}`.trim()}
      {...rest}
    />
  )
}
```

Built-in TypeScript utility types commonly used in React apps:

| Utility Type | Purpose |
|---|---|
| `Partial<T>` | Makes all properties optional (great for form update payloads) |
| `Pick<T, K>` | Selects only specific properties from `T` |
| `Omit<T, K>` | Removes specific properties (e.g. `Omit<User, 'password'>`) |
| `Record<K, V>` | Builds a strictly typed key-value map (e.g. labels per status) |


## Challenges

### Challenge 1: `useDebounce<T>` Custom Hook

Write a custom hook `useDebounce<T>(value: T, delayMs: number): T` that delays updating the returned value until `delayMs` milliseconds have passed without changes.

<details>
<summary>Show solution</summary>

```tsx
import { useEffect, useState } from 'react'

export function useDebounce<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState<T>(value)

  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebounced(value)
    }, delayMs)

    return () => window.clearTimeout(id)
  }, [value, delayMs])

  return debounced
}
```

</details>

### Challenge 2: `TextInput` Wrapping Native `<input>`

Create a `TextInput` component using `ComponentPropsWithoutRef<'input'>` that adds `label: string` and optional `error?: string`.

<details>
<summary>Show solution</summary>

```tsx
import type { ComponentPropsWithoutRef } from 'react'

type TextInputProps = ComponentPropsWithoutRef<'input'> & {
  label: string
  error?: string
}

export function TextInput({ label, error, id, ...rest }: TextInputProps) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={Boolean(error)} {...rest} />
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
```

</details>


## Summary

- Custom hooks extract reusable stateful logic; use `as const` when returning tuples.
- Generic components (`function List<T>(...)`) stay flexible without losing autocomplete or type safety.
- `ComponentPropsWithoutRef<'button'>` automatically inherits all native HTML attributes.
- `Partial`, `Pick`, `Omit`, and `Record` derive new types cleanly from existing ones.

Next: [Project Structure, Optimization, Testing, and Production Build](/en/blog/reactts-dasar-08-struktur-testing-build).
