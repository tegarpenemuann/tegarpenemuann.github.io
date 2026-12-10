---
title: "Ngulik Positioning (relative, absolute, fixed, sticky), Z-Index, dan Overlay"
---

# Ngulik Positioning (`relative`, `absolute`, `fixed`, `sticky`), Z-Index, dan Overlay

Ingin menempelkan badge angka notifikasi merah di pojok lonceng, membuat teks judul berada di atas foto dengan overlay gelap, menaruh ikon kaca pembesar di dalam input pencarian, atau membuat header tabel tetap menempel saat di-scroll? Semuanya dikuasai lewat **Positioning dan Z-Index**!

## 1. Playground Interaktif: `relative` + `absolute` & `sticky top-0`

Klik tombol posisi badge (`top-2 left-2`, `top-2 right-2`, `-top-2 -right-2`) di kiri, lalu coba **scroll** daftar kontak di kanan untuk melihat `sticky top-0` beraksi:

<TwPreview demo="position-lab" caption="Playground Live: Ngulik Badge Positioning & Sticky Section Headers" />

## 2. Pola Nyata `relative` + `absolute`

Aturan wajib: elemen **`absolute`** selalu mencari leluhur terdekat yang memiliki **`relative`** (atau `fixed`/`sticky`). Jika lupa memberi `relative` pada parent, elemen `absolute` akan terbang ke pojok halaman!

### Trik A: Badge Notifikasi Mengambang dengan Negative Offset (`-top-1.5 -right-1.5`)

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

### Trik B: Teks di Atas Gambar dengan Gradient Scrim (`inset-0`)

`inset-0` adalah shorthand super ringkas untuk `top-0 right-0 bottom-0 left-0`:

```tsx
<div className="group relative aspect-video max-w-md overflow-hidden rounded-2xl">
  <img
    src="/banner.jpg"
    alt="Banner produk"
    className="size-full object-cover transition duration-300 group-hover:scale-105"
  />
  {/* Overlay gradient gelap agar teks putih selalu terbaca jelas */}
  <div className="absolute inset-0 bg-linear-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
  <div className="absolute inset-x-0 bottom-0 p-5 text-white">
    <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs backdrop-blur-xs">
      Featured
    </span>
    <h3 className="mt-2 text-lg font-bold">Koleksi Workspace Minimalis</h3>
  </div>
</div>
```

### Trik C: Ikon di Dalam Input (`inset-y-0 left-0` + `pointer-events-none`)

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

> **`pointer-events-none`** memastikan jika user mengklik tepat di atas ikon, klik tetap tembus memfokuskan `<input>` di belakangnya!

## 3. `sticky` vs `fixed` dan Jebakan `overflow-hidden`!

- **`fixed`**: menempel terhadap **viewport browser** (cocok untuk tombol Floating CTA `fixed right-6 bottom-6 z-40` atau backdrop modal `fixed inset-0 z-50`).
- **`sticky top-0`**: menempel di dalam kontainer induknya selama di-scroll (cocok untuk navbar atas, header tabel, dan sidebar daftar isi `sticky top-20 self-start`).

> **Jebakan klasik `sticky` tidak mau menempel**: jika salah satu elemen leluhur `sticky` memakai **`overflow-hidden`**, browser mematikan perilaku `sticky`! Ganti `overflow-hidden` pada ancestor dengan **`overflow-x-clip`** agar sudut/horizontal tetap terpotong tanpa mematikan `sticky`!

## 4. Menjinakkan `z-index` dengan `isolate`

Hindari perang angka `z-[99999]`! Rancang skala lapisan rapi (`z-10` sticky header, `z-30` dropdown, `z-40` drawer, `z-50` modal & toast), dan pasang **`isolate`** (`isolation: isolate`) pada kartu/komponen kompleks agar `z-10` di dalam satu kartu tidak pernah bocor menutupi dropdown di luar kartu!

## Referensi Dokumentasi Resmi

- [Position (`static`, `fixed`, `absolute`, `relative`, `sticky`)](https://tailwindcss.com/docs/position)
- [Top / Right / Bottom / Left (`inset-*`)](https://tailwindcss.com/docs/top-right-bottom-left)
- [Z-Index & Isolation (`isolate`)](https://tailwindcss.com/docs/z-index)

## Challenge

### Challenge 1: Tengah Sempurna Elemen `absolute` di Atas Gambar

Bagaimana menaruh tombol Play berbentuk lingkaran (`size-14 rounded-full`) tepat di titik tengah sebuah thumbnail `relative aspect-video` memakai `absolute`?

<details>
<summary>Lihat solusi</summary>

Ada dua cara bersih di Tailwind CSS v4:

```tsx
{/* Cara 1: top-1/2 left-1/2 -translate-1/2 */}
<button
  type="button"
  className="absolute top-1/2 left-1/2 -translate-1/2 size-14 rounded-full bg-white/90 grid place-items-center shadow-lg"
>
  Play
</button>

{/* Cara 2: overlay full inset-0 + grid place-items-center */}
<div className="pointer-events-none absolute inset-0 grid place-items-center">
  <button type="button" className="pointer-events-auto size-14 rounded-full bg-white/90 shadow-lg">
    Play
  </button>
</div>
```

</details>

### Challenge 2: Perbaiki Sidebar `sticky top-6` yang Tidak Mau Menempel di Grid

Pada `<div className="grid grid-cols-12 overflow-hidden">`, `<aside className="col-span-4 sticky top-6">` tidak mau menempel saat scroll. Sebutkan 2 penyebab dan cara memperbaikinya.

<details>
<summary>Lihat solusi</summary>

1. Hapus `overflow-hidden` pada parent (atau ganti jadi `overflow-x-clip`) karena `overflow-hidden` menonaktifkan `position: sticky`.
2. Tambahkan **`self-start`** pada `<aside>`! Secara default grid item meregang setinggi baris (`items-stretch`), sehingga sidebar sudah setinggi konten utama dan tidak punya ruang untuk bergerak menempel. Dengan `self-start`, tinggi `<aside>` mengikuti isinya sehingga bisa menempel mulus!

</details>

## Ringkasan

- Selalu pasangkan `absolute` dengan `relative` di parent, manfaatkan `inset-0`, negative offset (`-top-1.5 -right-1.5`), dan `pointer-events-none` pada ikon input.
- Gunakan `sticky top-* self-start` (dan `overflow-x-clip`, bukan `overflow-hidden`) untuk header dan sidebar menempel.
- Jaga lapisan tetap rapi dengan skala `z-10..z-50` dan `isolate`.

Lanjut ke [Ngulik Tipografi, Warna OKLCH, Gradient (`linear`/`radial`/`conic`), Border, dan Shadow](/blog/tailwind4-dasar-06-ngulik-tipografi-warna-gradient-shadow).
