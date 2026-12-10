---
title: "Mastering CSS Grid, Bento Grids, Subgrid, and Built-in Container Queries"
---

# Mastering CSS Grid, Bento Grids, Subgrid, and Built-in Container Queries

While Flexbox excels at 1-dimensional flow (row **or** column), **CSS Grid** rules **2-dimensional** layouts (rows **and** columns together): photo galleries, KPI dashboards, Apple-style **Bento Grids**, and **Subgrid** so card headings and buttons line up across columns! On top of that, Tailwind CSS v4 ships **Built-in Container Queries (`@container`)** with zero extra plugins.

## 1. Interactive Playground: CSS Grid, Bento Span, & Container Queries

Switch `grid-cols-*`, toggle `Bento: col-span-2`, and drag the `@container/card` width slider below to watch the layout adapt live:

<TwPreview demo="grid-lab" lang="en" caption="Live Playground: Exploring CSS Grid, Bento Span, & Container Queries (@container/card)" />

## 2. Essential CSS Grid Tricks to Master

### Trick A: Mobile-First Responsive Grid (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`)

```tsx
<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
  <div className="rounded-xl border border-slate-200 bg-white p-5">KPI 1</div>
  <div className="rounded-xl border border-slate-200 bg-white p-5">KPI 2</div>
  <div className="rounded-xl border border-slate-200 bg-white p-5">KPI 3</div>
  <div className="rounded-xl border border-slate-200 bg-white p-5">KPI 4</div>
</div>
```

### Trick B: Auto-Fit Grid with Zero Media Queries!

Want a grid that automatically fits as many columns as possible while keeping every card at least `240px` wide? Use `auto-fit`:

```tsx
<div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-5">
  {/* Automatically adapts to 1, 2, 3, or 4 columns based on available space */}
</div>
```

### Trick C: Asymmetric Bento Grids (`col-span-*`, `row-span-*`, `grid-flow-dense`)

Modern landing pages and analytics views love **Bento Grids**: one hero tile spans 2 columns and 2 rows while compact metric tiles pack snugly around it!

```tsx
<div className="grid grid-cols-1 gap-4 md:grid-cols-4 md:auto-rows-[160px] grid-flow-dense">
  {/* Hero tile: 2 columns x 2 rows */}
  <div className="rounded-2xl bg-linear-135 from-indigo-600 to-violet-700 p-6 text-white md:col-span-2 md:row-span-2">
    <h3 className="text-xl font-bold">Real-Time Analytics</h3>
    <p className="mt-2 text-sm text-white/80">Monitor business performance in a single view.</p>
  </div>
  <div className="rounded-2xl border border-slate-200 bg-white p-5 md:col-span-2">Traffic Chart</div>
  <div className="rounded-2xl border border-slate-200 bg-white p-5">99.98% Uptime</div>
  <div className="rounded-2xl border border-slate-200 bg-white p-5">12 ms Latency</div>
</div>
```

### Trick D: Align Uneven Card Content Across Columns with `subgrid`

Ever seen 3 cards side-by-side where Card 1 has a 1-line title and Card 2 wraps to 2 lines, throwing off every row below? With **`grid-rows-subgrid row-span-3`**, every child track aligns horizontally across all cards!

```tsx
<div className="grid grid-cols-1 gap-6 md:grid-cols-3">
  {cards.map((card) => (
    <article
      key={card.title}
      className="grid grid-rows-subgrid row-span-3 gap-2 rounded-2xl border border-slate-200 bg-white p-5"
    >
      <h3 className="text-base font-bold text-slate-900">{card.title}</h3>
      <p className="text-sm text-slate-500">{card.desc}</p>
      <button type="button" className="self-end rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">
        Learn More
      </button>
    </article>
  ))}
</div>
```

### Trick E: One-Line Perfect Centering (`grid place-items-center`)

Even shorter than `flex items-center justify-center`: just write **`grid place-items-center`**!

## 3. Built-in Container Queries (`@container`) in Tailwind CSS v4

Media queries (`md:`, `lg:`) respond to the **browser viewport**, while **Container Queries** respond to the **component's own parent width**!

1. Mark the wrapper with `@container` (or named `@container/card`).
2. Style children with `@xs:`, `@sm:`, `@md:`, `@lg:` (or `@md/card:`) plus `@max-sm:` for maximum container width:

```tsx
export function ProductCard() {
  return (
    <div className="@container/card rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-col gap-4 @md/card:flex-row @md/card:items-center">
        <div className="aspect-video w-full rounded-xl bg-indigo-100 @md/card:size-28 @md/card:shrink-0" />
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="truncate text-base font-semibold text-slate-900">
            75% Mechanical Keyboard
          </h3>
          <p className="line-clamp-2 text-sm text-slate-500 @max-xs/card:hidden">
            Hot-swappable tactile switches inside a CNC aluminum frame.
          </p>
          <p className="pt-1 text-base font-bold text-indigo-600 tabular-nums">$129.00</p>
        </div>
      </div>
    </div>
  )
}
```

## Official Documentation References

- [Grid Template Columns, Span, & Subgrid](https://tailwindcss.com/docs/grid-template-columns)
- [Container Queries in Tailwind CSS v4](https://tailwindcss.com/docs/responsive-design#container-queries)

## Challenges

### Challenge 1: 12-Column Editorial Layout (8-Column Content + 4-Column Sidebar)

Create a blog layout using `grid grid-cols-1 gap-8 lg:grid-cols-12` where the main article takes `lg:col-span-8` and the sidebar takes `lg:col-span-4`.

<details>
<summary>Show solution</summary>

```tsx
<div className="mx-auto max-w-6xl grid grid-cols-1 gap-8 p-6 lg:grid-cols-12">
  <article className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6">
    Main Article Content
  </article>
  <aside className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-6">
    Table of Contents & Related Posts
  </aside>
</div>
```

</details>

### Challenge 2: Hide a Description Inside Narrow Containers Using `@max-sm:`

How do you automatically hide a card's description paragraph whenever its container is narrower than `@sm` (`24rem`)?

<details>
<summary>Show solution</summary>

```tsx
<div className="@container rounded-xl border border-slate-200 p-4">
  <h3 className="font-semibold">Card Title</h3>
  <p className="mt-1 text-sm text-slate-500 @max-sm:hidden">
    This description hides automatically when its container is narrower than 24rem.
  </p>
</div>
```

</details>

## Summary

- Use CSS Grid for 2D layouts: `grid-cols-*`, `col-span-*` / `row-span-*` (Bento Grid), `auto-fit`, `grid-rows-subgrid`, and `grid place-items-center`.
- **Container Queries (`@container`, `@md/card:`, `@max-sm:`)** let the exact same component adapt cleanly in both narrow sidebars and wide main columns.

Next: [Mastering Positioning (`relative`, `absolute`, `fixed`, `sticky`), Z-Index, and Overlays](/en/blog/tailwind4-dasar-05-ngulik-positioning-sticky-zindex).
