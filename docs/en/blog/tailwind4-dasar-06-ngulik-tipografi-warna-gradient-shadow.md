---
title: "Deep Dive into Typography, OKLCH Colors, Gradients (linear/radial/conic), Borders, and Shadows"
---

# Deep Dive into Typography, OKLCH Colors, Gradients (`linear`/`radial`/`conic`), Borders, and Shadows

A clean layout needs sharp visual polish to truly shine. In this chapter we explore pro typography utilities, the **OKLCH** color palette, every native Tailwind CSS v4 gradient (**linear**, **radial**, **conic**, and **gradient text**), plus crafting depth with `border`, `divide`, `ring`, `shadow`, and `inset-shadow`.

## 1. Interactive Playground: OKLCH Gradients & Shadows

Click the gradient types (`linear-r`, `linear-135`, `radial`, `conic`) and shadow depths (`shadow-xs`, `shadow-md`, `shadow-xl`, `shadow-indigo-500/40`) below to preview them live:

<TwPreview demo="visual-lab" lang="en" caption="Live Playground: Exploring OKLCH Gradients & Colored Shadows" />

## 2. Pro Typography Tricks

| Visual Goal | Tailwind v4 Utility | Effect |
|---|---|---|
| Font size + line height together | `text-3xl/tight`, `text-sm/relaxed` | Compact `/` shorthand |
| Balanced headings with no orphan words | `text-balance` | Distributes words evenly across heading lines |
| Clean readable body text | `text-pretty max-w-prose` | Caps line length near ~65 characters |
| Aligned table & price figures | `tabular-nums` | Equal digit widths so `0`-`9` never jitter |
| Multi-line ellipsis clamp | `line-clamp-2` | Cleanly truncates with `...` on line 2 |
| Gradient headline text | `bg-linear-to-r from-indigo-500 to-fuchsia-500 bg-clip-text text-transparent` | Vibrant OKLCH gradient filled directly into letters! |

```tsx
<section className="max-w-xl space-y-3">
  <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
    Tailwind CSS v4
  </p>
  <h1 className="text-4xl/tight font-extrabold tracking-tight text-balance">
    Build Crisp UI Faster with{' '}
    <span className="bg-linear-to-r from-indigo-600 via-violet-600 to-fuchsia-500 bg-clip-text text-transparent">
      OKLCH Colors
    </span>
  </h1>
  <p className="text-base/relaxed text-slate-600 text-pretty">
    Every color supports inline opacity modifiers like bg-indigo-600/15 or text-slate-900/70.
  </p>
</section>
```

## 3. Exploring Native Tailwind v4 Gradients (`linear`, `radial`, `conic`)

- **Standard linear directions**: `bg-linear-to-r`, `bg-linear-to-b`, `bg-linear-to-tr`
- **Custom linear angles**: `bg-linear-45`, `bg-linear-135`, `-bg-linear-60`
- **Radial glow backdrop**: `bg-radial-[at_25%_25%] from-indigo-500/30 via-transparent to-transparent`
- **Conic ring / loading halo**: `bg-conic from-indigo-600 via-sky-400 to-indigo-600`

### Sleek Gradient Border Card (`p-[1.5px]` Wrapper Trick)

```tsx
<div className="max-w-sm rounded-2xl bg-linear-135 from-indigo-500 via-purple-500 to-pink-500 p-[1.5px]">
  <div className="rounded-[calc(1rem-1.5px)] bg-white p-6">
    <h3 className="font-semibold text-slate-900">Gradient Border Card</h3>
    <p className="mt-1 text-sm text-slate-500">
      The outer wrapper acts as a razor-sharp 1.5px gradient border!
    </p>
  </div>
</div>
```

## 4. Exploring Borders, Dividers, Rings, and Shadows

- **Explicit border colors**: `border` uses `currentColor` by default, so always pair it with an explicit color such as `border border-slate-200` (or per-side accents like `border-l-4 border-l-indigo-600`).
- **List dividers without `last:border-none`**: simply put **`divide-y divide-slate-200`** on the parent list!
- **Rings & offsets**: `ring-2 ring-indigo-500 ring-offset-2` shines for selected avatars and active states.
- **Shadows & colored shadows**: `shadow-2xs`, `shadow-xs`, `shadow-sm`, `shadow-md`, `shadow-lg`, `shadow-xl` + **`shadow-indigo-500/30`** for softly glowing CTA buttons!
- **Inset shadow & inset ring**: `inset-shadow-xs` and `inset-ring inset-ring-white/20` add subtle tactile depth.

## Official Documentation References

- [Tailwind CSS Colors (OKLCH)](https://tailwindcss.com/docs/colors)
- [Background Gradients (`bg-linear-*`, `bg-radial`, `bg-conic`)](https://tailwindcss.com/docs/background-image)
- [Box Shadow & Inset Shadow](https://tailwindcss.com/docs/box-shadow)
- [Divide Width & Ring Width](https://tailwindcss.com/docs/divide-width)

## Challenges

### Challenge 1: Build an Info Callout Alert with a Left Accent Bar (`border-l-4`)

Create an info callout with `bg-sky-50`, `text-sky-900`, subtle `border border-sky-200`, and a thick left accent `border-l-4 border-l-sky-500`.

<details>
<summary>Show solution</summary>

```tsx
<div className="rounded-xl border border-sky-200 border-l-4 border-l-sky-500 bg-sky-50 p-4 text-sky-900">
  <p className="text-sm font-semibold">Performance Tip</p>
  <p className="mt-1 text-sm text-sky-800/80">
    Apply tabular-nums on numeric columns so every currency figure lines up cleanly.
  </p>
</div>
```

</details>

### Challenge 2: Build a CTA Button with Colored Shadow + Inset Highlight

Create a `"Start Free"` button using `bg-linear-to-r from-indigo-600 to-violet-600`, colored glow `shadow-lg shadow-indigo-600/30`, and top highlight `inset-ring inset-ring-white/25`.

<details>
<summary>Show solution</summary>

```tsx
<button
  type="button"
  className="rounded-xl bg-linear-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/30 inset-ring inset-ring-white/25 transition hover:brightness-110"
>
  Start Free
</button>
```

</details>

## Summary

- Combine `text-balance`, `line-clamp-*`, `tabular-nums`, and gradient text (`bg-clip-text text-transparent`) for polished typography.
- Use OKLCH gradients (`bg-linear-*`, `bg-radial`, `bg-conic`), `divide-y`, `ring-offset-*`, colored shadows (`shadow-indigo-500/30`), and `inset-ring` to elevate visual depth.

Next: [Interactivity, State Variants, `has-*`, `group`/`peer`, Transitions, and 3D Transforms](/en/blog/tailwind4-dasar-07-interaktivitas-state-animasi).
