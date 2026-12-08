---
title: "Struktur Proyek, Optimasi, Testing, dan Build Produksi"
---

# Struktur Proyek, Optimasi, Testing, dan Build Produksi

Di bagian penutup seri ReactTS ini, kita merapikan pondasi untuk proyek nyata: bagaimana menyusun folder agar mudah dirawat, kapan perlu (dan tidak perlu) optimasi render, dasar testing dengan Vitest, serta alur type-check dan build produksi.

## Struktur Folder Berbasis Fitur

Saat aplikasi masih kecil, mengelompokkan file berdasarkan jenis (`components/`, `hooks/`) sudah cukup. Begitu fitur bertambah banyak, struktur **feature-based** jauh lebih mudah dinavigasi:

```text
src/
├── app/
│   ├── App.tsx
│   └── providers.tsx
├── components/        # Komponen UI generik (Button, Modal, Input)
├── hooks/             # Custom hooks lintas fitur (useDebounce, useLocalStorage)
├── features/
│   ├── auth/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── api.ts
│   │   └── types.ts
│   └── tasks/
│       ├── components/
│       ├── api.ts
│       └── types.ts
└── lib/               # Helper & konfigurasi (httpClient, formatDate)
```

Prinsip utamanya: simpan file yang sering diubah bersamaan di folder yang sama.


## Optimasi Render: `memo`, `useMemo`, dan `useCallback`

React sudah cukup cepat secara default. Jangan membungkus semua hal dengan `useMemo` atau `useCallback` tanpa alasan karena memoization sendiri punya overhead memori dan perbandingan dependency.

Gunakan saat memang terukur atau dibutuhkan:

- **`useMemo`**: menyimpan hasil perhitungan berat (misalnya filter/sort ribuan baris) atau menjaga referensi objek yang jadi dependency effect.
- **`useCallback`**: menjaga referensi fungsi callback agar stabil saat dikirim ke komponen anak yang dibungkus `React.memo`.
- **`React.memo`**: melewati re-render komponen anak jika props-nya tidak berubah.

```tsx
import { memo, useCallback, useMemo, useState } from 'react'

type ItemRowProps = {
  title: string
  onSelect: (title: string) => void
}

const ItemRow = memo(function ItemRow({ title, onSelect }: ItemRowProps) {
  return (
    <li>
      <button type="button" onClick={() => onSelect(title)}>
        {title}
      </button>
    </li>
  )
})

export function SearchableList({ items }: { items: string[] }) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string | null>(null)

  const filtered = useMemo(
    () => items.filter((item) => item.toLowerCase().includes(query.toLowerCase())),
    [items, query]
  )

  const handleSelect = useCallback((title: string) => {
    setSelected(title)
  }, [])

  return (
    <div>
      <input value={query} onChange={(e) => setQuery(e.target.value)} />
      {selected && <p>Dipilih: {selected}</p>}
      <ul>
        {filtered.map((item) => (
          <ItemRow key={item} title={item} onSelect={handleSelect} />
        ))}
      </ul>
    </div>
  )
}
```

Selalu ukur dulu dengan React DevTools Profiler sebelum mengoptimasi secara prematur.


## Dasar Testing dengan Vitest dan React Testing Library

Untuk proyek Vite, **Vitest** + **React Testing Library** adalah kombinasi testing yang cepat dan fokus pada perilaku pengguna (bukan detail implementasi internal):

```bash
npm install -D vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom
```

Contoh test sederhana `Counter.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { StepCounter } from './StepCounter'

describe('StepCounter', () => {
  it('menambah hitungan saat tombol +1 diklik', async () => {
    const user = userEvent.setup()
    render(<StepCounter />)

    await user.click(screen.getByRole('button', { name: '+1' }))

    expect(screen.getByText('Nilai: 1')).toBeInTheDocument()
  })
})
```

Prioritaskan query berbasis aksesibilitas seperti `getByRole` dan `getByLabelText` agar test sekaligus memverifikasi HTML semantik.


## Type-Check, Lint, dan Build Produksi

Perlu diingat: Vite (`vite build`) men-transpile TypeScript dengan sangat cepat, tetapi **tidak menjalankan full type-checking**. Karena itu, template Vite ReactTS menjalankan `tsc -b` sebelum `vite build`:

```json
{
  "scripts": {
    "dev": "vite",
    "typecheck": "tsc --noEmit",
    "build": "tsc -b && vite build",
    "preview": "vite preview"
  }
}
```

Alur pengecekan sebelum deploy:

```bash
npm run typecheck
npm run build
npm run preview
```

Output build tersimpan di folder `dist/` sebagai file statis (HTML, JS, CSS ter-bundle dan ter-minify) yang siap di-deploy ke Vercel, Netlify, Cloudflare Pages, Nginx, atau container Docker.


## Challenge

### Challenge 1: Tambahkan Script `typecheck`

Tambahkan script `typecheck` di `package.json` proyek ReactTS kamu, lalu jalankan dan pastikan selesai tanpa error.

<details>
<summary>Lihat solusi</summary>

Di `package.json`:

```json
{
  "scripts": {
    "typecheck": "tsc --noEmit"
  }
}
```

Jalankan:

```bash
npm run typecheck
```

Jika tidak ada output error dan exit code `0`, berarti seluruh tipe valid.

</details>

### Challenge 2: Tulis Satu Test Perilaku Komponen

Tulis skenario test untuk memastikan tombol `Reset` pada `StepCounter` mengembalikan nilai ke `0` setelah tombol `+1` diklik dua kali.

<details>
<summary>Lihat solusi</summary>

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { StepCounter } from './StepCounter'

it('mengembalikan hitungan ke 0 saat tombol Reset diklik', async () => {
  const user = userEvent.setup()
  render(<StepCounter />)

  const addButton = screen.getByRole('button', { name: '+1' })
  await user.click(addButton)
  await user.click(addButton)
  expect(screen.getByText('Nilai: 2')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Reset' }))
  expect(screen.getByText('Nilai: 0')).toBeInTheDocument()
})
```

</details>


## Ringkasan

- Gunakan struktur folder berbasis fitur agar kode tetap terorganisir saat aplikasi membesar.
- Terapkan `memo`, `useMemo`, dan `useCallback` secara terukur berdasarkan kebutuhan nyata.
- Uji perilaku UI dari sudut pandang pengguna menggunakan Vitest dan React Testing Library.
- Selalu jalankan `tsc -b` / `tsc --noEmit` sebelum `vite build` di CI/CD maupun lokal.

Lanjut ke praktik integrasi fullstack bersama backend Go di [Integrasi API Go: Axios Client, Type DTO, dan Auto Refresh Token JWT](/blog/reactts-dasar-09-api-client-jwt-refresh).
