---
title: "Deep Dive into Box Model, Dynamic Spacing, Sizing, Aspect Ratio, and Overflow"
---

# Deep Dive into Box Model, Dynamic Spacing, Sizing, Aspect Ratio, and Overflow

Before jumping into Flexbox and CSS Grid, the secret behind clean layouts that never overflow or break is mastering the **Box Model, Spacing, Sizing, and Overflow**. In this part we explore hands-on techniques you can apply immediately in Tailwind CSS v4.

## 1. Interactive Playground: Experiment with `p-*`, `gap-*`, and `rounded-*`

Click the buttons below to see how `p-*`, `gap-*`, and `rounded-*` change spacing and visual rhythm in real time:

<TwPreview demo="boxmodel-lab" lang="en" caption="Live Playground: Exploring Padding, Gap, and Border Radius" />

## 2. Dynamic Spacing Scale in Tailwind CSS v4

Every spacing utility (`p-*`, `m-*`, `gap-*`, `space-y-*`, `w-*`, `h-*`) is computed dynamically from `--spacing` (`0.25rem` = `4px`):

- **Side-specific padding**: `p-4` (all sides), `px-6` (left & right), `py-3` (top & bottom), `pt-8` (top), `ps-4` / `pe-4` (logical start/end for automatic RTL support!).
- **Any multiple of 4px works out of the box**: `p-7` (`28px`), `mt-13` (`52px`), and `gap-15` (`60px`) are all immediately valid!
- **Negative margins (`-m-*`, `-mt-*`, `-space-x-*`)**: super handy for **overlapping avatar stacks** or pulling an avatar upward over a hero banner!

```tsx
{/* Trick 1: Overlapping Avatar Stack using -space-x-3 + ring-2 ring-white */}
<div className="flex items-center -space-x-3">
  <div className="size-10 rounded-full bg-indigo-600 ring-2 ring-white grid place-items-center text-xs font-bold text-white">AP</div>
  <div className="size-10 rounded-full bg-emerald-600 ring-2 ring-white grid place-items-center text-xs font-bold text-white">BS</div>
  <div className="size-10 rounded-full bg-amber-500 ring-2 ring-white grid place-items-center text-xs font-bold text-white">CD</div>
  <div className="size-10 rounded-full bg-slate-200 ring-2 ring-white grid place-items-center text-xs font-semibold text-slate-700">+9</div>
</div>
```

## 3. Exploring Sizing: `w-*`, `size-*`, `min-h-dvh`, and `max-w-*`

| Pattern | Tailwind v4 Utility | Why It Shines |
|---|---|---|
| Exact square/circle | `size-10`, `size-16` | Shorter than writing `w-10 h-10` |
| Mobile-safe full viewport height | `min-h-dvh` | Adapts dynamically to mobile browser address bars (more accurate than `min-h-screen`!) |
| Centered page container | `mx-auto w-full max-w-6xl px-4` | Fluid on phones, capped cleanly at `1152px` on wide monitors |
| Content-driven width | `w-fit`, `w-max`, `w-min` | Ideal for badges, chips, and dropdown menus |
| Distortion-free media ratio | `aspect-video` (`16:9`), `aspect-square` (`1:1`), `aspect-[4/3]` | Pair with `object-cover` so images never stretch |

```tsx
{/* Trick 2: 16:9 distortion-free banner + overlapping avatar pulled up with -mt-8 */}
<div className="max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
  <div className="aspect-video w-full bg-linear-135 from-indigo-600 to-sky-500" />
  <div className="px-5 pb-5">
    <div className="-mt-8 size-16 rounded-2xl border-4 border-white bg-slate-900 grid place-items-center font-bold text-white shadow-md">
      TP
    </div>
    <h3 className="mt-3 text-base font-semibold text-slate-900">Tegar Penemuan</h3>
    <p className="text-sm text-slate-500">Fullstack Developer</p>
  </div>
</div>
```

## 4. Exploring `overflow-*` and `scroll-snap`

- **`overflow-hidden`**: clips child images so their corners follow the parent card's `rounded-2xl`!
- **`overflow-x-auto`**: lets filter chips or data tables scroll smoothly horizontally on small screens.
- **Pure-CSS Horizontal Carousel with Scroll Snap (`snap-x snap-mandatory` + `snap-start`)**:

```tsx
<div className="flex gap-4 overflow-x-auto pb-3 snap-x snap-mandatory">
  {['Promo 1', 'Promo 2', 'Promo 3', 'Promo 4'].map((item) => (
    <div
      key={item}
      className="w-64 shrink-0 snap-start rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <p className="font-semibold text-slate-900">{item}</p>
    </div>
  ))}
</div>
```

## Official Documentation References

- [Padding & Margin (Dynamic Spacing)](https://tailwindcss.com/docs/padding)
- [Width, Height, & `size-*`](https://tailwindcss.com/docs/width)
- [Aspect Ratio & Object Fit](https://tailwindcss.com/docs/aspect-ratio)
- [Scroll Snap Type](https://tailwindcss.com/docs/scroll-snap-type)

## Challenges

### Challenge 1: Build a Profile Banner Card with an Overlapping Centered Avatar (`-mt-8`)

Build a `max-w-xs` white card with a top banner (`h-24 bg-linear-to-r from-indigo-600 to-violet-600`), then place a centered `size-16 rounded-full` avatar (`mx-auto -mt-8`) with `border-4 border-white`.

<details>
<summary>Show solution</summary>

```tsx
<div className="max-w-xs overflow-hidden rounded-2xl border border-slate-200 bg-white text-center shadow-sm">
  <div className="h-24 bg-linear-to-r from-indigo-600 to-violet-600" />
  <div className="px-5 pb-6">
    <div className="mx-auto -mt-8 size-16 rounded-full border-4 border-white bg-slate-900 grid place-items-center font-bold text-white">
      TP
    </div>
    <h3 className="mt-3 font-semibold text-slate-900">Tegar Penemuan</h3>
    <p className="text-xs text-slate-500">Fullstack Engineer</p>
  </div>
</div>
```

</details>

### Challenge 2: Why Does `overflow-hidden` on the Parent Matter for Card Images?

What happens if you place `<img className="w-full aspect-video object-cover" />` inside `<div className="rounded-2xl border border-slate-200">` without `overflow-hidden`?

<details>
<summary>Show solution</summary>

The top corners of the image remain sharp (`0px`) and poke outside the card's `rounded-2xl` curve! Adding `overflow-hidden` on the card wrapper automatically clips the image corners to match the card radius.

</details>

## Summary

- Dynamic `--spacing` makes every 4px multiple (`p-7`, `mt-13`, `gap-15`) work immediately.
- Combine negative margins (`-space-x-3`, `-mt-8`), `size-*`, `min-h-dvh`, `aspect-video object-cover`, and `snap-x snap-mandatory` for modern pure-CSS UI patterns.

Next: [Mastering Flexbox in Depth: `justify-*`, `items-*`, `flex-1`, `shrink-0`, `order`, and Real-World Patterns](/en/blog/tailwind4-dasar-03-ngulik-flexbox-sampai-paham).
