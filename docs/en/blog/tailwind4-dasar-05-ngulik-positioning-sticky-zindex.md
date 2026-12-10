---
title: "Mastering Positioning (relative, absolute, fixed, sticky), Z-Index, and Overlays"
---

# Mastering Positioning (`relative`, `absolute`, `fixed`, `sticky`), Z-Index, and Overlays

Want to pin a red notification counter onto a bell icon, layer white text cleanly over a photo with a dark gradient scrim, place a search icon inside an input field, or keep section headers pinned while scrolling? Everything comes down to **Positioning and Z-Index**!

## 1. Interactive Playground: `relative` + `absolute` & `sticky top-0`

Click the badge position buttons (`top-2 left-2`, `top-2 right-2`, `-top-2 -right-2`) on the left, then **scroll** the contact list on the right to see `sticky top-0` in action:

<TwPreview demo="position-lab" lang="en" caption="Live Playground: Exploring Badge Positioning & Sticky Section Headers" />

## 2. Real-World `relative` + `absolute` Patterns

Golden rule: an **`absolute`** element always positions itself against the nearest ancestor with **`relative`** (or `fixed`/`sticky`). Forget `relative` on the parent and your badge flies off to the corner of the page!

### Trick A: Floating Notification Badge with Negative Offset (`-top-1.5 -right-1.5`)

```tsx
<button
  type="button"
  className="relative inline-flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
>
  <span>Bell</span>
  <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white ring-2 ring-white">
    3
  </span>
</button>
```

### Trick B: Text Overlay Over Images with a Gradient Scrim (`inset-0`)

`inset-0` is a crisp shorthand for `top-0 right-0 bottom-0 left-0`:

```tsx
<div className="group relative aspect-video max-w-md overflow-hidden rounded-2xl">
  <img
    src="/banner.jpg"
    alt="Product banner"
    className="size-full object-cover transition duration-300 group-hover:scale-105"
  />
  {/* Dark gradient overlay guarantees crisp contrast for white text */}
  <div className="absolute inset-0 bg-linear-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
  <div className="absolute inset-x-0 bottom-0 p-5 text-white">
    <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs backdrop-blur-xs">
      Featured
    </span>
    <h3 className="mt-2 text-lg font-bold">Minimalist Workspace Collection</h3>
  </div>
</div>
```

### Trick C: Icon Inside an Input (`inset-y-0 left-3` + `pointer-events-none`)

```tsx
<div className="relative max-w-sm">
  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
    @
  </span>
  <input
    type="text"
    placeholder="username"
    className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-indigo-500 focus:outline-none"
  />
</div>
```

> **`pointer-events-none`** ensures clicking directly on the icon still passes through to focus the `<input>` underneath!

## 3. `sticky` vs `fixed` and the Classic `overflow-hidden` Trap!

- **`fixed`**: pinned to the **browser viewport** (great for floating action buttons `fixed right-6 bottom-6 z-40` or modal backdrops `fixed inset-0 z-50`).
- **`sticky top-0`**: sticks inside its parent scroll container as you scroll (great for top navbars, table headers, and table-of-contents sidebars `sticky top-20 self-start`).

> **Classic `sticky` bug**: if any ancestor of a `sticky` element has **`overflow-hidden`**, browsers disable `position: sticky`! Replace `overflow-hidden` on ancestors with **`overflow-x-clip`** so horizontal overflow stays clipped without breaking `sticky`!

## 4. Taming `z-index` with `isolate`

Never fight `z-[99999]` wars! Keep a clean layer scale (`z-10` sticky headers, `z-30` dropdowns, `z-40` drawers, `z-50` modals & toasts), and place **`isolate`** (`isolation: isolate`) on complex cards so an internal `z-10` never leaks out above external dropdown menus!

## Official Documentation References

- [Position (`static`, `fixed`, `absolute`, `relative`, `sticky`)](https://tailwindcss.com/docs/position)
- [Top / Right / Bottom / Left (`inset-*`)](https://tailwindcss.com/docs/top-right-bottom-left)
- [Z-Index & Isolation (`isolate`)](https://tailwindcss.com/docs/z-index)

## Challenges

### Challenge 1: Center an `absolute` Play Button Perfectly Over a Thumbnail

How do you place a circular Play button (`size-14 rounded-full`) dead center inside a `relative aspect-video` thumbnail using `absolute`?

<details>
<summary>Show solution</summary>

Two clean options in Tailwind CSS v4:

```tsx
{/* Option 1: top-1/2 left-1/2 -translate-1/2 */}
<button
  type="button"
  className="absolute top-1/2 left-1/2 -translate-1/2 size-14 rounded-full bg-white/90 grid place-items-center shadow-lg"
>
  Play
</button>

{/* Option 2: full inset-0 overlay + grid place-items-center */}
<div className="pointer-events-none absolute inset-0 grid place-items-center">
  <button type="button" className="pointer-events-auto size-14 rounded-full bg-white/90 shadow-lg">
    Play
  </button>
</div>
```

</details>

### Challenge 2: Fix a `sticky top-6` Sidebar That Refuses to Stick Inside CSS Grid

Inside `<div className="grid grid-cols-12 overflow-hidden">`, `<aside className="col-span-4 sticky top-6">` will not stick while scrolling. Name both causes and how to fix them.

<details>
<summary>Show solution</summary>

1. Remove `overflow-hidden` from the parent (or switch it to `overflow-x-clip`) because `overflow-hidden` disables `position: sticky`.
2. Add **`self-start`** to `<aside>`! By default, CSS Grid stretches items (`items-stretch`) to match the tall main column, leaving zero vertical travel room for the sidebar to stick. Adding `self-start` sizes `<aside>` to its own content so it sticks smoothly!

</details>

## Summary

- Always pair `absolute` with a `relative` parent, and reach for `inset-0`, negative offsets (`-top-1.5 -right-1.5`), and `pointer-events-none` for input icons.
- Use `sticky top-* self-start` (paired with `overflow-x-clip`, never `overflow-hidden`) for sticky headers and sidebars.
- Keep stacking order predictable using a small `z-10..z-50` scale plus `isolate`.

Next: [Deep Dive into Typography, OKLCH Colors, Gradients (`linear`/`radial`/`conic`), Borders, and Shadows](/en/blog/tailwind4-dasar-06-ngulik-tipografi-warna-gradient-shadow).
