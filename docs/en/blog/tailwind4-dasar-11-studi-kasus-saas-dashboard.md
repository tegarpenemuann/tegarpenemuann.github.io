---
title: "Real-World Case Study: Building a Responsive SaaS Analytics Dashboard with Tailwind CSS v4"
---

# Real-World Case Study: Building a Responsive SaaS Analytics Dashboard with Tailwind CSS v4

Now we combine every skill from parts 01 through 10 to build a **real-world SaaS Analytics Dashboard** in **React + TypeScript + Tailwind CSS v4**:
- **Semantic Design System Tokens** (`@theme`, `@theme inline`, `@custom-variant dark`) for instant Light & Dark Mode switching.
- **Responsive App Shell**: slide-over mobile drawer, fixed desktop sidebar (`lg:w-64`), sticky glassmorphic header (`@utility glass`), and Dark Mode toggle.
- **KPI Stat Cards powered by Built-in Container Queries (`@container/kpi`)** and `tabular-nums`.
- **Interactive Transactions Table** with status filters, live search, and reusable `Button` & `Badge` components built on `cn()`.

<TwPreview demo="saas-dashboard" lang="en" caption="Interactive Live Result: SaaS Analytics Dashboard (try filter, search, & Dark Mode)" />

## 1. Design System Stylesheet (`src/index.css`)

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

## 2. Container-Aware KPI Card (`src/components/KpiCard.tsx`)

Notice `@container/kpi`: when the card has generous width, the delta badge sits aligned to the right; when squeezed narrow, it stacks cleanly below!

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

## 3. Complete Dashboard Page (`src/pages/DashboardPage.tsx`)

```tsx
import { useState } from 'react'
import { KpiCard } from '../components/KpiCard'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { useTheme } from '../hooks/useTheme'

type OrderStatus = 'all' | 'paid' | 'pending'

const ORDERS = [
  { id: 'INV-2041', customer: 'Alya Putri', plan: 'Pro Annual', amount: '$299.00', status: 'paid' as const },
  { id: 'INV-2042', customer: 'Bima Sakti', plan: 'Team Monthly', amount: '$79.00', status: 'pending' as const },
  { id: 'INV-2043', customer: 'Citra Dewi', plan: 'Pro Monthly', amount: '$29.00', status: 'paid' as const },
  { id: 'INV-2044', customer: 'Dimas Pratama', plan: 'Enterprise', amount: '$850.00', status: 'paid' as const }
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
      {/* Mobile drawer backdrop */}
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
          {['Overview', 'Transactions', 'Customers', 'Settings'].map((menu, idx) => (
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
              Performance Overview
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={toggleTheme}>
              {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
            </Button>
            <Button size="sm">Export CSV</Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
          {/* KPI Grid */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="Monthly MRR" value="$148.5k" delta="+14.2%" />
            <KpiCard label="Active Customers" value="1,284" delta="+8.4%" />
            <KpiCard label="Conversion Rate" value="4.62%" delta="+0.9%" />
            <KpiCard label="Churn Rate" value="1.18%" delta="+0.2%" positive={false} />
          </section>

          {/* Transactions Table */}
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
                    {status === 'all' ? 'All' : status === 'paid' ? 'Paid' : 'Pending'}
                  </Button>
                ))}
              </div>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search customer or invoice..."
                className="w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:border-brand-500 focus:outline-none sm:w-64"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line text-xs uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Invoice</th>
                    <th className="px-4 py-3 font-medium">Customer</th>
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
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
                          {row.status === 'paid' ? 'Paid' : 'Pending'}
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

## Official Documentation References

- [Tailwind CSS Divide Width & Color (`divide-y divide-line`)](https://tailwindcss.com/docs/divide-width)
- [Tailwind CSS Overflow & Responsive Tables](https://tailwindcss.com/docs/overflow)

## Challenges

### Challenge 1: Add a Clean Table Empty State When Search Matches Nothing

When `filtered.length === 0`, render a centered empty-state row (`colSpan={5}`) with a "Reset Filters" `<Button variant="secondary" size="sm">`.

<details>
<summary>Show solution</summary>

```tsx
{filtered.length === 0 && (
  <tr>
    <td colSpan={5} className="px-4 py-10 text-center">
      <p className="text-sm text-muted">No transactions match your current filter.</p>
      <Button
        variant="secondary"
        size="sm"
        className="mt-3"
        onClick={() => {
          setQuery('')
          setStatusFilter('all')
        }}
      >
        Reset Filters
      </Button>
    </td>
  </tr>
)}
```

</details>

### Challenge 2: Prevent Theme Flash (FOUC) on Dark Mode Reload

When a user selects Dark Mode and hits refresh, the screen can briefly flash light before React's `useEffect` runs. How do you eliminate that flash?

<details>
<summary>Show solution</summary>

Add a tiny blocking script inside `<head>` in `index.html` before the React bundle loads:

```html
<script>
  const t = localStorage.getItem('theme');
  if (t === 'dark' || (!t && matchMedia('(prefers-color-scheme: dark)').matches)) {
    document.documentElement.classList.add('dark');
  }
</script>
```

</details>

## Summary

- **Semantic Tokens (`bg-surface`, `bg-card`, `text-ink`, `border-line`)** give the entire dashboard instant Light & Dark Mode without duplicating hundreds of `dark:*` classes.
- Combining a mobile drawer + desktop sidebar, `@container/kpi`, `overflow-x-auto`, and reusable `Button`/`Badge` components delivers a maintainable SaaS interface.

Next: [Interactive Components (Modal & Toast), Debugging, Accessibility, and Production Optimization](/en/blog/tailwind4-dasar-12-komponen-interaktif-aksesibilitas-produksi).
