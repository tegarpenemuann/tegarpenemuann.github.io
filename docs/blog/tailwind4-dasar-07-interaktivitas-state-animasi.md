---
title: "Interaktivitas, State Variants, has-*, group/peer, Transisi, dan 3D Transforms"
---

# Interaktivitas, State Variants, `has-*`, `group`/`peer`, Transisi, dan 3D Transforms

UI modern terasa hidup berkat feedback visual yang halus saat user melakukan hover, focus keyboard, memilih radio option, atau membuka panel. Di bagian ini kita membedah kekuatan **State Variants** di Tailwind CSS v4: `group`, `peer`, `has-*`, `data-*`/`aria-*`, entry animation dengan **`starting:`** (`@starting-style`), dan **3D Transforms** bawaan v4!

## 1. Interaksi Dasar & Fokus Aksesibel (`focus-visible`)

Hindari menghapus outline fokus dengan `focus:outline-none` tanpa pengganti karena pengguna keyboard akan kehilangan indikator fokus! Gunakan **`focus-visible:`** agar ring fokus hanya muncul saat navigasi keyboard (tidak muncul saat klik mouse):

```tsx
<button
  type="button"
  className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition duration-150 hover:bg-indigo-500 active:scale-98 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
>
  Simpan Perubahan
</button>
```

## 2. Styling Anak dari Parent (`group`) & Styling Saudara (`peer`)

- **`group`**: beri `group` (atau named group `group/row`) pada parent, lalu gunakan `group-hover:translate-x-1` pada elemen anak!
- **`peer`**: beri `peer` pada `<input>` di depan, lalu styling elemen saudara di belakangnya berdasarkan `peer-invalid:` atau `peer-checked:` tanpa JavaScript!

```tsx
{/* Kartu interaktif memakai group */}
<a
  href="#"
  className="group flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 transition hover:border-indigo-300 hover:shadow-sm"
>
  <div>
    <h3 className="font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors">
      Lihat Laporan Bulanan
    </h3>
    <p className="text-sm text-slate-500">Unduh ringkasan performa Q4</p>
  </div>
  <span className="text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-indigo-600">
    -&gt;
  </span>
</a>
```

## 3. Styling Parent Berdasarkan Anak dengan `has-*`

Salah satu pola CSS modern paling keren di Tailwind v4: mengubah tampilan **kartu pembungkus** ketika `<input type="radio">` di dalamnya sedang terpilih (`checked`), cukup dengan **`has-checked:`**:

```tsx
<label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white p-4 transition has-checked:border-indigo-600 has-checked:bg-indigo-50/50 has-checked:ring-2 has-checked:ring-indigo-600/20">
  <div>
    <p className="font-semibold text-slate-900">Paket Pro</p>
    <p className="text-sm text-slate-500">Tak terbatas proyek & anggota tim</p>
  </div>
  <input
    type="radio"
    name="plan"
    value="pro"
    className="size-4 accent-indigo-600"
  />
</label>
```

Perhatikan juga sintaks **`not-*`** baru di v4 (misal `not-disabled:hover:bg-indigo-500`) dan **`in-*`** (mirip `group-*` tanpa perlu menulis class `group` pada parent!).

## 4. Transisi Halus, `starting:` Variant, dan 3D Transforms (Baru di v4!)

### A. Entry Animation Tanpa Keyframes dengan `starting:`

Tailwind v4 mendukung CSS `@starting-style` lewat variant **`starting:`**, sehingga dialog atau popover yang baru muncul dari `hidden` bisa langsung *fade & scale in* dengan mulus:

```tsx
<div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl transition duration-300 starting:opacity-0 starting:scale-95">
  Notifikasi ini muncul dengan animasi masuk halus murni lewat CSS!
</div>
```

### B. 3D Transforms Native di v4

Sekarang Tailwind menyediakan utility 3D bawaan (`perspective-*`, `transform-3d`, `rotate-x-*`, `rotate-y-*`, `backface-hidden`):

```tsx
<div className="perspective-distant">
  <div className="rounded-2xl bg-linear-135 from-slate-900 to-indigo-900 p-6 text-white shadow-xl transition duration-300 hover:rotate-x-6 hover:-rotate-y-6">
    <p className="text-xs uppercase tracking-widest text-indigo-300">Member Card</p>
    <p className="mt-4 text-lg font-bold">Tegar Penemuan</p>
  </div>
</div>
```

> **Aksesibilitas gerakan**: selalu hormati preferensi pengguna yang sensitif terhadap animasi dengan **`motion-reduce:transition-none motion-reduce:transform-none`**!

<TwPreview demo="interactive-states" caption="Preview Hasil Interaktif: has-checked, peer, group, & 3D Transform" />

## Referensi Dokumentasi Resmi

- [Hover, Focus, and Other States (`has-*`, `not-*`, `starting:`)](https://tailwindcss.com/docs/hover-focus-and-other-states)
- [Transitions & Animations](https://tailwindcss.com/docs/transition-property)
- [3D Transforms & Perspective](https://tailwindcss.com/docs/perspective)

## Challenge

### Challenge 1: Validasi Input Email Murni CSS dengan `peer`

Buat input email dengan class `peer` dan pesan error `<p>` di bawahnya yang otomatis muncul (`invisible peer-user-invalid:visible`) hanya setelah user mengetik email tidak valid.

<details>
<summary>Lihat solusi</summary>

```tsx
<div className="space-y-1">
  <label htmlFor="email" className="block text-sm font-medium text-slate-700">
    Email
  </label>
  <input
    id="email"
    type="email"
    required
    placeholder="nama@domain.com"
    className="peer w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none user-invalid:border-rose-500"
  />
  <p className="invisible text-xs text-rose-600 peer-user-invalid:visible">
    Masukkan alamat email yang valid.
  </p>
</div>
```

</details>

### Challenge 2: Styling Accordion Berdasarkan Atribut `data-open`

Jika sebuah komponen React memasang atribut `data-open="true"` saat panel terbuka, bagaimana menulis utility Tailwind agar ikon panah berputar `180deg` saat `data-open` aktif?

<details>
<summary>Lihat solusi</summary>

```tsx
<button
  type="button"
  data-open={isOpen ? 'true' : undefined}
  className="group flex items-center gap-2"
>
  <span>Detail</span>
  <span className="transition-transform group-data-open:rotate-180">v</span>
</button>
```

</details>

## Ringkasan

- Gunakan **`focus-visible:`** untuk aksesibilitas keyboard yang bersih dan **`motion-reduce:`** bagi pengguna sensitif gerakan.
- **`group`**, **`peer`**, dan **`has-checked:`** memangkas banyak state JavaScript untuk interaksi UI harian.
- Tailwind v4 menambahkan **`starting:`**, **`not-*`**, dan **3D Transforms** (`perspective-*`, `rotate-x-*`, `rotate-y-*`) secara native.

Lanjut ke [Design System CSS-First: `@theme`, CSS Variables, `@custom-variant`, dan Dark Mode](/blog/tailwind4-dasar-08-theme-css-variables-dark-mode).
