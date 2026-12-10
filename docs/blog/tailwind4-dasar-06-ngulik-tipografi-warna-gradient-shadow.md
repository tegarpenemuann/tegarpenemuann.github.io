---
title: "Ngulik Tipografi, Warna OKLCH, Gradient (linear/radial/conic), Border, dan Shadow"
---

# Ngulik Tipografi, Warna OKLCH, Gradient (`linear`/`radial`/`conic`), Border, dan Shadow

Layout yang rapi belum cukup tanpa polesan visual yang tajam. Di bagian ini kita mengulik trik tipografi profesional, palet **OKLCH**, semua jenis gradient native Tailwind CSS v4 (**linear**, **radial**, **conic**, dan **teks gradient**), serta permainan `border`, `divide`, `ring`, `shadow`, dan `inset-shadow`.

## 1. Playground Interaktif: Gradient OKLCH & Shadow

Klik tombol jenis gradient (`linear-r`, `linear-135`, `radial`, `conic`) dan level bayangan (`shadow-xs`, `shadow-md`, `shadow-xl`, `shadow-indigo-500/40`) untuk melihat efeknya secara live:

<TwPreview demo="visual-lab" caption="Playground Live: Ngulik Gradient OKLCH & Colored Shadow" />

## 2. Trik Tipografi Profesional

| Efek yang Diinginkan | Utility Tailwind v4 | Hasil |
|---|---|---|
| Ukuran + Line-height sekaligus | `text-3xl/tight`, `text-sm/relaxed` | Lebih ringkas memakai shorthand `/` |
| Judul seimbang anti kata yatim | `text-balance` | Membagi baris judul rata tanpa 1 kata sendirian di akhir |
| Paragraf rapi | `text-pretty max-w-prose` | Batas ideal ~65 karakter per baris |
| Angka harga/tabel sejajar | `tabular-nums` | Lebar digit `0`-`9` seragam tidak bergoyang saat berubah |
| Potong 2 baris otomatis | `line-clamp-2` | Menambah `...` otomatis pada baris ke-2 |
| Teks Gradient | `bg-linear-to-r from-indigo-500 to-fuchsia-500 bg-clip-text text-transparent` | Warna gradient menyala langsung pada huruf heading! |

```tsx
<section className="max-w-xl space-y-3">
  <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
    Tailwind CSS v4
  </p>
  <h1 className="text-4xl/tight font-extrabold tracking-tight text-balance">
    Bangun UI Cepat dengan{' '}
    <span className="bg-linear-to-r from-indigo-600 via-violet-600 to-fuchsia-500 bg-clip-text text-transparent">
      Warna OKLCH
    </span>
  </h1>
  <p className="text-base/relaxed text-slate-600 text-pretty">
    Setiap warna mendukung modifier transparansi langsung seperti bg-indigo-600/15 atau text-slate-900/70.
  </p>
</section>
```

## 3. Ngulik Gradient Native Tailwind v4 (`linear`, `radial`, `conic`)

- **Linear arah standar**: `bg-linear-to-r`, `bg-linear-to-b`, `bg-linear-to-tr`
- **Linear sudut derajat bebas**: `bg-linear-45`, `bg-linear-135`, `-bg-linear-60`
- **Radial glow background**: `bg-radial-[at_25%_25%] from-indigo-500/30 via-transparent to-transparent`
- **Conic ring / loading halo**: `bg-conic from-indigo-600 via-sky-400 to-indigo-600`

### Trik Border Gradient Cantik (Wrapper `p-[1.5px]`)

```tsx
<div className="max-w-sm rounded-2xl bg-linear-135 from-indigo-500 via-purple-500 to-pink-500 p-[1.5px]">
  <div className="rounded-[calc(1rem-1.5px)] bg-white p-6">
    <h3 className="font-semibold text-slate-900">Kartu Border Gradient</h3>
    <p className="mt-1 text-sm text-slate-500">
      Wrapper luar bertugas menjadi border gradient 1.5px!
    </p>
  </div>
</div>
```

## 4. Ngulik Border, Divide, Ring, dan Shadow

- **Border eksplisit**: `border` memakai `currentColor` secara default, jadi selalu pasang warna seperti `border border-slate-200` (atau per sisi: `border-b`, `border-l-4 border-l-indigo-600`).
- **Garis pemisah antar list tanpa repot `last:border-none`**: cukup tulis **`divide-y divide-slate-200`** di elemen parent!
- **Ring & Offset**: `ring-2 ring-indigo-500 ring-offset-2` sangat cocok untuk avatar terpilih atau tombol aktif.
- **Shadow & Colored Shadow**: `shadow-2xs`, `shadow-xs`, `shadow-sm`, `shadow-md`, `shadow-lg`, `shadow-xl` + warna bayangan **`shadow-indigo-500/30`** untuk tombol CTA yang menyala lembut!
- **Inset Shadow & Inset Ring**: `inset-shadow-xs` dan `inset-ring inset-ring-white/20` memberi kesan tombol 3D taktil halus.

## Referensi Dokumentasi Resmi

- [Tailwind CSS Colors (OKLCH)](https://tailwindcss.com/docs/colors)
- [Background Gradients (`bg-linear-*`, `bg-radial`, `bg-conic`)](https://tailwindcss.com/docs/background-image)
- [Box Shadow & Inset Shadow](https://tailwindcss.com/docs/box-shadow)
- [Divide Width & Ring Width](https://tailwindcss.com/docs/divide-width)

## Challenge

### Challenge 1: Buat Callout Alert dengan Aksen Garis Kiri (`border-l-4`)

Buat kotak peringatan info berlatar `bg-sky-50`, teks `text-sky-900`, border halus `border border-sky-200`, dan garis tebal di kiri `border-l-4 border-l-sky-500`.

<details>
<summary>Lihat solusi</summary>

```tsx
<div className="rounded-xl border border-sky-200 border-l-4 border-l-sky-500 bg-sky-50 p-4 text-sky-900">
  <p className="text-sm font-semibold">Tips Performa</p>
  <p className="mt-1 text-sm text-sky-800/80">
    Gunakan tabular-nums pada semua angka nominal agar kolom tabel sejajar sempurna.
  </p>
</div>
```

</details>

### Challenge 2: Buat Tombol CTA dengan Colored Shadow + Inset Highlight

Bangun tombol `"Mulai Gratis"` dengan `bg-linear-to-r from-indigo-600 to-violet-600`, bayangan berwarna `shadow-lg shadow-indigo-600/30`, dan highlight atas `inset-ring inset-ring-white/25`.

<details>
<summary>Lihat solusi</summary>

```tsx
<button
  type="button"
  className="rounded-xl bg-linear-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/30 inset-ring inset-ring-white/25 transition hover:brightness-110"
>
  Mulai Gratis
</button>
```

</details>

## Ringkasan

- Padukan `text-balance`, `line-clamp-*`, `tabular-nums`, dan teks gradient (`bg-clip-text text-transparent`) untuk tipografi tajam.
- Manfaatkan gradient OKLCH (`bg-linear-*`, `bg-radial`, `bg-conic`), `divide-y`, `ring-offset-*`, colored shadows (`shadow-indigo-500/30`), dan `inset-ring` untuk kedalaman visual modern.

Lanjut ke [Interaktivitas, State Variants, `has-*`, `group`/`peer`, Transisi, dan 3D Transforms](/blog/tailwind4-dasar-07-interaktivitas-state-animasi).
