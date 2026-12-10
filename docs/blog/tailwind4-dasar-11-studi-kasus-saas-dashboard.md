---
title: "Studi Kasus Nyata: Membangun SaaS Analytics Dashboard Responsif dengan Tailwind CSS v4"
---

# Studi Kasus Nyata: Membangun SaaS Analytics Dashboard Responsif dengan Tailwind CSS v4

Sekarang kita menyatukan seluruh ilmu bagian 01 sampai 10 untuk membangun **studi kasus nyata SaaS Analytics Dashboard** dengan **React + TypeScript + Tailwind CSS v4**:
- **Design System Semantic Tokens** (`@theme`, `@theme inline`, `@custom-variant dark`) untuk Light & Dark Mode instan.
- **Responsive App Shell**: drawer sidebar di mobile, sidebar permanen di desktop (`lg:w-64`), header sticky dengan efek `@utility glass` dan tombol toggle Dark Mode.
- **KPI Stat Cards dengan Built-in Container Queries (`@container/kpi`)** dan `tabular-nums`.
- **Tabel Transaksi Interaktif** dengan filter status, search bar, dan komponen reusable `Button` & `Badge` memakai `cn()`.

<TwPreview demo="saas-dashboard" caption="Preview Hasil Interaktif: SaaS Analytics Dashboard (coba filter, cari, & Dark Mode)" />

## 1. Stylesheet Design System (`src/index.css`)

```css
@import "tailwindcss";

@custom-variant dark (&:where(.dark, .dark *));

@theme {
  --color-brand-500: oklch(0.60 0.21 264);
  --color-brand-600: oklch(0.52 0.22 264);
  --color-brand-700: oklch(0.45 0.20 264);
  --font-sans: "Inter", ui-sans-serif, system-ui, sans-serif;
}

:root {
  --surface: oklch(0.98 0.003 260);
  --surface-card: oklch(1 0 0);
  --ink: oklch(0.19 0.02 260);
  --ink-muted: oklch(0.50 0.02 260);
  --line: oklch(0.91 0.006 260);
}

.dark {
  --surface: oklch(0.14 0.014 260);
  --surface-card: oklch(0.19 0.018 260);
  --ink: oklch(0.96 0.005 260);
  --ink-muted: oklch(0.68 0.015 260);
  --line: oklch(0.28 0.018 260);
}

@theme inline {
  --color-surface: var(--surface);
  --color-card: var(--surface-card);
  --color-ink: var(--ink);
  --color-muted: var(--ink-muted);
  --color-line: var(--line);
}

@utility glass {
  background-color: color-mix(in oklab, var(--surface-card) 82%, transparent);
  backdrop-filter: blur(12px);
}

@layer base {
  body {
    @apply bg-surface text-ink antialiased;
  }
}
```

## 2. KPI Card Responsif dengan Container Query (`src/components/KpiCard.tsx`)

Perhatikan `@container/kpi`: saat card mendapat ruang lebar, badge perubahan persentase otomatis bergeser sejajar di kanan; saat menyempit, ia turun rapi ke bawah!

```tsx
import { Badge } from './ui/Badge'

type KpiCardProps = {
  label: string
  value: string
  delta: string
  positive?: boolean
}

export function KpiCard({ label, value, delta, positive = true }: KpiCardProps) {
  return (
    <div className="@container/kpi rounded-2xl border border-line bg-card p-5 shadow-2xs transition hover:border-brand-500/40 hover:shadow-sm">
      <div className="flex flex-col gap-3 @xs/kpi:flex-row @xs/kpi:items-start @xs/kpi:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted">{label}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-ink tabular-nums">
            {value}
          </p>
        </div>
        <Badge variant={positive ? 'success' : 'warning'} className="self-start">
          {delta}
        </Badge>
      </div>
    </div>
  )
}
```

## 3. Halaman Dashboard Lengkap (`src/pages/DashboardPage.tsx`)

```tsx
import { useState } from 'react'
import { KpiCard } from '../components/KpiCard'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { useTheme } from '../hooks/useTheme'

type OrderStatus = 'all' | 'paid' | 'pending'

const ORDERS = [
  { id: 'INV-2041', customer: 'Alya Putri', plan: 'Pro Annual', amount: 'Rp 2.990.000', status: 'paid' as const },
  { id: 'INV-2042', customer: 'Bima Sakti', plan: 'Team Monthly', amount: 'Rp 799.000', status: 'pending' as const },
  { id: 'INV-2043', customer: 'Citra Dewi', plan: 'Pro Monthly', amount: 'Rp 299.000', status: 'paid' as const },
  { id: 'INV-2044', customer: 'Dimas Pratama', plan: 'Enterprise', amount: 'Rp 8.500.000', status: 'paid' as const }
]

export function DashboardPage() {
  const { theme, toggleTheme } = useTheme()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [statusFilter, setStatusFilter] = useState<OrderStatus>('all')
  const [query, setQuery] = useState('')

  const filtered = ORDERS.filter((item) => {
    const matchStatus = statusFilter === 'all' || item.status === statusFilter
    const matchQuery =
      item.customer.toLowerCase().includes(query.toLowerCase()) ||
      item.id.toLowerCase().includes(query.toLowerCase())
    return matchStatus && matchQuery
  })

  return (
    <div className="min-h-dvh flex bg-surface text-ink">
      {/* Backdrop mobile drawer */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 border-r border-line bg-card p-5 transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="size-9 rounded-xl bg-linear-135 from-brand-500 to-brand-700 grid place-items-center text-sm font-bold text-white shadow-xs">
            SA
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight">SaaS Analytics</p>
            <p className="text-xs text-muted">Tailwind v4 UI</p>
          </div>
        </div>

        <nav className="mt-8 space-y-1 text-sm font-medium">
          {['Overview', 'Transaksi', 'Pelanggan', 'Pengaturan'].map((menu, idx) => (
            <a
              key={menu}
              href="#"
              className={`block rounded-xl px-3 py-2 transition ${
                idx === 0
                  ? 'bg-brand-600/10 text-brand-600 dark:text-brand-500'
                  : 'text-muted hover:bg-surface hover:text-ink'
              }`}
            >
              {menu}
            </a>
          ))}
        </nav>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-line px-4 py-3.5 sm:px-6 glass">
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              className="lg:hidden"
              onClick={() => setSidebarOpen((v) => !v)}
            >
              Menu
            </Button>
            <h1 className="text-base font-semibold tracking-tight sm:text-lg">
              Ringkasan Performa
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={toggleTheme}>
              {theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
            </Button>
            <Button size="sm">Ekspor CSV</Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
          {/* Grid KPI */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="MRR Bulan Ini" value="Rp 148,5 Jt" delta="+14,2%" />
            <KpiCard label="Pelanggan Aktif" value="1.284" delta="+8,4%" />
            <KpiCard label="Tingkat Konversi" value="4,62%" delta="+0,9%" />
            <KpiCard label="Churn Rate" value="1,18%" delta="+0,2%" positive={false} />
          </section>

          {/* Tabel Transaksi */}
          <section className="rounded-2xl border border-line bg-card shadow-2xs">
            <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                {(['all', 'paid', 'pending'] as const).map((status) => (
                  <Button
                    key={status}
                    size="sm"
                    variant={statusFilter === status ? 'primary' : 'ghost'}
                    onClick={() => setStatusFilter(status)}
                  >
                    {status === 'all' ? 'Semua' : status === 'paid' ? 'Lunas' : 'Pending'}
                  </Button>
                ))}
              </div>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari pelanggan atau invoice..."
                className="w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:border-brand-500 focus:outline-none sm:w-64"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line text-xs uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Invoice</th>
                    <th className="px-4 py-3 font-medium">Pelanggan</th>
                    <th className="px-4 py-3 font-medium">Paket</th>
                    <th className="px-4 py-3 font-medium">Nominal</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((row) => (
                    <tr key={row.id} className="transition-colors hover:bg-surface/60">
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold">{row.id}</td>
                      <td className="px-4 py-3.5 font-medium">{row.customer}</td>
                      <td className="px-4 py-3.5 text-muted">{row.plan}</td>
                      <td className="px-4 py-3.5 font-semibold tabular-nums">{row.amount}</td>
                      <td className="px-4 py-3.5">
                        <Badge variant={row.status === 'paid' ? 'success' : 'warning'}>
                          {row.status === 'paid' ? 'Lunas' : 'Pending'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </main>
      </div>
    </div>
  )
}
```

## Referensi Dokumentasi Resmi

- [Tailwind CSS Divide Width & Color (`divide-y divide-line`)](https://tailwindcss.com/docs/divide-width)
- [Tailwind CSS Overflow & Responsive Tables](https://tailwindcss.com/docs/overflow)

## Challenge

### Challenge 1: Tambah Empty State Rapi di Tabel Saat Pencarian Kosong

Jika `filtered.length === 0`, tampilkan satu baris kosong (`colSpan={5}`) di tengah tabel dengan tombol "Reset Filter" memakai `<Button variant="secondary" size="sm">`.

<details>
<summary>Lihat solusi</summary>

```tsx
{filtered.length === 0 && (
  <tr>
    <td colSpan={5} className="px-4 py-10 text-center">
      <p className="text-sm text-muted">Tidak ada transaksi yang cocok dengan pencarian.</p>
      <Button
        variant="secondary"
        size="sm"
        className="mt-3"
        onClick={() => {
          setQuery('')
          setStatusFilter('all')
        }}
      >
        Reset Filter
      </Button>
    </td>
  </tr>
)}
```

</details>

### Challenge 2: Cegah Flash Tema (FOUC) Saat Halaman Di-Reload di Dark Mode

Jika user memilih Dark Mode lalu menekan `F5`, halaman bisa sempat berkedip terang sebelum React `useEffect` jalan. Bagaimana cara mencegahnya?

<details>
<summary>Lihat solusi</summary>

Tambahkan inline script kecil di dalam `<head>` file `index.html` sebelum bundle React dimuat:

```html
<script>
  const t = localStorage.getItem('theme');
  if (t === 'dark' || (!t && matchMedia('(prefers-color-scheme: dark)').matches)) {
    document.documentElement.classList.add('dark');
  }
</script>
```

</details>

## Ringkasan

- Dengan **Semantic Tokens (`bg-surface`, `bg-card`, `text-ink`, `border-line`)**, seluruh dashboard mendukung Light & Dark Mode otomatis tanpa menggandakan ratusan class `dark:*`.
- Kombinasi mobile drawer + desktop sidebar, `@container/kpi`, `overflow-x-auto`, dan komponen `Button`/`Badge` menghasilkan UI SaaS yang responsif dan mudah dirawat.

Lanjut ke [Komponen Interaktif (Modal & Toast), Debugging, Aksesibilitas, dan Optimasi Produksi](/blog/tailwind4-dasar-12-komponen-interaktif-aksesibilitas-produksi).
