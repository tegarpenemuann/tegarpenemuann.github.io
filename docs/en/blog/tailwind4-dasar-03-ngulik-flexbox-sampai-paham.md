---
title: "Mastering Flexbox in Depth: justify-*, items-*, flex-1, shrink-0, order, and Real-World Patterns"
---

# Mastering Flexbox in Depth: `justify-*`, `items-*`, `flex-1`, `shrink-0`, `order`, and Real-World Patterns

If there is one CSS skill used in **90% of UI components**, it is **Flexbox**. Many developers memorize `flex items-center justify-between`, yet get stuck when long text squishes an icon, when one button needs to stick to the far right, or when building a sticky full-height footer. In this chapter we dissect Flexbox until every behavior clicks!

## 1. Interactive Flexbox Playground: Test Every Combination!

Click `Direction`, `Justify`, `Align`, `flex-wrap`, and `Box 2: flex-1` below to see how each Tailwind utility moves and sizes flex items in real time:

<TwPreview demo="flexbox-lab" lang="en" caption="Live Playground: Exploring Flexbox (Direction, Justify, Align, Wrap, & flex-1)" />

## 2. Main Axis vs Cross Axis (Never Mix Them Up Again!)

Always remember two simple rules:

- In **`flex-row`** (default, horizontal):
  - **`justify-*`** controls **horizontal** alignment (left -> center -> right).
  - **`items-*`** controls **vertical** alignment (top -> center -> bottom).
- In **`flex-col`** (vertical): the axes **rotate 90 degrees**!
  - **`justify-*`** now controls **vertical** alignment.
  - **`items-*`** now controls **horizontal** alignment.

### Comparing All 6 `justify-*` Values

| Utility | Layout Behavior | Real-World Use Case |
|---|---|---|
| `justify-start` | Packed at the start | Tag list / filter chips |
| `justify-center` | Clustered in the center | Hero CTA buttons |
| `justify-end` | Packed at the right end | `Cancel` & `Save` buttons in a modal footer |
| `justify-between` | First item on the left edge, last item on the right edge | Navbar (logo left, menu right) |
| `justify-around` | Equal space around each item (half-width edges) | Simple tab bar |
| `justify-evenly` | Identical spacing everywhere including outer edges | Balanced 3-stat row |

## 3. Real-World Flexbox Tricks You Will Use Daily

### Trick A: Push a Single Item to the Far Right with `ms-auto` (or `ml-auto`)

You do not need extra wrapper `<div>` groups just to push a Logout button to the right edge!

```tsx
<nav className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3">
  <span className="font-bold text-indigo-600">Brand</span>
  <a href="#" className="text-sm text-slate-600 hover:text-slate-900">Dashboard</a>
  <a href="#" className="text-sm text-slate-600 hover:text-slate-900">Projects</a>
  {/* ms-auto pushes this button straight to the right edge! */}
  <button type="button" className="ms-auto rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">
    Sign Out
  </button>
</nav>
```

### Trick B: `flex-1` + Anti-Squish `shrink-0` + `min-w-0` for Truncation

- **`flex-1`** (`flex: 1 1 0%`): lets an element consume all remaining space evenly regardless of initial content size.
- **`shrink-0`**: **REQUIRED** on avatars, icons, and badges inside a flex row so long sibling text never squishes them!
- **`min-w-0`**: **REQUIRED** on the flex text wrapper so `truncate` (`...`) actually works!

```tsx
<div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
  <div className="size-10 shrink-0 rounded-full bg-indigo-600 grid place-items-center text-xs font-bold text-white">
    AP
  </div>
  <div className="min-w-0 flex-1">
    <p className="truncate text-sm font-semibold text-slate-900">
      Alya Putri with an Extraordinarily Long Display Name That Truncates Cleanly
    </p>
    <p className="truncate text-xs text-slate-500">alya.putri.engineering@company.co.id</p>
  </div>
  <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
    Active
  </span>
</div>
```

### Trick C: Full-Height Sticky Footer (`min-h-dvh flex flex-col`)

The footer stays pinned to the bottom even when page content is only two lines, and flows naturally below long content:

```tsx
<div className="min-h-dvh flex flex-col">
  <header className="border-b border-slate-200 p-4">Header</header>
  <main className="flex-1 p-6">Main content that pushes the footer down</main>
  <footer className="border-t border-slate-200 p-4 text-sm text-slate-500">Footer</footer>
</div>
```

### Trick D: Swap Visual Order Between Mobile and Desktop with `order-*`

```tsx
{/* Mobile: image on top (order-1), text below (order-2). Desktop: text left, image right! */}
<section className="flex flex-col gap-6 md:flex-row md:items-center">
  <div className="order-2 md:order-1 md:flex-1">
    <h2 className="text-2xl font-bold">Feature Headline</h2>
    <p className="mt-2 text-slate-600">Clear explanation of your product highlight.</p>
  </div>
  <div className="order-1 md:order-2 md:flex-1 aspect-video rounded-2xl bg-indigo-100" />
</section>
```

### Trick E: Bottom-Aligned Buttons Across Cards (`flex-col` + `mt-auto`)

When 3 pricing cards have different description lengths, make each card `flex h-full flex-col` and give the bottom CTA button `mt-auto` so every button aligns on one horizontal baseline!

```tsx
<div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5">
  <h3 className="font-semibold">Starter Plan</h3>
  <p className="mt-2 text-sm text-slate-500">Short description.</p>
  <button type="button" className="mt-auto w-full rounded-xl bg-indigo-600 py-2 text-sm font-semibold text-white">
    Choose Plan
  </button>
</div>
```

## Official Documentation References

- [Flex Direction & Flex Wrap](https://tailwindcss.com/docs/flex-direction)
- [Justify Content & Align Items](https://tailwindcss.com/docs/justify-content)
- [Flex Grow, Shrink, & Order](https://tailwindcss.com/docs/flex)

## Challenges

### Challenge 1: Fix the Broken `truncate` Bug Inside a Flex Row

In the snippet below, long text overflows the container instead of truncating with `...`. Fix the classes:

```tsx
<div className="flex items-center gap-3 w-72 border border-slate-200 p-3">
  <div className="size-8 rounded-full bg-indigo-600" />
  <div className="flex-1">
    <p className="truncate">Order notification successfully dispatched to your shipping address</p>
  </div>
</div>
```

<details>
<summary>Show solution</summary>

Add `shrink-0` to the avatar circle and **`min-w-0`** to the `flex-1` text container:

```tsx
<div className="flex items-center gap-3 w-72 border border-slate-200 p-3">
  <div className="size-8 shrink-0 rounded-full bg-indigo-600" />
  <div className="min-w-0 flex-1">
    <p className="truncate">Order notification successfully dispatched to your shipping address</p>
  </div>
</div>
```

By default, flex items have `min-width: auto` and refuse to shrink smaller than their content; `min-w-0` lets `truncate` kick in.

</details>

### Challenge 2: Build a Split Action Bar with 1 Left Button and 2 Right Buttons

Use `flex items-center gap-2` + `ms-auto` to put a `"Delete"` button on the left and `"Cancel"` + `"Save"` buttons side-by-side on the right.

<details>
<summary>Show solution</summary>

```tsx
<div className="flex items-center gap-2 border-t border-slate-200 pt-4">
  <button type="button" className="text-sm font-medium text-rose-600">Delete</button>
  <button type="button" className="ms-auto rounded-lg border border-slate-200 px-3 py-1.5 text-sm">Cancel</button>
  <button type="button" className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white">Save</button>
</div>
```

</details>

## Summary

- Master the axis flip between `flex-row` and `flex-col` so you never confuse `justify-*` and `items-*`.
- Rely on daily battle-tested patterns: `ms-auto` / `mt-auto`, `shrink-0` (anti-squish), `min-w-0` + `truncate`, `min-h-dvh flex flex-col` (sticky footer), and `order-*`.

Next: [Mastering CSS Grid, Bento Grids, Subgrid, and Built-in Container Queries](/en/blog/tailwind4-dasar-04-ngulik-css-grid-bento-container).
