---
title: "Design System CSS-First: @theme, CSS Variables, @custom-variant, dan Dark Mode"
---

# Design System CSS-First: `@theme`, CSS Variables, `@custom-variant`, dan Dark Mode

Inilah jantung arsitektur **Tailwind CSS v4**: seluruh token design system (warna brand, font, radius, animasi, breakpoint) ditulis langsung di file CSS memakai **`@theme`**, otomatis menghasilkan utility class **sekaligus** CSS Custom Properties (`var(--color-brand)`) yang bisa diakses di runtime!

## 1. Mendefinisikan Token Design System dengan `@theme`

Tambahkan blok `@theme` tepat di bawah `@import "tailwindcss";` di `src/index.css`:

```css
@import "tailwindcss";

@theme {
  /* Warna brand custom -> menghasilkan bg-brand-500, text-brand-600, ring-brand-500, dll. */
  --color-brand-500: oklch(0.60 0.21 264);
  --color-brand-600: oklch(0.52 0.22 264);
  --color-brand-700: oklch(0.45 0.20 264);

  /* Font kustom -> menghasilkan font-sans dan font-display */
  --font-sans: "Inter", ui-sans-serif, system-ui, sans-serif;
  --font-display: "Plus Jakarta Sans", "Inter", sans-serif;

  /* Breakpoint tambahan -> menghasilkan 3xl:... */
  --breakpoint-3xl: 112rem;

  /* Animasi kustom -> menghasilkan animate-fade-in */
  --animate-fade-in: fade-in 0.25s ease-out both;

  @keyframes fade-in {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
}
```

Namespace penting di dalam `@theme`:
- `--color-*` -> `bg-*`, `text-*`, `border-*`, `fill-*`, `ring-*`
- `--font-*` -> `font-*`
- `--text-*` -> `text-*` (ukuran font)
- `--radius-*` -> `rounded-*`
- `--shadow-*` -> `shadow-*`
- `--breakpoint-*` -> prefix responsif (`sm:`, `3xl:`)
- `--animate-*` -> `animate-*`

> **Menghapus palet bawaan**: jika ingin mengunci tim agar **hanya** memakai warna design system sendiri, tulis `--color-*: initial;` di baris pertama `@theme` sebelum mendaftarkan warna brand!

## 2. Semantic Design Tokens + Dark Mode Toggle dengan `@custom-variant`

Secara default, variant `dark:` di Tailwind v4 mengikuti `prefers-color-scheme: dark` dari sistem operasi. Jika aplikasi kamu punya **tombol toggle Light/Dark Mode** (memakai class `.dark` di elemen `<html>`), cukup tambahkan **satu baris `@custom-variant`** di `src/index.css`!

Dan untuk membuat komponen bersih tanpa mengetik `bg-white dark:bg-slate-900` berulang kali di ratusan tempat, kita gunakan **Semantic Tokens** (`--surface`, `--ink`, `--line`) bersama **`@theme inline`**:

```css
@import "tailwindcss";

/* Aktifkan dark: berdasarkan class .dark pada html/ancestor */
@custom-variant dark (&:where(.dark, .dark *));

:root {
  --surface: oklch(0.985 0.002 247);
  --surface-card: oklch(1 0 0);
  --ink: oklch(0.20 0.02 260);
  --ink-muted: oklch(0.52 0.02 260);
  --line: oklch(0.91 0.006 260);
}

.dark {
  --surface: oklch(0.14 0.015 260);
  --surface-card: oklch(0.19 0.018 260);
  --ink: oklch(0.96 0.005 260);
  --ink-muted: oklch(0.68 0.015 260);
  --line: oklch(0.28 0.018 260);
}

/* @theme inline menghubungkan utility Tailwind ke CSS variable runtime di atas! */
@theme inline {
  --color-surface: var(--surface);
  --color-card: var(--surface-card);
  --color-ink: var(--ink);
  --color-muted: var(--ink-muted);
  --color-line: var(--line);
}
```

Sekarang di JSX kamu cukup menulis:

```tsx
<div className="rounded-2xl border border-line bg-card p-6 text-ink">
  <h3 className="font-semibold">Otomatis Adaptif Light & Dark!</h3>
  <p className="mt-1 text-sm text-muted">
    Begitu class .dark ditambahkan ke html, seluruh warna berubah seketika.
  </p>
</div>
```

<TwPreview demo="theme-dark-mode" caption="Preview Hasil Interaktif: Semantic Tokens & Dark Mode Toggle" />

## 3. Hook Dark Mode Toggle di ReactTS (`src/hooks/useTheme.ts`)

```ts
import { useEffect, useState } from 'react'

type Theme = 'light' | 'dark'

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('theme') as Theme | null
    if (saved === 'light' || saved === 'dark') return saved
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
    localStorage.setItem('theme', theme)
  }, [theme])

  function toggleTheme() {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }

  return { theme, toggleTheme }
}
```

## Referensi Dokumentasi Resmi

- [Theme Variables (`@theme` & `@theme inline`)](https://tailwindcss.com/docs/theme)
- [Dark Mode with `@custom-variant`](https://tailwindcss.com/docs/dark-mode)

## Challenge

### Challenge 1: Tambah Warna Brand & Gunakan di Gradient v4

Definisikan `--color-accent-500: oklch(0.68 0.19 162);` dan `--color-accent-600: oklch(0.58 0.18 162);` di `@theme`, lalu pakai sebagai tombol gradient `bg-linear-to-r from-accent-500 to-accent-600`.

<details>
<summary>Lihat solusi</summary>

Di `src/index.css`:

```css
@theme {
  --color-accent-500: oklch(0.68 0.19 162);
  --color-accent-600: oklch(0.58 0.18 162);
}
```

Di komponen React:

```tsx
<button
  type="button"
  className="rounded-xl bg-linear-to-r from-accent-500 to-accent-600 px-4 py-2 text-sm font-semibold text-white"
>
  Upgrade Sekarang
</button>
```

</details>

### Challenge 2: Kenapa Memakai `@theme inline` Saat Merujuk `var(--surface)`?

Apa bedanya menulis `--color-surface: var(--surface);` di dalam `@theme inline` dibanding `@theme` biasa?

<details>
<summary>Lihat solusi</summary>

Jika ditulis di `@theme` biasa, Tailwind mendefinisikan `--color-surface: var(--surface)` di `:root`, sehingga saat `.dark` mengubah `--surface` pada elemen keturunan, resolusi variabel di `:root` bisa tetap memegang nilai lama. Dengan **`@theme inline`**, Tailwind menyisipkan `var(--surface)` **langsung** ke dalam utility class (`background-color: var(--surface)`), sehingga perubahan nilai `.dark` selalu bereaksi dinamis!

</details>

## Ringkasan

- **`@theme`** menjadi satu sumber kebenaran CSS untuk warna, font, breakpoint, dan keyframe animasi.
- **`@custom-variant dark (&:where(.dark, .dark *));`** mengaktifkan Dark Mode berbasis toggle class di Tailwind CSS v4.
- Memadukan CSS variables `:root` / `.dark` dengan **`@theme inline`** menciptakan semantic tokens (`bg-card`, `text-ink`, `border-line`) yang bersih dan bebas duplikasi.

Lanjut ke [Custom Utilities (`@utility`), `@variant`, `@layer`, dan Pola Komponen Reusable (`clsx` + `tailwind-merge`)](/blog/tailwind4-dasar-09-utility-kustom-layer-komponen).
