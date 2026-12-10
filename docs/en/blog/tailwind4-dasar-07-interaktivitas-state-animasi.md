---
title: "Interactivity, State Variants, has-*, group/peer, Transitions, and 3D Transforms"
---

# Interactivity, State Variants, `has-*`, `group`/`peer`, Transitions, and 3D Transforms

Great interfaces feel responsive through subtle visual feedback on hover, keyboard focus, radio selection, and panel transitions. In this part we master **State Variants** in Tailwind CSS v4: `group`, `peer`, `has-*`, `data-*`/`aria-*`, CSS entry animations with **`starting:`** (`@starting-style`), and v4's native **3D Transforms**!

## 1. Core Interactions & Accessible Focus (`focus-visible`)

Never strip focus indicators with bare `focus:outline-none` without a visible replacement, or keyboard users lose navigation clarity! Use **`focus-visible:`** so focus outlines appear cleanly during keyboard navigation without flashing on mouse clicks:

```tsx
<button
  type="button"
  className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition duration-150 hover:bg-indigo-500 active:scale-98 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
>
  Save Changes
</button>
```

## 2. Styling Children from Parents (`group`) & Siblings (`peer`)

- **`group`**: place `group` (or named `group/row`) on a parent, then style children with `group-hover:translate-x-1`.
- **`peer`**: place `peer` on a preceding `<input>` element, then style following siblings with `peer-user-invalid:` or `peer-checked:` with zero JavaScript!

```tsx
{/* Interactive card using group */}
<a
  href="#"
  className="group flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 transition hover:border-indigo-300 hover:shadow-sm"
>
  <div>
    <h3 className="font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors">
      View Monthly Report
    </h3>
    <p className="text-sm text-slate-500">Download Q4 performance summary</p>
  </div>
  <span className="text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-indigo-600">
    -&gt;
  </span>
</a>
```

## 3. Styling Parents Based on Children with `has-*`

One of the cleanest modern CSS patterns in Tailwind v4: highlight a **wrapper card** whenever its nested `<input type="radio">` is checked, using **`has-checked:`**:

```tsx
<label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white p-4 transition has-checked:border-indigo-600 has-checked:bg-indigo-50/50 has-checked:ring-2 has-checked:ring-indigo-600/20">
  <div>
    <p className="font-semibold text-slate-900">Pro Plan</p>
    <p className="text-sm text-slate-500">Unlimited projects & team seats</p>
  </div>
  <input
    type="radio"
    name="plan"
    value="pro"
    className="size-4 accent-indigo-600"
  />
</label>
```

Tailwind v4 also introduces **`not-*`** (e.g. `not-disabled:hover:bg-indigo-500`) and **`in-*`** (like `group-*` without needing a `group` class on the parent!).

## 4. Smooth Transitions, `starting:` Variant, and 3D Transforms (New in v4!)

### A. Entry Animations Without Keyframes via `starting:`

Tailwind v4 supports CSS `@starting-style` via the **`starting:`** variant, enabling smooth fade & scale-in transitions whenever dialogs or popovers appear:

```tsx
<div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl transition duration-300 starting:opacity-0 starting:scale-95">
  This notification enters with a smooth pure-CSS transition!
</div>
```

### B. Native 3D Transforms in v4

Tailwind v4 ships built-in 3D utilities (`perspective-*`, `transform-3d`, `rotate-x-*`, `rotate-y-*`, `backface-hidden`):

```tsx
<div className="perspective-distant">
  <div className="rounded-2xl bg-linear-135 from-slate-900 to-indigo-900 p-6 text-white shadow-xl transition duration-300 hover:rotate-x-6 hover:-rotate-y-6">
    <p className="text-xs uppercase tracking-widest text-indigo-300">Member Card</p>
    <p className="mt-4 text-lg font-bold">Tegar Penemuan</p>
  </div>
</div>
```

> **Motion accessibility**: always respect users who prefer reduced motion with **`motion-reduce:transition-none motion-reduce:transform-none`**!

<TwPreview demo="interactive-states" lang="en" caption="Interactive Live Result: has-checked, peer, group, & 3D Transform" />

## Official Documentation References

- [Hover, Focus, and Other States (`has-*`, `not-*`, `starting:`)](https://tailwindcss.com/docs/hover-focus-and-other-states)
- [Transitions & Animations](https://tailwindcss.com/docs/transition-property)
- [3D Transforms & Perspective](https://tailwindcss.com/docs/perspective)

## Challenges

### Challenge 1: Pure-CSS Email Validation Feedback with `peer`

Build an email input with `peer` and a `<p>` error message below it that appears (`invisible peer-user-invalid:visible`) only after the user enters an invalid email address.

<details>
<summary>Show solution</summary>

```tsx
<div className="space-y-1">
  <label htmlFor="email" className="block text-sm font-medium text-slate-700">
    Email
  </label>
  <input
    id="email"
    type="email"
    required
    placeholder="name@domain.com"
    className="peer w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none user-invalid:border-rose-500"
  />
  <p className="invisible text-xs text-rose-600 peer-user-invalid:visible">
    Please enter a valid email address.
  </p>
</div>
```

</details>

### Challenge 2: Rotate an Accordion Icon Based on `data-open`

If a React component sets `data-open="true"` when expanded, how do you rotate a chevron `180deg` using Tailwind's `data-*` variant?

<details>
<summary>Show solution</summary>

```tsx
<button
  type="button"
  data-open={isOpen ? 'true' : undefined}
  className="group flex items-center gap-2"
>
  <span>Details</span>
  <span className="transition-transform group-data-open:rotate-180">v</span>
</button>
```

</details>

## Summary

- Use **`focus-visible:`** for accessible keyboard focus and **`motion-reduce:`** for motion-sensitive users.
- **`group`**, **`peer`**, and **`has-checked:`** eliminate boilerplate React state for common UI interactions.
- Tailwind v4 adds native **`starting:`**, **`not-*`**, and **3D Transform** utilities (`perspective-*`, `rotate-x-*`, `rotate-y-*`).

Next: [CSS-First Design Systems: `@theme`, CSS Variables, `@custom-variant`, and Dark Mode](/en/blog/tailwind4-dasar-08-theme-css-variables-dark-mode).
