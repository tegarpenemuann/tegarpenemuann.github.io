---
title: "Interactive Components (Modal & Toast), Debugging, Accessibility, and Production Optimization"
---

# Interactive Components (Modal & Toast), Debugging, Accessibility, and Production Optimization

In the final part of this **Tailwind CSS v4** hands-on series, we expand our SaaS Dashboard by building an accessible **Modal Dialog** and **Toast Notification** using `starting:` and `backdrop-blur-xs`, solving the #1 dynamic class debugging pitfall, setting up Prettier class sorting, and running our accessibility & production build checklist.

## 1. Building an Accessible Modal Dialog (`src/components/ui/Modal.tsx`)

Combine a `fixed inset-0 bg-slate-950/55 backdrop-blur-xs` overlay, pure-CSS entry transitions via **`starting:opacity-0 starting:scale-95`**, and an `sr-only` close label:

```tsx
import { useEffect, type ReactNode } from 'react'
import { Button } from './Button'

type ModalProps = {
  open: boolean
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
}

export function Modal({ open, title, description, onClose, children }: ModalProps) {
  useEffect(() => {
    if (!open) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/55 p-4 backdrop-blur-xs transition-opacity duration-200 starting:opacity-0"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-line bg-card p-6 text-ink shadow-xl transition duration-200 starting:opacity-0 starting:scale-95 motion-reduce:transition-none"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="modal-title" className="text-lg font-semibold tracking-tight">
              {title}
            </h2>
            {description && (
              <p className="mt-1 text-sm text-muted">{description}</p>
            )}
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            <span className="sr-only">Close dialog</span>
            X
          </Button>
        </div>

        <div className="mt-5">{children}</div>
      </div>
    </div>
  )
}
```

## 2. Building a Lightweight Toast Notification (`src/components/ui/Toast.tsx`)

```tsx
import { cn } from '../../lib/cn'

type ToastProps = {
  message: string
  tone?: 'success' | 'error'
  onDismiss: () => void
}

const toneStyles = {
  success: 'border-emerald-500/30 bg-emerald-950/90 text-emerald-100',
  error: 'border-rose-500/30 bg-rose-950/90 text-rose-100'
} as const

export function Toast({ message, tone = 'success', onDismiss }: ToastProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'fixed right-4 bottom-4 z-50 flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg transition duration-200 starting:translate-y-2 starting:opacity-0',
        toneStyles[tone]
      )}
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        className="rounded-md px-1.5 py-0.5 text-xs opacity-75 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-white"
      >
        Dismiss
      </button>
    </div>
  )
}
```

<TwPreview demo="modal-toast" lang="en" caption="Interactive Live Result: Modal Dialog & Toast Notification" />

## 3. Debugging the #1 Pitfall: Dynamic Class Strings

The Oxide Engine scans source files **statically** (it never executes JavaScript). Never assemble utility names by splitting them inside template literals!

```tsx
// WRONG! The static scanner never sees the full token "bg-emerald-500"
const cls = `bg-${color}-500`

// RIGHT! Map values to complete static utility strings
const colorMap = {
  emerald: 'bg-emerald-500 text-white',
  amber: 'bg-amber-500 text-slate-950',
  rose: 'bg-rose-500 text-white'
} as const

const cls = colorMap[color]
```

If class names genuinely come from a CMS or database (never appearing literally in code), safelist them explicitly in `src/index.css` via **`@source inline(...)`**:

```css
@import "tailwindcss";
@source inline("bg-{emerald,amber,rose}-500");
```

## 4. Automatic Class Sorting with `prettier-plugin-tailwindcss`

Keep class ordering uniform across your team (layout -> spacing -> typography -> colors -> states) using the official Prettier plugin:

```bash
npm install -D prettier prettier-plugin-tailwindcss
```

Add `.prettierrc`:

```json
{
  "plugins": ["prettier-plugin-tailwindcss"],
  "tailwindStylesheet": "./src/index.css",
  "tailwindFunctions": ["cn", "clsx"]
}
```

`tailwindStylesheet` points Prettier to your Tailwind CSS v4 entry stylesheet, and `tailwindFunctions: ["cn"]` automatically sorts classes passed to your `cn(...)` helper!

## 5. Accessibility & Production Build Checklist

- **Screen Reader Labels (`sr-only`)**: always include hidden text on icon-only buttons.
- **Keyboard Focus (`focus-visible:outline-2`)**: test navigating the entire dashboard and modal using `Tab` + `Escape`.
- **Reduced Motion**: apply `motion-reduce:transition-none` on larger transitions.
- **Color Contrast**: check WCAG AA contrast (`4.5:1` normal text, `3:1` large text) in both Light and Dark Modes.
- **Inspect Production Bundle**: run `npm run build` and check `dist/assets/*.css` (thanks to Oxide on-demand generation + Lightning CSS minification, a complete SaaS dashboard typically ships only **6-15 KB gzipped CSS**!).

## Official Documentation References

- [Detecting Classes in Source Files (`@source inline`)](https://tailwindcss.com/docs/detecting-classes-in-source-files)
- [Automatic Class Sorting with Prettier (`prettier-plugin-tailwindcss`)](https://github.com/tailwindlabs/prettier-plugin-tailwindcss)
- [Screen Readers (`sr-only`)](https://tailwindcss.com/docs/display#screen-reader-only)

## Challenges

### Challenge 1: Fix This Broken Dynamic StatusDot Component

Rewrite the component below so Tailwind CSS v4 always generates every dot color:

```tsx
export function StatusDot({ color }: { color: 'green' | 'red' | 'yellow' }) {
  return <span className={`inline-block size-2.5 rounded-full bg-${color}-500`} />
}
```

<details>
<summary>Show solution</summary>

```tsx
const dotColors = {
  green: 'bg-emerald-500',
  red: 'bg-rose-500',
  yellow: 'bg-amber-500'
} as const

export function StatusDot({ color }: { color: keyof typeof dotColors }) {
  return <span className={`inline-block size-2.5 rounded-full ${dotColors[color]}`} />
}
```

</details>

### Challenge 2: Wire an Export CSV Confirmation Modal into `DashboardPage`

Connect `Modal` and `Toast` to the `Export CSV` button in `DashboardPage` so clicking opens confirmation, and confirming shows the toast `"CSV report downloaded"`.

<details>
<summary>Show solution</summary>

```tsx
const [exportModalOpen, setExportModalOpen] = useState(false)
const [toastMsg, setToastMsg] = useState<string | null>(null)

function handleConfirmExport() {
  setExportModalOpen(false)
  setToastMsg('CSV report downloaded')
}

// Inside JSX:
<Modal
  open={exportModalOpen}
  title="Export Transactions CSV"
  description="Download all currently visible transactions as a CSV file?"
  onClose={() => setExportModalOpen(false)}
>
  <div className="flex justify-end gap-2">
    <Button variant="secondary" onClick={() => setExportModalOpen(false)}>Cancel</Button>
    <Button onClick={handleConfirmExport}>Download Now</Button>
  </div>
</Modal>

{toastMsg && <Toast message={toastMsg} onDismiss={() => setToastMsg(null)} />}
```

</details>

## Summary

- Combining `starting:`, `backdrop-blur-xs`, `sr-only`, and `Escape` handling yields smooth, accessible **Modal** and **Toast** components.
- Always write full static Tailwind class names (use lookup objects instead of split template literals) or safelist CMS values with `@source inline(...)`.
- Standardize formatting with **`prettier-plugin-tailwindcss`**, verify accessibility, and audit your production CSS via `npm run build`.
