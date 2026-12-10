---
title: "Getting Started with Tailwind CSS v4: Oxide Engine, CSS-First, and Vite Setup"
---

# Getting Started with Tailwind CSS v4: Oxide Engine, CSS-First, and Vite Setup

**Tailwind CSS v4** is a modern utility-first CSS framework powered by the Rust **Oxide Engine** and **Lightning CSS** with a clean **CSS-first** workflow: one `@import "tailwindcss";` line, native `@theme` tokens directly in CSS, automatic template discovery, and near-instant builds. In this 12-part hands-on series, we learn by doing from Vite setup and deep layout labs all the way to building a **Responsive SaaS Analytics Dashboard** with a Design System, Dark Mode, and interactive UI components.

## Why Learn Tailwind CSS v4?

- **Minimal setup, instant rebuilds**: one Vite plugin (`@tailwindcss/vite`) and one `@import "tailwindcss";` line get you coding in seconds.
- **CSS-First architecture**: declare brand colors, fonts, and breakpoints directly in CSS with `@theme`, automatically generating utilities and CSS variables.
- **Modern CSS built in**: **OKLCH** color palette, dynamic spacing, **Container Queries (`@container`)**, `has-*`, `starting:`, and 3D Transforms work out of the box with zero extra plugins.
- **Automatic class detection**: Tailwind scans your source files automatically and compiles only the classes you actually use.

## Setting Up Tailwind CSS v4 with Vite + ReactTS

The official and fastest v4 setup for Vite uses **`@tailwindcss/vite`** (no `postcss.config.js` or `autoprefixer` needed!).

1. Create a Vite React + TypeScript app (or use an existing project):

```bash
npm create vite@latest tailwind4-saas -- --template react-ts
cd tailwind4-saas
npm install
```

2. Install `tailwindcss` and `@tailwindcss/vite`:

```bash
npm install tailwindcss @tailwindcss/vite
```

3. Register the plugin in `vite.config.ts`:

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()]
})
```

4. Open `src/index.css`, clear its contents, and write just one line:

```css
@import "tailwindcss";
```

5. Start the dev server:

```bash
npm run dev
```

> **Other frameworks**: for Next.js or PostCSS-based bundlers, install `@tailwindcss/postcss` and register `"@tailwindcss/postcss": {}` in `postcss.config.mjs`. For standalone builds without a bundler, use `@tailwindcss/cli`.

## Testing Your First Utility-First Component

Edit `src/App.tsx` to verify Tailwind CSS v4 is active:

```tsx
export default function App() {
  return (
    <main className="min-h-dvh bg-slate-950 text-slate-100 grid place-items-center p-6">
      <section className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-xl">
        <span className="inline-flex items-center rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300 ring-1 ring-inset ring-indigo-500/30">
          Tailwind CSS v4
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">
          Hello from the Oxide Engine!
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          One-line CSS setup, automatic class detection, and instant rebuilds in milliseconds.
        </p>
        <button
          type="button"
          className="mt-6 w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
        >
          Start Learning
        </button>
      </section>
    </main>
  )
}
```

<TwPreview demo="oxide-card" lang="en" caption="Live Result: First Card Styled with Tailwind CSS v4" />

## Automatic Content Detection & `@source`

In v4, Tailwind automatically scans your project while ignoring `.gitignore`, `node_modules`, and binary assets (images/fonts). If an external UI library inside `node_modules` ships Tailwind classes, add one `@source` line to `src/index.css`:

```css
@import "tailwindcss";
@source "../node_modules/@my-org/ui-kit";
```

## Official Documentation References

- [Tailwind CSS v4 Installation (Vite)](https://tailwindcss.com/docs/installation/using-vite)
- [Tailwind CSS v4.0 Official Release Notes](https://tailwindcss.com/blog/tailwindcss-v4)
- [Detecting Classes in Source Files (`@source`)](https://tailwindcss.com/docs/detecting-classes-in-source-files)

## Challenges

### Challenge 1: Verify Zero-Config Live Rebuilds

Run `npm run dev`, change `bg-indigo-600` on the button to `bg-emerald-600` and `hover:bg-emerald-500`, and inspect DevTools to confirm the stylesheet only includes utilities actually present in your source files.

<details>
<summary>Show solution</summary>

```tsx
<button
  type="button"
  className="mt-6 w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
>
  Start Learning
</button>
```

Tailwind CSS v4 compiles CSS strictly on-demand: only utilities referenced in your templates make it into the generated bundle.

</details>

### Challenge 2: Why Doesn't Tailwind v4 Need `autoprefixer` Anymore?

Explain which built-in component inside Tailwind CSS v4 replaces `postcss-import` and `autoprefixer`.

<details>
<summary>Show solution</summary>

Tailwind CSS v4 embeds **Lightning CSS** directly into its engine, handling `@import` bundling, CSS nesting, vendor prefixing, and modern CSS syntax transforms (including OKLCH fallbacks) automatically without extra PostCSS plugins.

</details>

## Summary

- Tailwind CSS v4 combines the **Oxide Engine** and **Lightning CSS** for ultra-fast CSS-first builds.
- Install `tailwindcss` + `@tailwindcss/vite` and add `@import "tailwindcss";` to `src/index.css`.
- Class discovery is automatic and extensible to external packages via `@source`.

Next: [Deep Dive into Box Model, Dynamic Spacing, Sizing, Aspect Ratio, and Overflow](/en/blog/tailwind4-dasar-02-ngulik-box-model-spacing-sizing).
