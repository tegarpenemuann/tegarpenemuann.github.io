---
title: "State dengan useState dan Event Handling"
---

# State dengan useState dan Event Handling

Props bersifat read-only dari induk ke anak, sedangkan **state** adalah data internal komponen yang bisa berubah seiring interaksi pengguna. Di part ini kita membahas cara mengetik `useState`, memperbarui state secara immutable, dan menangani event form maupun klik dengan tipe yang benar.

## `useState`: Type Inference vs Generic Eksplisit

Untuk tipe primitif sederhana, TypeScript otomatis menyimpulkan tipe dari nilai awal:

```tsx
import { useState } from 'react'

function Counter() {
  const [count, setCount] = useState(0) // otomatis bertipe number

  return (
    <div>
      <p>Hitungan: {count}</p>
      <button type="button" onClick={() => setCount((prev) => prev + 1)}>
        Tambah
      </button>
    </div>
  )
}
```

Namun jika nilai awalnya `null` atau array kosong `[]`, kamu **harus** memberi tipe generic secara eksplisit:

```tsx
type User = {
  id: number
  name: string
}

const [user, setUser] = useState<User | null>(null)
const [tags, setTags] = useState<string[]>([])
```

Tanpa `<string[]>`, `useState([])` akan disimpulkan sebagai `never[]` sehingga kamu tidak bisa menambahkan item ke dalamnya.


## Update State Object dan Array secara Immutable

Di React, jangan pernah mengubah object atau array state secara langsung (`push`, `user.name = ...`). Selalu buat salinan baru agar React mendeteksi perubahan dan melakukan re-render:

```tsx
type Task = {
  id: number
  title: string
  done: boolean
}

const [tasks, setTasks] = useState<Task[]>([])

// Menambah item baru
function addTask(title: string) {
  const newTask: Task = { id: Date.now(), title, done: false }
  setTasks((prev) => [...prev, newTask])
}

// Mengubah salah satu item
function toggleTask(id: number) {
  setTasks((prev) =>
    prev.map((task) =>
      task.id === id ? { ...task, done: !task.done } : task
    )
  )
}

// Menghapus item
function removeTask(id: number) {
  setTasks((prev) => prev.filter((task) => task.id !== id))
}
```

Gunakan bentuk functional update `prev => ...` setiap kali nilai baru bergantung pada nilai state sebelumnya.


## Event Handling dan Controlled Form

Saat handler ditulis inline (`onChange={(e) => ...}`), TypeScript otomatis menyimpulkan tipe `e`. Jika handler dipisah ke fungsi tersendiri, gunakan tipe event dari `react`:

```tsx
import { useState, type ChangeEvent, type FormEvent } from 'react'

type LoginFormState = {
  email: string
  password: string
}

export function LoginForm() {
  const [form, setForm] = useState<LoginFormState>({
    email: '',
    password: ''
  })

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    console.log('Submit:', form)
  }

  return (
    <form onSubmit={handleSubmit}>
      <input
        name="email"
        type="email"
        value={form.email}
        onChange={handleChange}
        placeholder="Email"
      />
      <input
        name="password"
        type="password"
        value={form.password}
        onChange={handleChange}
        placeholder="Password"
      />
      <button type="submit">Masuk</button>
    </form>
  )
}
```

Beberapa tipe event yang paling sering dipakai:

| Event | Tipe React |
|---|---|
| Input / Select / Textarea `onChange` | `ChangeEvent<HTMLInputElement \| HTMLSelectElement \| HTMLTextAreaElement>` |
| Form `onSubmit` | `FormEvent<HTMLFormElement>` |
| Button `onClick` | `MouseEvent<HTMLButtonElement>` |
| Input `onKeyDown` | `KeyboardEvent<HTMLInputElement>` |


## Challenge

### Challenge 1: Counter dengan Reset dan Batas Minimum

Buat komponen `StepCounter` dengan state `count` (awal `0`). Sediakan tombol `+1`, `-1` (tidak boleh turun di bawah `0`), dan `Reset`.

<details>
<summary>Lihat solusi</summary>

```tsx
import { useState } from 'react'

export function StepCounter() {
  const [count, setCount] = useState(0)

  return (
    <div>
      <p>Nilai: {count}</p>
      <button type="button" onClick={() => setCount((prev) => prev + 1)}>
        +1
      </button>
      <button
        type="button"
        onClick={() => setCount((prev) => Math.max(0, prev - 1))}
      >
        -1
      </button>
      <button type="button" onClick={() => setCount(0)}>
        Reset
      </button>
    </div>
  )
}
```

</details>

### Challenge 2: Form Tambah Catatan

Buat komponen `NoteForm` dengan input teks controlled. Saat form di-submit dan teks tidak kosong (setelah `.trim()`), tambahkan catatan baru ke state `notes: string[]` dan kosongkan input kembali.

<details>
<summary>Lihat solusi</summary>

```tsx
import { useState, type FormEvent } from 'react'

export function NoteForm() {
  const [text, setText] = useState('')
  const [notes, setNotes] = useState<string[]>([])

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) return

    setNotes((prev) => [...prev, trimmed])
    setText('')
  }

  return (
    <div>
      <form onSubmit={handleSubmit}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Tulis catatan..."
        />
        <button type="submit">Tambah</button>
      </form>
      <ul>
        {notes.map((note, idx) => (
          <li key={`${note}-${idx}`}>{note}</li>
        ))}
      </ul>
    </div>
  )
}
```

</details>


## Ringkasan

- `useState` menyimpulkan tipe otomatis untuk nilai primitif, tapi perlu generic eksplisit untuk `null` dan array kosong.
- Update object dan array secara immutable memakai spread (`...`), `.map()`, atau `.filter()`.
- Gunakan tipe event React seperti `ChangeEvent<HTMLInputElement>` dan `FormEvent<HTMLFormElement>` untuk handler terpisah.

Lanjut ke [Conditional Rendering, List, dan Key](/blog/reactts-dasar-04-rendering-list-conditional).
