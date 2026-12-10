---
title: "Custom Utilities (@utility), @variant, @layer, and Reusable Component Patterns (clsx + tailwind-merge)"
---

# Custom Utilities (`@utility`), `@variant`, `@layer`, and Reusable Component Patterns (`clsx` + `tailwind-merge`)

As an app scales to dozens of pages, you need two superpowers: authoring custom utilities that automatically work with every variant (`hover:`, `md:`, `dark:`), and building reusable React UI components (`Button`, `Badge`, `Card`) whose `className` prop overrides default Tailwind classes cleanly without specificity bugs!

## 1. Creating Custom Utilities in v4 with `@utility`

In **Tailwind CSS v4**, you declare custom utilities directly in CSS with the **`@utility`** directive, and your custom utility automatically supports every variant like `hover:`, `md:`, `dark:`, and `focus:`!

```css
@import "tailwindcss";

/* Static utility: scrollbar-none -> supports md:scrollbar-none, hover:scrollbar-none */
@utility scrollbar-none {
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
}

/* Functional utility (accepts dynamic arguments like tab-2, tab-4, tab-[3]) */
@utility tab-* {
  tab-size: --value(integer);
}
```

## 2. `@layer base`, `@layer components`, and Avoiding `@apply` Overuse

- **`@layer base`**: ideal for clean global element defaults (`body`, `h1`, `a`) that utility classes can still override effortlessly.
- **Avoid overusing `@apply`**: in React/Vue/Svelte, reuse UI through **components** (`<Button variant="primary" />`) rather than copying dozens of utilities into `.btn-primary` via `@apply`! Reserve `@apply` for raw HTML or Markdown styling where components are unavailable.

```css
@layer base {
  body {
    @apply bg-surface text-ink antialiased;
  }
}
```

## 3. The `cn()` Helper with `clsx` + `tailwind-merge` (Essential for ReactTS UI Kits!)

Suppose `<Button className="px-8 bg-emerald-600" />` already has default classes `px-4 bg-brand-600`. Simple string concatenation (`"px-4 bg-brand-600 px-8 bg-emerald-600"`) leaves both conflicting utilities in the DOM where stylesheet order (not HTML string order!) decides the winner!

The industry-standard solution (popularized by shadcn/ui): combine **`clsx`** (conditional classes) with the latest **`tailwind-merge`** (supporting Tailwind CSS v4).

Install both packages:

```bash
npm install clsx tailwind-merge
```

Create `src/lib/cn.ts`:

```ts
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```

## 4. Building Reusable `Button` and `Badge` Components (`src/components/ui/Button.tsx`)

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

Now `<Button variant="primary" className="w-full px-6" />` cleanly removes the default `px-4` and applies `px-6` predictably every time!

<TwPreview demo="ui-kit" lang="en" caption="Interactive Live Result: Button & Badge Variants with cn()" />

## Official Documentation References

- [Adding Custom Styles (`@utility`, `@layer`, `@variant`)](https://tailwindcss.com/docs/adding-custom-styles)
- [`tailwind-merge` Documentation](https://github.com/dcastil/tailwind-merge)

## Challenges

### Challenge 1: Author a `glass` Custom Utility for Glassmorphism

Define `@utility glass` in `src/index.css` applying a translucent background, `backdrop-filter: blur(12px)`, and a subtle border so it works with variants like `glass dark:glass`.

<details>
<summary>Show solution</summary>

```css
@utility glass {
  background-color: color-mix(in oklab, var(--surface-card) 75%, transparent);
  backdrop-filter: blur(12px);
  border: 1px solid color-mix(in oklab, var(--line) 70%, transparent);
}
```

</details>

### Challenge 2: Build a Reusable `Badge` Component with 3 Status Variants

Create `src/components/ui/Badge.tsx` supporting `success`, `warning`, and `neutral` variants powered by `cn()`.

<details>
<summary>Show solution</summary>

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

## Summary

- **`@utility`** creates custom utilities that automatically work with every Tailwind v4 variant (`hover:`, `md:`, `dark:`).
- Prefer extracting **React components** over piling up `@apply` classes in CSS.
- Combining **`clsx` + `tailwind-merge`** inside `cn()` makes `className` overrides completely conflict-free.

Next: [Crafting Modern Forms: Icon Inputs, Floating Labels, Toggle Switches, File Inputs, and CSS Validation](/en/blog/tailwind4-dasar-10-ngulik-form-input-switch-validasi).
