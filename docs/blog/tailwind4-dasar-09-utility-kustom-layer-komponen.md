---
title: "Custom Utilities (@utility), @variant, @layer, dan Pola Komponen Reusable (clsx + tailwind-merge)"
---

# Custom Utilities (`@utility`), `@variant`, `@layer`, dan Pola Komponen Reusable (`clsx` + `tailwind-merge`)

Saat proyek tumbuh menjadi puluhan halaman, kamu pasti butuh dua hal: membuat utility kustom yang ikut mendukung semua variant (`hover:`, `md:`, `dark:`), dan membangun komponen React reusable (`Button`, `Badge`, `Card`) yang prop `className`-nya bisa di-override dengan aman tanpa konflik class Tailwind!

## 1. Membuat Custom Utility di v4 dengan `@utility`

Di **Tailwind CSS v4**, kamu bisa membuat utility kustom langsung di file CSS memakai direktif **`@utility`**, dan utility buatanmu otomatis mendukung seluruh variant seperti `hover:`, `md:`, `dark:`, dan `focus:`!

```css
@import "tailwindcss";

/* Utility statis: scrollbar-none -> mendukung md:scrollbar-none, hover:scrollbar-none */
@utility scrollbar-none {
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
}

/* Utility fungsional (terima argumen dinamis seperti tab-2, tab-4, tab-[3]) */
@utility tab-* {
  tab-size: --value(integer);
}
```

## 2. `@layer base`, `@layer components`, dan Kapan Menghindari `@apply`

- **`@layer base`**: tempat yang tepat untuk default global elemen HTML (`body`, `h1`, `a`) agar tetap mudah ditimpa oleh utility class.
- **Hindari berlebihan memakai `@apply`**: di React/Vue/Svelte, cara terbaik untuk reuse UI adalah **komponen** (`<Button variant="primary" />`), bukan menyalin puluhan utility ke class CSS `.btn-primary` dengan `@apply`! Gunakan `@apply` hanya jika terintegrasi dengan HTML statis / Markdown yang tidak bisa memakai komponen.

```css
@layer base {
  body {
    @apply bg-surface text-ink antialiased;
  }
}
```

## 3. Helper `cn()` dengan `clsx` + `tailwind-merge` (Wajib untuk UI Kit ReactTS!)

Bayangkan komponen `<Button className="px-8 bg-emerald-600" />` sudah memiliki default `px-4 bg-brand-600`. Jika kamu hanya menggabungkan string biasa (`"px-4 bg-brand-600 px-8 bg-emerald-600"`), urutan class di stylesheet (bukan urutan di string HTML!) yang menentukan pemenang, sehingga override bisa gagal!

Solusi standar industri (dipakai juga oleh shadcn/ui): gabungkan **`clsx`** (kondisional) + **`tailwind-merge`** (versi terbaru yang mendukung penuh Tailwind CSS v4).

Pasang kedua paket:

```bash
npm install clsx tailwind-merge
```

Buat `src/lib/cn.ts`:

```ts
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```

## 4. Membangun Komponen `Button` dan `Badge` Reusable (`src/components/ui/Button.tsx`)

```tsx
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md' | 'lg'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-600 text-white shadow-xs hover:bg-brand-700 focus-visible:outline-brand-500',
  secondary:
    'border border-line bg-card text-ink shadow-2xs hover:bg-surface focus-visible:outline-brand-500',
  ghost:
    'text-muted hover:bg-surface hover:text-ink focus-visible:outline-brand-500',
  danger:
    'bg-rose-600 text-white shadow-xs hover:bg-rose-700 focus-visible:outline-rose-500'
}

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'h-8 rounded-lg px-3 text-xs',
  md: 'h-10 rounded-xl px-4 text-sm',
  lg: 'h-11 rounded-xl px-5 text-sm'
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-semibold transition cursor-pointer disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2',
        variantStyles[variant],
        sizeStyles[size],
        className
      )}
      {...props}
    />
  )
}
```

Sekarang saat pemanggil menulis `<Button variant="primary" className="w-full px-6" />`, `tailwind-merge` otomatis menghapus `px-4` lama dan menggantinya bersih dengan `px-6`!

<TwPreview demo="ui-kit" caption="Preview Hasil Interaktif: Button & Badge Variants dengan cn()" />

## Referensi Dokumentasi Resmi

- [Adding Custom Styles (`@utility`, `@layer`, `@variant`)](https://tailwindcss.com/docs/adding-custom-styles)
- [`tailwind-merge` Documentation](https://github.com/dcastil/tailwind-merge)

## Challenge

### Challenge 1: Buat Custom Utility `glass` untuk Efek Glassmorphism

Tulis direktif `@utility glass` di `src/index.css` yang menerapkan latar semi-transparan, `backdrop-filter: blur(12px)`, dan border halus sehingga bisa dipakai sebagai `glass dark:glass`.

<details>
<summary>Lihat solusi</summary>

```css
@utility glass {
  background-color: color-mix(in oklab, var(--surface-card) 75%, transparent);
  backdrop-filter: blur(12px);
  border: 1px solid color-mix(in oklab, var(--line) 70%, transparent);
}
```

</details>

### Challenge 2: Buat Komponen `Badge` Reusable dengan 3 Varian Status

Buat `src/components/ui/Badge.tsx` dengan varian `success`, `warning`, dan `neutral` menggunakan helper `cn()`.

<details>
<summary>Lihat solusi</summary>

```tsx
import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

type BadgeVariant = 'success' | 'warning' | 'neutral'

const badgeVariants: Record<BadgeVariant, string> = {
  success: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-emerald-500/30',
  warning: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-amber-500/30',
  neutral: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 ring-slate-500/25'
}

export function Badge({
  variant = 'neutral',
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        badgeVariants[variant],
        className
      )}
      {...props}
    />
  )
}
```

</details>

## Ringkasan

- **`@utility`** membuat utility kustom yang otomatis kompatibel dengan seluruh variant Tailwind v4 (`hover:`, `md:`, `dark:`).
- Lebih baik mengekstrak **komponen React** daripada menumpuk `@apply` di CSS.
- Kombinasi **`clsx` + `tailwind-merge`** dalam helper `cn()` memastikan prop `className` dapat menimpa default styling komponen secara prediktif.

Lanjut ke [Ngulik Form Modern: Input Ikon, Floating Label, Toggle Switch, File Input, dan Validasi CSS](/blog/tailwind4-dasar-10-ngulik-form-input-switch-validasi).
