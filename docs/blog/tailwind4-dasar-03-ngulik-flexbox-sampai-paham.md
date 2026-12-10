---
title: "Ngulik Flexbox Sampai Paham: justify-*, items-*, flex-1, shrink-0, order, dan Pola Nyata"
---

# Ngulik Flexbox Sampai Paham: `justify-*`, `items-*`, `flex-1`, `shrink-0`, `order`, dan Pola Nyata

Kalau ada satu skill CSS yang dipakai di **90% komponen UI**, itu adalah **Flexbox**. Banyak orang hafal `flex items-center justify-between`, tetapi bingung saat teks panjang membuat ikon penyok, saat ingin satu tombol menempel di kanan, atau saat membuat sticky footer. Di bagian ini kita ngulik Flexbox sampai benar-benar paham!

## 1. Playground Interaktif Flexbox: Coba Semua Kombinasi!

Klik tombol `Direction`, `Justify`, `Align`, `flex-wrap`, dan `Box 2: flex-1` di bawah ini untuk melihat langsung efek setiap class Tailwind pada posisi kotak:

<TwPreview demo="flexbox-lab" caption="Playground Live: Ngulik Flexbox (Direction, Justify, Align, Wrap, & flex-1)" />

## 2. Main Axis vs Cross Axis (Kunci Tidak Pernah Tertukar!)

Selalu ingat dua aturan sederhana ini:

- Saat **`flex-row`** (default, mendatar):
  - **`justify-*`** mengatur posisi **horizontal** (kiri -> tengah -> kanan).
  - **`items-*`** mengatur posisi **vertikal** (atas -> tengah -> bawah).
- Saat **`flex-col`** (menurun): arah sumbu **berputar 90 derajat**!
  - **`justify-*`** sekarang mengatur posisi **vertikal**.
  - **`items-*`** sekarang mengatur posisi **horizontal**.

### Perbandingan 6 Nilai `justify-*`

| Utility | Hasil Susunan | Contoh Pakai |
|---|---|---|
| `justify-start` | Semua rapat di awal | Daftar tag / filter chip |
| `justify-center` | Semua berkumpul di tengah | Tombol CTA di hero |
| `justify-end` | Semua rapat di ujung kanan | Tombol `Batal` & `Simpan` di footer modal |
| `justify-between` | Item pertama di ujung kiri, terakhir di ujung kanan | Navbar (logo kiri, menu kanan) |
| `justify-around` | Ruang kiri-kanan tiap item sama (ujung setengah) | Tab bar sederhana |
| `justify-evenly` | Semua jarak termasuk tepi kiri-kanan persis sama | Baris 3 statistik seimbang |

## 3. Trik Flexbox yang Sering Dipakai di Dunia Nyata

### Trik A: Dorong Satu Item ke Ujung Kanan dengan `ml-auto` (atau `ms-auto`)

Tidak perlu membungkus 2 grup `<div>` tambahan hanya untuk memisahkan tombol Logout ke ujung kanan!

```tsx
<nav className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3">
  <span className="font-bold text-indigo-600">Brand</span>
  <a href="#" className="text-sm text-slate-600 hover:text-slate-900">Dashboard</a>
  <a href="#" className="text-sm text-slate-600 hover:text-slate-900">Proyek</a>
  {/* ms-auto mendorong tombol ini langsung mentok ke ujung kanan! */}
  <button type="button" className="ms-auto rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">
    Keluar
  </button>
</nav>
```

### Trik B: `flex-1` vs `flex-auto` vs `flex-none` dan Anti-Penyok `shrink-0`

- **`flex-1`** (`flex: 1 1 0%`): elemen mengambil seluruh sisa ruang secara adil tanpa peduli ukuran awalnya.
- **`shrink-0`**: **WAJIB** dipasang pada avatar, ikon, atau badge di dalam flex row agar tidak pernah terhimpit/gepeng ketika teks di sebelahnya sangat panjang!
- **`min-w-0`**: **WAJIB** dipasang pada parent flex teks agar `truncate` (`...`) bekerja!

```tsx
<div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
  <div className="size-10 shrink-0 rounded-full bg-indigo-600 grid place-items-center text-xs font-bold text-white">
    AP
  </div>
  <div className="min-w-0 flex-1">
    <p className="truncate text-sm font-semibold text-slate-900">
      Alya Putri dengan Nama Sangat Panjang Sekali Supaya Terpotong Rapi
    </p>
    <p className="truncate text-xs text-slate-500">alya.putri.engineering@company.co.id</p>
  </div>
  <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
    Aktif
  </span>
</div>
```

### Trik C: Sticky Footer Halaman Penuh (`min-h-dvh flex flex-col`)

Footer selalu nempel di bawah layar meskipun isi halaman cuma 2 baris, dan ikut turun normal saat konten panjang:

```tsx
<div className="min-h-dvh flex flex-col">
  <header className="border-b border-slate-200 p-4">Header</header>
  <main className="flex-1 p-6">Konten utama yang mendorong footer ke bawah</main>
  <footer className="border-t border-slate-200 p-4 text-sm text-slate-500">Footer</footer>
</div>
```

### Trik D: Tukar Urutan Visual di Desktop vs Mobile dengan `order-*`

```tsx
{/* Di mobile: gambar di atas (order-1), teks di bawah (order-2). Di desktop: teks kiri, gambar kanan! */}
<section className="flex flex-col gap-6 md:flex-row md:items-center">
  <div className="order-2 md:order-1 md:flex-1">
    <h2 className="text-2xl font-bold">Judul Fitur</h2>
    <p className="mt-2 text-slate-600">Penjelasan fitur unggulan produk.</p>
  </div>
  <div className="order-1 md:order-2 md:flex-1 aspect-video rounded-2xl bg-indigo-100" />
</section>
```

### Trik E: Sejajarkan Tombol di Bawah Kartu (`flex-col` + `mt-auto`)

Saat 3 kartu punya panjang deskripsi berbeda, buat tiap kartu `flex flex-col` dan beri `mt-auto` pada tombol di bawahnya sehingga semua tombol sejajar rata di garis bawah!

```tsx
<div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5">
  <h3 className="font-semibold">Paket Starter</h3>
  <p className="mt-2 text-sm text-slate-500">Deskripsi pendek.</p>
  <button type="button" className="mt-auto pt-4 w-full rounded-xl bg-indigo-600 py-2 text-sm font-semibold text-white">
    Pilih Paket
  </button>
</div>
```

## Referensi Dokumentasi Resmi

- [Flex Direction & Flex Wrap](https://tailwindcss.com/docs/flex-direction)
- [Justify Content & Align Items](https://tailwindcss.com/docs/justify-content)
- [Flex Grow, Shrink, & Order](https://tailwindcss.com/docs/flex)

## Challenge

### Challenge 1: Perbaiki Bug `truncate` Tidak Bekerja di Flex Row

Pada potongan berikut, teks panjang mendorong badge keluar layar dan tidak mau terpotong `...`. Perbaiki class-nya:

```tsx
<div className="flex items-center gap-3 w-72 border border-slate-200 p-3">
  <div className="size-8 rounded-full bg-indigo-600" />
  <div className="flex-1">
    <p className="truncate">Notifikasi pesanan berhasil dikirim ke alamat rumah</p>
  </div>
</div>
```

<details>
<summary>Lihat solusi</summary>

Tambahkan `shrink-0` pada lingkaran avatar dan **`min-w-0`** pada pembungkus `flex-1`:

```tsx
<div className="flex items-center gap-3 w-72 border border-slate-200 p-3">
  <div className="size-8 shrink-0 rounded-full bg-indigo-600" />
  <div className="min-w-0 flex-1">
    <p className="truncate">Notifikasi pesanan berhasil dikirim ke alamat rumah</p>
  </div>
</div>
```

Secara default flex item memiliki `min-width: auto` sehingga menolak menyusut lebih kecil dari panjang teksnya; `min-w-0` mengizinkan `truncate` bekerja.

</details>

### Challenge 2: Buat Split Action Bar dengan 1 Tombol Kiri dan 2 Tombol Kanan

Gunakan `flex items-center gap-2` + `ms-auto` untuk meletakkan tombol `"Hapus"` di kiri dan tombol `"Batal"` + `"Simpan"` berdekatan di ujung kanan.

<details>
<summary>Lihat solusi</summary>

```tsx
<div className="flex items-center gap-2 border-t border-slate-200 pt-4">
  <button type="button" className="text-sm font-medium text-rose-600">Hapus</button>
  <button type="button" className="ms-auto rounded-lg border border-slate-200 px-3 py-1.5 text-sm">Batal</button>
  <button type="button" className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white">Simpan</button>
</div>
```

</details>

## Ringkasan

- Pahami perputaran sumbu `flex-row` vs `flex-col` agar tidak pernah tertukar antara `justify-*` dan `items-*`.
- Kuasai kombinasi ampuh: `ms-auto` / `mt-auto`, `shrink-0` (anti-penyok), `min-w-0` + `truncate`, `min-h-dvh flex flex-col` (sticky footer), dan `order-*` untuk urutan responsif.

Lanjut ke [Ngulik CSS Grid, Bento Grid, Subgrid, dan Built-in Container Queries](/blog/tailwind4-dasar-04-ngulik-css-grid-bento-container).
