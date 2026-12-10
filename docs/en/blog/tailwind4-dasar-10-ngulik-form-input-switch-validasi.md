---
title: "Crafting Modern Forms: Icon Inputs, Floating Labels, Toggle Switches, File Inputs, and CSS Validation"
---

# Crafting Modern Forms: Icon Inputs, Floating Labels, Toggle Switches, File Inputs, and CSS Validation

Default browser form controls look dated and inconsistent across operating systems. With Tailwind CSS v4, you can turn standard HTML inputs into sleek modern controls (**Floating Labels**, **pure-CSS Toggle Switches**, **Styled File Inputs**, **Radio Cards**, and **Real-Time Validation**) without installing heavy UI libraries!

## 1. Interactive Playground: Floating Labels, Toggle Switches, & File Inputs

Type inside the Floating Label input (try clearing all text to watch the label drop back down!), click the Toggle Switch, and pick a file below:

<TwPreview demo="form-lab" lang="en" caption="Live Playground: Exploring Floating Labels, Toggle Switches, & Styled File Inputs" />

## 2. Pure-CSS Floating Label (`peer` + `peer-placeholder-shown:`)

The clever trick: give `<input className="peer">` a single-space `placeholder=" "`, then move `<label>` based on `peer-placeholder-shown:` (empty input) vs `peer-focus:` (active input)!

```tsx
<div className="relative">
  <input
    id="fullname"
    type="text"
    placeholder=" "
    className="peer w-full rounded-xl border border-slate-300 bg-white px-3.5 pt-5 pb-2 text-sm text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 focus:outline-none"
  />
  <label
    htmlFor="fullname"
    className="pointer-events-none absolute top-1.5 left-3.5 text-xs font-semibold text-indigo-600 transition-all peer-placeholder-shown:top-3.5 peer-placeholder-shown:text-sm peer-placeholder-shown:font-normal peer-placeholder-shown:text-slate-400 peer-focus:top-1.5 peer-focus:text-xs peer-focus:font-semibold peer-focus:text-indigo-600"
  >
    Full Name
  </label>
</div>
```

## 3. Accessible Pure-CSS Toggle Switch (`sr-only peer` + `peer-checked:`)

This keeps a real native `<input type="checkbox">` under the hood (100% keyboard-accessible with `Space` and screen-reader friendly!), styled as a smooth sliding switch:

```tsx
<label className="inline-flex cursor-pointer items-center gap-3">
  <span className="relative inline-flex h-6 w-11 items-center">
    <input type="checkbox" className="peer sr-only" />
    {/* Switch track */}
    <span className="h-6 w-11 rounded-full bg-slate-300 transition-colors peer-checked:bg-indigo-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-indigo-500" />
    {/* Sliding knob */}
    <span className="absolute left-0.5 size-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5" />
  </span>
  <span className="text-sm font-medium text-slate-700">Enable Email Notifications</span>
</label>
```

## 4. Styling File Upload Buttons with `file:*`

No need to hide file inputs just to style the upload button! Use the **`file:`** variant directly:

```tsx
<input
  type="file"
  accept="image/png,image/jpeg,image/webp"
  className="block w-full text-sm text-slate-500 file:mr-4 file:cursor-pointer file:rounded-xl file:border-0 file:bg-indigo-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
/>
```

## 5. `accent-*`, `caret-*`, and User-Friendly `user-invalid:` Validation

- **`accent-indigo-600`**: tints native checkboxes, radio buttons, and range sliders to match your brand instantly!
- **`caret-indigo-600`**: tints the blinking text cursor inside inputs.
- **`user-invalid:`** (far better UX than `invalid:`!): turns the border red **only after** the user has actually interacted with the field, instead of flashing red errors on initial page load!

```tsx
<div className="space-y-1.5">
  <label htmlFor="pw" className="block text-sm font-medium text-slate-700">
    Password (min. 8 characters)
  </label>
  <input
    id="pw"
    type="password"
    required
    minLength={8}
    className="peer w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm caret-indigo-600 focus:border-indigo-600 focus:outline-none user-invalid:border-rose-500 user-invalid:text-rose-700"
  />
  <p className="hidden text-xs text-rose-600 peer-user-invalid:block">
    Password must be at least 8 characters long.
  </p>
</div>
```

## Official Documentation References

- [Styling File Inputs (`file:*`) & Placeholders](https://tailwindcss.com/docs/hover-focus-and-other-states#file-input-buttons)
- [Accent Color & Caret Color](https://tailwindcss.com/docs/accent-color)
- [Form Validation Pseudo-Classes (`user-invalid:`)](https://tailwindcss.com/docs/hover-focus-and-other-states#form-states)

## Challenges

### Challenge 1: Build an Attached Search Input + "Search" Button Group

Create a unified search bar wrapped in `flex rounded-xl border border-slate-300 focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-600/20`.

<details>
<summary>Show solution</summary>

```tsx
<form className="flex max-w-md overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-600/20">
  <input
    type="search"
    placeholder="Search Tailwind components..."
    className="min-w-0 flex-1 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
  />
  <button
    type="submit"
    className="bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-500"
  >
    Search
  </button>
</form>
```

</details>

### Challenge 2: Why Is `user-invalid:` Better Than `invalid:` for Forms?

Explain the visual difference between `invalid:border-rose-500` and `user-invalid:border-rose-500` on a `required` input.

<details>
<summary>Show solution</summary>

`invalid:` matches immediately on initial page load (before the user has typed anything!), turning every empty `required` field red right away. By contrast, `user-invalid:` activates only after the user has interacted with or left the input with an invalid value.

</details>

## Summary

- Floating Labels (`peer-placeholder-shown:`), Toggle Switches (`sr-only peer` + `peer-checked:translate-x-5`), and file upload buttons (`file:*`) can all be built purely with Tailwind CSS v4.
- Pair `focus-within:`, `accent-*`, `caret-*`, and `user-invalid:` for polished, accessible form UX.

Next: [Real-World Case Study: Building a Responsive SaaS Analytics Dashboard with Tailwind CSS v4](/en/blog/tailwind4-dasar-11-studi-kasus-saas-dashboard).
