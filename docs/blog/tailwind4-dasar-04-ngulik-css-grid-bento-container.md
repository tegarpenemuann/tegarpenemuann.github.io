---
title: "Ngulik CSS Grid, Bento Grid, Subgrid, dan Built-in Container Queries"
---

# Ngulik CSS Grid, Bento Grid, Subgrid, dan Built-in Container Queries

Jika Flexbox jago mengatur 1 dimensi (baris **atau** kolom), maka **CSS Grid** adalah rajanya layout **2 dimensi** (baris **dan** kolom sekaligus): galeri foto, dashboard KPI, **Bento Grid** ala Apple, hingga **Subgrid** agar judul dan tombol antar-kartu selalu sejajar sempurna! Ditambah lagi, di Tailwind CSS v4 kita punya **Built-in Container Queries (`@container`)** tanpa plugin tambahan.

## 1. Playground Interaktif: CSS Grid, Bento Span, & Container Query

Ubah jumlah kolom `grid-cols-*`, nyalakan/matikan `Bento: col-span-2`, lalu geser slider lebar `@container/card` di bawah ini untuk melihat layout berubah secara live:

<TwPreview demo="grid-lab" caption="Playground Live: Ngulik CSS Grid, Bento Span, & Container Query (@container/card)" />

## 2. Trik CSS Grid yang Wajib Dikulik

### Trik A: Grid Responsif Mobile-First (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`)

```tsx
<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
  <div className="rounded-xl border border-slate-200 bg-white p-5">KPI 1</div>
  <div className="rounded-xl border border-slate-200 bg-white p-5">KPI 2</div>
  <div className="rounded-xl border border-slate-200 bg-white p-5">KPI 3</div>
  <div className="rounded-xl border border-slate-200 bg-white p-5">KPI 4</div>
</div>
```

### Trik B: Auto-Fit Grid Tanpa Media Query!

Mau grid yang otomatis menambah kolom sebanyak mungkin selama tiap kartu minimal `240px`? Pakai `auto-fit`:

```tsx
<div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-5">
  {/* Otomatis 1, 2, 3, atau 4 kolom sesuai lebar ruang tersedia */}
</div>
```

### Trik C: Bento Grid Asimetris (`col-span-*`, `row-span-*`, `grid-flow-dense`)

Layout modern landing page & dashboard memakai **Bento Grid**: satu kartu utama memakan 2 kolom dan 2 baris, dikelilingi kartu-kartu kecil yang mengisi celah kosong secara rapat!

```tsx
<div className="grid grid-cols-1 gap-4 md:grid-cols-4 md:auto-rows-[160px] grid-flow-dense">
  {/* Kartu Hero besar: 2 kolom x 2 baris */}
  <div className="rounded-2xl bg-linear-135 from-indigo-600 to-violet-700 p-6 text-white md:col-span-2 md:row-span-2">
    <h3 className="text-xl font-bold">Analitik Real-Time</h3>
    <p className="mt-2 text-sm text-white/80">Pantau performa bisnis dalam satu layar.</p>
  </div>
  <div className="rounded-2xl border border-slate-200 bg-white p-5 md:col-span-2">Grafik Traffic</div>
  <div className="rounded-2xl border border-slate-200 bg-white p-5">Uptime 99.98%</div>
  <div className="rounded-2xl border border-slate-200 bg-white p-5">Latensi 12 ms</div>
</div>
```

### Trik D: Menyejajarkan Isi Kartu Berbeda Panjang dengan `subgrid`

Pernah lihat 3 kartu bersebelahan di mana Kartu 1 judulnya 1 baris dan Kartu 2 judulnya 2 baris sehingga garis deskripsi mereka berantakan? Dengan **`grid-rows-subgrid row-span-3`**, tiap baris anak di semua kartu otomatis sejajar presisi!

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
        Pelajari
      </button>
    </article>
  ))}
</div>
```

### Trik E: Tengah Sempurna 1 Baris (`grid place-items-center`)

Lebih ringkas dari `flex items-center justify-center`: cukup tulis **`grid place-items-center`**!

## 3. Built-in Container Queries (`@container`) di Tailwind CSS v4

Media query (`md:`, `lg:`) melihat lebar **layar browser**, sedangkan **Container Query** melihat lebar **wadah komponennya sendiri**!

1. Pasang `@container` (atau named `@container/card`) pada pembungkus.
2. Gunakan `@xs:`, `@sm:`, `@md:`, `@lg:` (atau `@md/card:`) serta `@max-sm:` untuk batas maksimal:

```tsx
export function ProductCard() {
  return (
    <div className="@container/card rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-col gap-4 @md/card:flex-row @md/card:items-center">
        <div className="aspect-video w-full rounded-xl bg-indigo-100 @md/card:size-28 @md/card:shrink-0" />
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="truncate text-base font-semibold text-slate-900">
            Mechanical Keyboard 75%
          </h3>
          <p className="line-clamp-2 text-sm text-slate-500 @max-xs/card:hidden">
            Hot-swappable switch dengan casing aluminium CNC.
          </p>
          <p className="pt-1 text-base font-bold text-indigo-600 tabular-nums">Rp 750.000</p>
        </div>
      </div>
    </div>
  )
}
```

## Referensi Dokumentasi Resmi

- [Grid Template Columns, Span, & Subgrid](https://tailwindcss.com/docs/grid-template-columns)
- [Container Queries in Tailwind CSS v4](https://tailwindcss.com/docs/responsive-design#container-queries)

## Challenge

### Challenge 1: Layout 12-Kolom (Konten 8 Kolom + Sidebar 4 Kolom)

Buat layout blog dengan `grid grid-cols-1 gap-8 lg:grid-cols-12` di mana artikel menempati `lg:col-span-8` dan sidebar daftar isi menempati `lg:col-span-4`.

<details>
<summary>Lihat solusi</summary>

```tsx
<div className="mx-auto max-w-6xl grid grid-cols-1 gap-8 p-6 lg:grid-cols-12">
  <article className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6">
    Isi Artikel Utama
  </article>
  <aside className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-6">
    Daftar Isi & Artikel Terkait
  </aside>
</div>
```

</details>

### Challenge 2: Sembunyikan Deskripsi Saat Container Sempit dengan `@max-sm:`

Bagaimana menulis class Tailwind agar paragraf deskripsi otomatis hilang ketika lebar container-nya di bawah `@sm` (`24rem`)?

<details>
<summary>Lihat solusi</summary>

```tsx
<div className="@container rounded-xl border border-slate-200 p-4">
  <h3 className="font-semibold">Judul Kartu</h3>
  <p className="mt-1 text-sm text-slate-500 @max-sm:hidden">
    Deskripsi otomatis disembunyikan saat container lebih sempit dari 24rem.
  </p>
</div>
```

</details>

## Ringkasan

- Gunakan CSS Grid untuk layout 2 dimensi: `grid-cols-*`, `col-span-*` / `row-span-*` (Bento Grid), `auto-fit`, `grid-rows-subgrid`, dan `grid place-items-center`.
- **Container Queries (`@container`, `@md/card:`, `@max-sm:`)** membuat komponen yang sama otomatis beradaptasi baik saat ditaruh di sidebar sempit maupun area konten lebar.

Lanjut ke [Ngulik Positioning (`relative`, `absolute`, `fixed`, `sticky`), Z-Index, dan Overlay](/blog/tailwind4-dasar-05-ngulik-positioning-sticky-zindex).
