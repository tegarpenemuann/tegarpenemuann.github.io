---
title: "CSS-First Design Systems: @theme, CSS Variables, @custom-variant, and Dark Mode"
---

# CSS-First Design Systems: `@theme`, CSS Variables, `@custom-variant`, and Dark Mode

This is the heart of **Tailwind CSS v4**: all design system tokens (brand colors, fonts, radii, animations, breakpoints) live directly in CSS via **`@theme`**, automatically generating both utility classes **and** runtime CSS Custom Properties (`var(--color-brand)`)!

## 1. Defining Design System Tokens with `@theme`

Add an `@theme` block right below `@import "tailwindcss";` in `src/index.css`:

```css
@import "tailwindcss";

@theme {
  /* Custom brand colors -> generates bg-brand-500, text-brand-600, ring-brand-500, etc. */
  --color-brand-500: oklch(0.60 0.21 264);
  --color-brand-600: oklch(0.52 0.22 264);
  --color-brand-700: oklch(0.45 0.20 264);

  /* Custom font families -> generates font-sans and font-display */
  --font-sans: "Inter", ui-sans-serif, system-ui, sans-serif;
  --font-display: "Plus Jakarta Sans", "Inter", sans-serif;

  /* Extra breakpoint -> generates 3xl:... */
  --breakpoint-3xl: 112rem;

  /* Custom animation -> generates animate-fade-in */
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

Key `@theme` namespaces:
- `--color-*` -> `bg-*`, `text-*`, `border-*`, `fill-*`, `ring-*`
- `--font-*` -> `font-*`
- `--text-*` -> `text-*` (font sizes)
- `--radius-*` -> `rounded-*`
- `--shadow-*` -> `shadow-*`
- `--breakpoint-*` -> responsive prefixes (`sm:`, `3xl:`)
- `--animate-*` -> `animate-*`

> **Resetting defaults**: to restrict a team strictly to your brand palette, put `--color-*: initial;` as the first line inside `@theme` before declaring custom brand colors!

## 2. Semantic Design Tokens + Class-Based Dark Mode with `@custom-variant`

By default, Tailwind v4's `dark:` variant follows OS `prefers-color-scheme: dark`. When your app offers a **Light/Dark Mode toggle button** (toggling `.dark` on `<html>`), add **one `@custom-variant` line** to `src/index.css`!

To avoid repeating `bg-white dark:bg-slate-900` across hundreds of components, pair **Semantic Tokens** (`--surface`, `--ink`, `--line`) with **`@theme inline`**:

```css
@import "tailwindcss";

/* Enable dark: via the .dark class on html or any ancestor */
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

/* @theme inline binds Tailwind utilities directly to the runtime CSS variables above! */
@theme inline {
  --color-surface: var(--surface);
  --color-card: var(--surface-card);
  --color-ink: var(--ink);
  --color-muted: var(--ink-muted);
  --color-line: var(--line);
}
```

Now your JSX stays super clean:

```tsx
<div className="rounded-2xl border border-line bg-card p-6 text-ink">
  <h3 className="font-semibold">Automatic Light & Dark Adaptation!</h3>
  <p className="mt-1 text-sm text-muted">
    Toggling .dark on html updates every surface, text, and border color instantly.
  </p>
</div>
```

<TwPreview demo="theme-dark-mode" lang="en" caption="Interactive Live Result: Semantic Tokens & Dark Mode Toggle" />

## 3. Dark Mode Toggle Hook in ReactTS (`src/hooks/useTheme.ts`)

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

## Official Documentation References

- [Theme Variables (`@theme` & `@theme inline`)](https://tailwindcss.com/docs/theme)
- [Dark Mode with `@custom-variant`](https://tailwindcss.com/docs/dark-mode)

## Challenges

### Challenge 1: Add Custom Accent Tokens and Use Them in a v4 Gradient

Declare `--color-accent-500: oklch(0.68 0.19 162);` and `--color-accent-600: oklch(0.58 0.18 162);` inside `@theme`, then style a gradient button with `bg-linear-to-r from-accent-500 to-accent-600`.

<details>
<summary>Show solution</summary>

In `src/index.css`:

```css
@theme {
  --color-accent-500: oklch(0.68 0.19 162);
  --color-accent-600: oklch(0.58 0.18 162);
}
```

In your React component:

```tsx
<button
  type="button"
  className="rounded-xl bg-linear-to-r from-accent-500 to-accent-600 px-4 py-2 text-sm font-semibold text-white"
>
  Upgrade Now
</button>
```

</details>

### Challenge 2: Why Use `@theme inline` When Referencing `var(--surface)`?

What is the difference between placing `--color-surface: var(--surface);` inside `@theme inline` versus plain `@theme`?

<details>
<summary>Show solution</summary>

Inside plain `@theme`, Tailwind emits `--color-surface: var(--surface)` on `:root`, where CSS variable resolution can lock in the `:root` value even when `.dark` overrides `--surface` on a subtree. With **`@theme inline`**, Tailwind inlines `var(--surface)` **directly** into the utility rule (`background-color: var(--surface)`), guaranteeing dynamic theme switching!

</details>

## Summary

- **`@theme`** provides one CSS source of truth for colors, fonts, breakpoints, and keyframe animations.
- **`@custom-variant dark (&:where(.dark, .dark *));`** enables class-based Dark Mode toggles in Tailwind CSS v4.
- Pairing `:root` / `.dark` variables with **`@theme inline`** produces clean semantic utilities (`bg-card`, `text-ink`, `border-line`) with zero repetition.

Next: [Custom Utilities (`@utility`), `@variant`, `@layer`, and Reusable Component Patterns (`clsx` + `tailwind-merge`)](/en/blog/tailwind4-dasar-09-utility-kustom-layer-komponen).
