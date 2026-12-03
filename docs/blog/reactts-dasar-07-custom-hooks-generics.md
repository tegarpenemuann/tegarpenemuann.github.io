---
title: "Custom Hooks, Generic Component, dan Utility Types"
---

# Custom Hooks, Generic Component, dan Utility Types

Salah satu kelebihan terbesar ReactTS muncul saat kamu mulai membangun **kode yang reusable**: custom hooks untuk berbagi logika, generic component untuk UI fleksibel yang tetap type-safe, serta utility types agar kamu tidak menulis ulang props elemen HTML secara manual.

## Membuat Custom Hook dengan Generic (`useLocalStorage`)

Custom hook adalah fungsi biasa yang namanya diawali `use` dan memanggil hook React lain di dalamnya. Tambahkan generic `<T>` agar hook bisa dipakai untuk berbagai tipe data:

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

Perhatikan **`as const`** di baris `return`: tanpa `as const`, TypeScript menganggap return value sebagai array `(T | Dispatch<...>)[]` alih-alih tuple `[T, Dispatch<SetStateAction<T>>]`.

Pemakaiannya:

```tsx
const [name, setName] = useLocalStorage('username', 'Tegar')
```


## Generic Component untuk UI Reusable

Bayangkan kamu membuat komponen `List` yang bisa merender daftar `User`, `Product`, atau `Post` sambil tetap mendapatkan autocomplete penuh pada setiap item:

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
  emptyText = 'Tidak ada data.'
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

Saat dipanggil:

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

TypeScript otomatis tahu parameter `m` bertipe `Member` tanpa perlu anotasi manual.


## Utility Types React dan TypeScript

Saat membungkus elemen HTML bawaan (seperti `<button>` atau `<input>`), jangan tulis ulang semua atribut `disabled`, `onClick`, `aria-*`, dan lainnya. Gunakan `ComponentPropsWithoutRef`:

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

Utility types bawaan TypeScript yang juga sering dipakai di proyek React:

| Utility Type | Kegunaan |
|---|---|
| `Partial<T>` | Membuat semua properti opsional (cocok untuk payload update form) |
| `Pick<T, K>` | Mengambil hanya beberapa properti dari tipe `T` |
| `Omit<T, K>` | Membuang properti tertentu (misalnya `Omit<User, 'password'>`) |
| `Record<K, V>` | Membuat peta key-value bertipe ketat (misalnya label per status) |


## Challenge

### Challenge 1: Custom Hook `useDebounce<T>`

Buat custom hook `useDebounce<T>(value: T, delayMs: number): T` yang menunda pembaruan nilai sampai tidak ada perubahan selama `delayMs` milidetik.

<details>
<summary>Lihat solusi</summary>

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

### Challenge 2: Komponen `TextInput` Membungkus `<input>`

Buat komponen `TextInput` dengan `ComponentPropsWithoutRef<'input'>` yang menambahkan prop `label: string` dan `error?: string`.

<details>
<summary>Lihat solusi</summary>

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


## Ringkasan

- Custom hook mengekstrak logika stateful yang reusable; gunakan `as const` jika mengembalikan tuple.
- Generic component (`function List<T>(...)`) menjaga komponen fleksibel tanpa mengorbankan autocomplete dan type safety.
- `ComponentPropsWithoutRef<'button'>` mewarisi seluruh atribut HTML standar secara otomatis.
- `Partial`, `Pick`, `Omit`, dan `Record` membantu menurunkan tipe baru dari tipe yang sudah ada.

Lanjut ke [Struktur Proyek, Optimasi, Testing, dan Build Produksi](/blog/reactts-dasar-08-struktur-testing-build).
