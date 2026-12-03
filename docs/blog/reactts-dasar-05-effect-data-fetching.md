---
title: "Side Effect dengan useEffect dan Data Fetching"
---

# Side Effect dengan useEffect dan Data Fetching

Komponen React seharusnya murni saat merender UI. Untuk hal-hal yang berinteraksi dengan dunia luar (seperti memanggil API, berlangganan event browser, mengatur `document.title`, atau timer), React menyediakan `useEffect`. Di part ini kita bahas pola `useEffect` yang aman, cleanup dengan `AbortController`, dan mengetik state data fetching.

## Cara Kerja `useEffect` dan Dependency Array

`useEffect` berjalan setelah React selesai merender DOM. Kapan ia dijalankan ulang ditentukan oleh **dependency array** (argumen kedua):

```tsx
import { useEffect, useState } from 'react'

export function PageTitleCounter() {
  const [count, setCount] = useState(0)

  useEffect(() => {
    document.title = `Hitungan: ${count}`
  }, [count])

  return (
    <button type="button" onClick={() => setCount((c) => c + 1)}>
      Klik ({count})
    </button>
  )
}
```

Ringkasan dependency array:

- `[]` (kosong): hanya berjalan sekali saat komponen mount (dan cleanup saat unmount).
- `[a, b]`: berjalan saat mount dan setiap kali `a` atau `b` berubah.
- Tanpa array: berjalan setiap selesai render (jarang dibutuhkan, rawan boros).

**Catatan:** Jangan pakai `useEffect` untuk menghitung derived state atau merespons event klik user; lakukan itu langsung saat render atau di dalam event handler.


## Cleanup Function dan Mencegah Memory Leak

Setiap kali effect membuat timer, event listener, atau subscription, kembalikan **cleanup function** agar dibersihkan sebelum effect berikutnya jalan atau saat komponen unmount:

```tsx
import { useEffect, useState } from 'react'

export function WindowWidth() {
  const [width, setWidth] = useState(window.innerWidth)

  useEffect(() => {
    function handleResize() {
      setWidth(window.innerWidth)
    }

    window.addEventListener('resize', handleResize)
    return () => {
      window.removeEventListener('resize', handleResize)
    }
  }, [])

  return <p>Lebar layar: {width}px</p>
}
```

Di mode development dengan `StrictMode`, React sengaja menjalankan mount → cleanup → mount untuk membantu kamu mendeteksi effect yang lupa dibersihkan.


## Data Fetching Bertipe dengan `AbortController`

Callback `useEffect` tidak boleh langsung `async` karena fungsi `async` selalu mengembalikan `Promise`, bukan cleanup function. Definisikan fungsi `async` di dalamnya, lalu gunakan `AbortController` untuk membatalkan request lama saat komponen unmount atau query berubah:

```tsx
import { useEffect, useState } from 'react'

type Post = {
  id: number
  title: string
}

type FetchState<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; data: T }

export function PostList() {
  const [state, setState] = useState<FetchState<Post[]>>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()

    async function loadPosts() {
      setState({ status: 'loading' })
      try {
        const res = await fetch(
          'https://jsonplaceholder.typicode.com/posts?_limit=5',
          { signal: controller.signal }
        )
        if (!res.ok) {
          throw new Error(`HTTP error ${res.status}`)
        }
        const data: Post[] = await res.json()
        setState({ status: 'success', data })
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        const message =
          err instanceof Error ? err.message : 'Gagal memuat data'
        setState({ status: 'error', message })
      }
    }

    loadPosts()

    return () => controller.abort()
  }, [])

  if (state.status === 'loading') return <p>Memuat artikel...</p>
  if (state.status === 'error') return <p role="alert">{state.message}</p>

  return (
    <ul>
      {state.data.map((post) => (
        <li key={post.id}>{post.title}</li>
      ))}
    </ul>
  )
}
```

Dengan discriminated union `FetchState<T>`, mustahil kamu berada di state `loading` sekaligus punya `error` atau lupa memeriksa `data` sebelum merendernya.


## Challenge

### Challenge 1: Stopwatch dengan Cleanup

Buat komponen `Timer` yang menambah detik setiap `1000ms` menggunakan `setInterval` di dalam `useEffect`, lengkap dengan cleanup `clearInterval` dan tombol `Pause/Resume`.

<details>
<summary>Lihat solusi</summary>

```tsx
import { useEffect, useState } from 'react'

export function Timer() {
  const [seconds, setSeconds] = useState(0)
  const [running, setRunning] = useState(true)

  useEffect(() => {
    if (!running) return

    const id = window.setInterval(() => {
      setSeconds((prev) => prev + 1)
    }, 1000)

    return () => window.clearInterval(id)
  }, [running])

  return (
    <div>
      <p>Waktu: {seconds} detik</p>
      <button type="button" onClick={() => setRunning((r) => !r)}>
        {running ? 'Pause' : 'Resume'}
      </button>
    </div>
  )
}
```

</details>

### Challenge 2: Fetch Detail User Berdasarkan `userId`

Buat komponen `UserDetail` yang menerima prop `userId: number` dan mengambil data user dari `https://jsonplaceholder.typicode.com/users/${userId}`. Pastikan request lama dibatalkan saat `userId` berubah.

<details>
<summary>Lihat solusi</summary>

```tsx
import { useEffect, useState } from 'react'

type User = {
  id: number
  name: string
  email: string
}

export function UserDetail({ userId }: { userId: number }) {
  const [user, setUser] = useState<User | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()

    async function fetchUser() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(
          `https://jsonplaceholder.typicode.com/users/${userId}`,
          { signal: controller.signal }
        )
        if (!res.ok) throw new Error(`Status ${res.status}`)
        const data: User = await res.json()
        setUser(data)
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(err instanceof Error ? err.message : 'Error tidak diketahui')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    fetchUser()
    return () => controller.abort()
  }, [userId])

  if (loading) return <p>Memuat user...</p>
  if (error) return <p role="alert">Error: {error}</p>
  if (!user) return null

  return (
    <article>
      <h3>{user.name}</h3>
      <p>{user.email}</p>
    </article>
  )
}
```

</details>


## Ringkasan

- Gunakan `useEffect` untuk sinkronisasi dengan sistem eksternal (API, timer, event DOM).
- Selalu bersihkan listener, interval, dan fetch (`AbortController`) di cleanup function.
- Discriminated union untuk state async membuat kondisi `loading`, `error`, dan `success` jauh lebih aman.
- Di aplikasi produksi yang kompleks, pertimbangkan library data fetching seperti TanStack Query untuk caching dan retry otomatis.

Lanjut ke [useRef, useReducer, dan Context API dengan TypeScript](/blog/reactts-dasar-06-hooks-ref-reducer-context).
