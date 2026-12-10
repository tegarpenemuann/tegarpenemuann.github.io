---
title: "Ngulik Box Model, Dynamic Spacing, Sizing, Aspect Ratio, dan Overflow"
---

# Ngulik Box Model, Dynamic Spacing, Sizing, Aspect Ratio, dan Overflow

Sebelum masuk ke Flexbox dan Grid, rahasia layout rapi yang tidak pernah "meledak" atau keluar layar adalah menguasai **Box Model, Spacing, Sizing, dan Overflow**. Di bagian ini kita mengulik trik nyata yang bisa langsung kamu praktikkan di Tailwind CSS v4.

## 1. Playground Interaktif: Coba `p-*`, `gap-*`, dan `rounded-*`

Klik tombol di bawah ini untuk langsung melihat bagaimana `p-*`, `gap-*`, dan `rounded-*` mengubah ruang elemen secara real-time:

<TwPreview demo="boxmodel-lab" caption="Playground Live: Ngulik Padding, Gap, dan Border Radius" />

## 2. Dynamic Spacing Scale di Tailwind CSS v4

Seluruh utility spacing (`p-*`, `m-*`, `gap-*`, `space-y-*`, `w-*`, `h-*`) dihitung dinamis dari `--spacing` (`0.25rem` = `4px`):

- **Padding spesifik sisi**: `p-4` (semua sisi), `px-6` (kiri-kanan), `py-3` (atas-bawah), `pt-8` (atas), `ps-4` / `pe-4` (logical start/end untuk dukungan RTL!).
- **Angka bebas kelipatan 4px**: `p-7` (`28px`), `mt-13` (`52px`), `gap-15` (`60px`) semuanya langsung valid!
- **Negative Margin (`-m-*`, `-mt-*`, `-space-x-*`)**: super berguna untuk **avatar bertumpuk (avatar stack)** atau menarik kartu naik menimpa banner!

```tsx
{/* Trik 1: Avatar Stack bertumpuk memakai -space-x-3 + ring-2 ring-white */}
<div className="flex items-center -space-x-3">
  <div className="size-10 rounded-full bg-indigo-600 ring-2 ring-white grid place-items-center text-xs font-bold text-white">AP</div>
  <div className="size-10 rounded-full bg-emerald-600 ring-2 ring-white grid place-items-center text-xs font-bold text-white">BS</div>
  <div className="size-10 rounded-full bg-amber-500 ring-2 ring-white grid place-items-center text-xs font-bold text-white">CD</div>
  <div className="size-10 rounded-full bg-slate-200 ring-2 ring-white grid place-items-center text-xs font-semibold text-slate-700">+9</div>
</div>
```

## 3. Ngulik Sizing: `w-*`, `size-*`, `min-h-dvh`, dan `max-w-*`

Bisa gini, bisa gitu dengan utility sizing:

| Pola Kasus | Utility Tailwind v4 | Kenapa Ampuh? |
|---|---|---|
| Kotak/lingkaran presisi | `size-10`, `size-16` | Shorthand `w-10 h-10` lebih ringkas |
| Halaman penuh aman di HP | `min-h-dvh` | Mengikuti tinggi dinamis address bar mobile browser (lebih akurat dari `min-h-screen`!) |
| Kontainer halaman tengah | `mx-auto w-full max-w-6xl px-4` | Responsif di HP, rapi dibatasi `1152px` di monitor lebar |
| Lebar mengikuti isi | `w-fit`, `w-max`, `w-min` | Cocok untuk badge, chip, dan dropdown |
| Rasio gambar anti-gepeng | `aspect-video` (`16:9`), `aspect-square` (`1:1`), `aspect-[4/3]` | Pasangkan dengan `object-cover` agar gambar selalu proporsional |

```tsx
{/* Trik 2: Thumbnail 16:9 anti-gepeng + kartu naik menimpa hero dengan -mt-10 */}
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

## 4. Ngulik `overflow-*` dan `scroll-snap`

- **`overflow-hidden`**: memotong gambar anak agar mengikuti sudut `rounded-2xl` parent-nya!
- **`overflow-x-auto`**: membuat daftar filter chip atau tabel bisa di-scroll horizontal dengan halus di layar HP.
- **Horizontal Carousel Murni CSS dengan Scroll Snap (`snap-x snap-mandatory` + `snap-start`)**:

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

## Referensi Dokumentasi Resmi

- [Padding & Margin (Dynamic Spacing)](https://tailwindcss.com/docs/padding)
- [Width, Height, & `size-*`](https://tailwindcss.com/docs/width)
- [Aspect Ratio & Object Fit](https://tailwindcss.com/docs/aspect-ratio)
- [Scroll Snap Type](https://tailwindcss.com/docs/scroll-snap-type)

## Challenge

### Challenge 1: Buat Kartu Banner dengan Avatar Menimpa (`-mt-10`)

Bangun kartu profil `max-w-xs` berlatar `bg-white` dengan banner atas `h-24 bg-linear-to-r from-indigo-600 to-violet-600`, lalu taruh lingkaran avatar `size-16 rounded-full` di tengah (`mx-auto -mt-8`) dengan border `border-4 border-white`.

<details>
<summary>Lihat solusi</summary>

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

### Challenge 2: Kenapa `overflow-hidden` di Parent Penting untuk Gambar di Dalam Card?

Apa yang terjadi jika `<img className="w-full aspect-video object-cover" />` ditaruh di dalam `<div className="rounded-2xl border border-slate-200">` tanpa `overflow-hidden`?

<details>
<summary>Lihat solusi</summary>

Sudut atas gambar tetap siku-siku (`0px`) dan menembus keluar melewati lengkungan `rounded-2xl` milik card! Menambahkan `overflow-hidden` pada pembungkus card otomatis memotong sudut gambar mengikuti radius card.

</details>

## Ringkasan

- Dynamic spacing `--spacing` membuat setiap kelipatan 4px (`p-7`, `mt-13`, `gap-15`) langsung tersedia.
- Kombinasikan negative margin (`-space-x-3`, `-mt-8`), `size-*`, `min-h-dvh`, `aspect-video object-cover`, dan `snap-x snap-mandatory` untuk efek UI modern murni CSS.

Lanjut ke [Ngulik Flexbox Sampai Paham: `justify-*`, `items-*`, `flex-1`, `shrink-0`, `order`, dan Pola Nyata](/blog/tailwind4-dasar-03-ngulik-flexbox-sampai-paham).
