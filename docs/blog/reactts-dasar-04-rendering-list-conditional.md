---
title: "Conditional Rendering, List, dan Key"
---

# Conditional Rendering, List, dan Key

Aplikasi web nyata hampir selalu menampilkan UI secara dinamis: menyembunyikan tombol saat loading, menampilkan pesan kosong jika data belum ada, atau me-render daftar item dari array. Di part ini kita bahas pola conditional rendering dan rendering list yang bersih serta aman secara tipe.

## Conditional Rendering dan Jebakan `&&`

Ada tiga pola utama conditional rendering di React:

1. **Early return**: paling rapi untuk state loading, error, atau empty state.
2. **Ternary (`kondisi ? A : B`)**: cocok untuk memilih salah satu dari dua tampilan.
3. **Logical AND (`kondisi && A`)**: cocok saat hanya ingin menampilkan atau tidak menampilkan elemen.

```tsx
type StatusBannerProps = {
  isLoading: boolean
  error: string | null
  unreadCount: number
}

function StatusBanner({ isLoading, error, unreadCount }: StatusBannerProps) {
  if (isLoading) return <p>Memuat data...</p>
  if (error) return <p role="alert">Terjadi kesalahan: {error}</p>

  return (
    <div>
      {unreadCount > 0 && <p>Kamu punya {unreadCount} pesan belum dibaca.</p>}
    </div>
  )
}
```

**Jebakan klasik:** jangan tulis `{unreadCount && <p>...</p>}`. Jika `unreadCount` bernilai `0`, React akan me-render angka `0` di layar! Selalu konversi ke boolean eksplisit seperti `unreadCount > 0`.


## Rendering List dan Pentingnya `key` yang Stabil

Gunakan `.map()` untuk mengubah array data menjadi elemen JSX. Setiap elemen di level teratas hasil `.map()` wajib memiliki prop `key` yang **unik dan stabil** (seperti `id` dari database):

```tsx
type Product = {
  id: string
  name: string
  price: number
  inStock: boolean
}

type ProductListProps = {
  products: Product[]
}

function ProductList({ products }: ProductListProps) {
  if (products.length === 0) {
    return <p>Belum ada produk tersedia.</p>
  }

  return (
    <ul>
      {products.map((product) => (
        <li key={product.id}>
          <strong>{product.name}</strong> - Rp{product.price.toLocaleString('id-ID')}
          {!product.inStock && <span> (Habis)</span>}
        </li>
      ))}
    </ul>
  )
}
```

Kenapa hindari `index` array sebagai `key`? Jika daftar bisa diurutkan ulang, difilter, atau dihapus dari tengah, memakai `index` bisa membuat React salah memetakan state internal komponen anak. Pakai `index` hanya untuk daftar statis yang tidak pernah berubah urutan.


## Derived State: Filter dan Pencarian tanpa State Ganda

Jangan simpan hasil filter di state terpisah jika bisa dihitung langsung dari data utama + query filter. Ini disebut **derived state** dan mencegah bug data tidak sinkron:

```tsx
import { useState } from 'react'

type Course = {
  id: string
  title: string
  level: 'beginner' | 'intermediate'
}

const COURSES: Course[] = [
  { id: '1', title: 'ReactTS Dasar', level: 'beginner' },
  { id: '2', title: 'State Management', level: 'intermediate' },
  { id: '3', title: 'Custom Hooks', level: 'intermediate' }
]

export function CourseCatalog() {
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState<'all' | Course['level']>('all')

  const filteredCourses = COURSES.filter((course) => {
    const matchQuery = course.title.toLowerCase().includes(query.toLowerCase())
    const matchLevel = level === 'all' || course.level === level
    return matchQuery && matchLevel
  })

  return (
    <div>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Cari kelas..."
      />
      <select
        value={level}
        onChange={(e) => setLevel(e.target.value as 'all' | Course['level'])}
      >
        <option value="all">Semua Level</option>
        <option value="beginner">Beginner</option>
        <option value="intermediate">Intermediate</option>
      </select>

      {filteredCourses.length === 0 ? (
        <p>Kelas tidak ditemukan.</p>
      ) : (
        <ul>
          {filteredCourses.map((c) => (
            <li key={c.id}>
              {c.title} ({c.level})
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
```


## Challenge

### Challenge 1: Daftar Tugas dengan Filter Status

Buat komponen `TodoFilter` yang memiliki daftar tugas `{ id: number; title: string; done: boolean }[]` dan 3 tombol filter: `'all'`, `'active'`, dan `'done'`. Tampilkan pesan kosong jika hasil filter tidak ada.

<details>
<summary>Lihat solusi</summary>

```tsx
import { useState } from 'react'

type Todo = {
  id: number
  title: string
  done: boolean
}

type Filter = 'all' | 'active' | 'done'

const INITIAL_TODOS: Todo[] = [
  { id: 1, title: 'Setup Vite ReactTS', done: true },
  { id: 2, title: 'Belajar Props dan State', done: true },
  { id: 3, title: 'Belajar useEffect', done: false }
]

export function TodoFilter() {
  const [filter, setFilter] = useState<Filter>('all')

  const visibleTodos = INITIAL_TODOS.filter((todo) => {
    if (filter === 'active') return !todo.done
    if (filter === 'done') return todo.done
    return true
  })

  return (
    <div>
      <div>
        {(['all', 'active', 'done'] as const).map((status) => (
          <button
            key={status}
            type="button"
            disabled={filter === status}
            onClick={() => setFilter(status)}
          >
            {status}
          </button>
        ))}
      </div>

      {visibleTodos.length === 0 ? (
        <p>Tidak ada tugas pada filter ini.</p>
      ) : (
        <ul>
          {visibleTodos.map((todo) => (
            <li key={todo.id}>
              {todo.done ? '[Selesai] ' : '[Aktif] '}
              {todo.title}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
```

</details>

### Challenge 2: Perbaiki Bug Render Angka `0`

Temukan dan perbaiki bug pada potongan kode berikut:

```tsx
function NotificationBadge({ count }: { count: number }) {
  return <div>{count && <span>{count} baru</span>}</div>
}
```

<details>
<summary>Lihat solusi</summary>

Saat `count` bernilai `0`, ekspresi `count && ...` mengembalikan `0` yang ikut di-render oleh React. Perbaiki dengan perbandingan boolean eksplisit:

```tsx
function NotificationBadge({ count }: { count: number }) {
  return <div>{count > 0 && <span>{count} baru</span>}</div>
}
```

</details>


## Ringkasan

- Gunakan early return untuk kondisi loading/error/empty agar JSX utama tetap bersih.
- Hindari angka langsung di sisi kiri operator `&&`; pakai kondisi boolean eksplisit (`count > 0`).
- Selalu gunakan `key` yang unik dan stabil saat me-render array dengan `.map()`.
- Hitung data hasil filter/search sebagai derived state, bukan state terpisah.

Lanjut ke [Side Effect dengan useEffect dan Data Fetching](/blog/reactts-dasar-05-effect-data-fetching).
