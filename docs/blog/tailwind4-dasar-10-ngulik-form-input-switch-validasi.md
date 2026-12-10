---
title: "Ngulik Form Modern: Input Ikon, Floating Label, Toggle Switch, File Input, dan Validasi CSS"
---

# Ngulik Form Modern: Input Ikon, Floating Label, Toggle Switch, File Input, dan Validasi CSS

Form bawaan browser terlihat membosankan dan berbeda-beda antar OS. Dengan Tailwind CSS v4, kita bisa menyulap form standar menjadi komponen modern (**Floating Label**, **Toggle Switch murni CSS**, **Styled File Input**, **Radio Card**, dan **Validasi Real-Time**) tanpa library UI berat!

## 1. Playground Interaktif: Coba Floating Label, Toggle Switch, & File Input

Ketik di input Floating Label (coba hapus semua teksnya untuk melihat label turun otomatis!), klik Toggle Switch, dan coba pilih file di bawah ini:

<TwPreview demo="form-lab" caption="Playground Live: Ngulik Floating Label, Toggle Switch, & Styled File Input" />

## 2. Floating Label Murni CSS (`peer` + `peer-placeholder-shown:`)

Trik cerdasnya: beri `placeholder=" "` (satu spasi) pada `<input className="peer">` lalu atur posisi `<label>` saat `peer-placeholder-shown:` (input kosong) vs `peer-focus:` (input aktif)!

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
    Nama Lengkap
  </label>
</div>
```

## 3. Toggle Switch Aksesibel Murni CSS (`sr-only peer` + `peer-checked:`)

Tetap memakai `<input type="checkbox">` asli (sehingga 100% aksesibel lewat keyboard `Space` dan screen reader!), tetapi divisualisasikan sebagai switch geser:

```tsx
<label className="inline-flex cursor-pointer items-center gap-3">
  <span className="relative inline-flex h-6 w-11 items-center">
    <input type="checkbox" className="peer sr-only" />
    {/* Track switch */}
    <span className="h-6 w-11 rounded-full bg-slate-300 transition-colors peer-checked:bg-indigo-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-indigo-500" />
    {/* Bulatan geser */}
    <span className="absolute left-0.5 size-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5" />
  </span>
  <span className="text-sm font-medium text-slate-700">Aktifkan Notifikasi Email</span>
</label>
```

## 4. Menata Tombol Upload File dengan Variant `file:*`

Tidak perlu menyembunyikan input file hanya demi tampilan rapi! Gunakan variant **`file:`**:

```tsx
<input
  type="file"
  accept="image/png,image/jpeg,image/webp"
  className="block w-full text-sm text-slate-500 file:mr-4 file:cursor-pointer file:rounded-xl file:border-0 file:bg-indigo-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
/>
```

## 5. `accent-*`, `caret-*`, dan Validasi `user-invalid:`

- **`accent-indigo-600`**: langsung mewarnai checkbox, radio button, dan range slider native browser sesuai warna brand!
- **`caret-indigo-600`**: mewarnai kursor ketik teks di dalam input.
- **`user-invalid:`** (lebih ramah UX dibanding `invalid:`!): hanya menandai border merah **setelah** user berinteraksi/mengetik, bukan langsung merah saat halaman baru dibuka!

```tsx
<div className="space-y-1.5">
  <label htmlFor="pw" className="block text-sm font-medium text-slate-700">
    Password (min. 8 karakter)
  </label>
  <input
    id="pw"
    type="password"
    required
    minLength={8}
    className="peer w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm caret-indigo-600 focus:border-indigo-600 focus:outline-none user-invalid:border-rose-500 user-invalid:text-rose-700"
  />
  <p className="hidden text-xs text-rose-600 peer-user-invalid:block">
    Password harus minimal 8 karakter.
  </p>
</div>
```

## Referensi Dokumentasi Resmi

- [Styling File Inputs (`file:*`) & Placeholders](https://tailwindcss.com/docs/hover-focus-and-other-states#file-input-buttons)
- [Accent Color & Caret Color](https://tailwindcss.com/docs/accent-color)
- [Form Validation Pseudo-Classes (`user-invalid:`)](https://tailwindcss.com/docs/hover-focus-and-other-states#form-states)

## Challenge

### Challenge 1: Buat Input Search dengan Tombol "Cari" Menyatu di Kanan

Bangun grup input + tombol pencarian yang menyatu rapi di dalam satu pembungkus `flex rounded-xl border border-slate-300 focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-600/20`.

<details>
<summary>Lihat solusi</summary>

```tsx
<form className="flex max-w-md overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-600/20">
  <input
    type="search"
    placeholder="Cari komponen Tailwind..."
    className="min-w-0 flex-1 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
  />
  <button
    type="submit"
    className="bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-500"
  >
    Cari
  </button>
</form>
```

</details>

### Challenge 2: Kenapa `user-invalid:` Lebih Baik daripada `invalid:` untuk Form?

Jelaskan perbedaan perilaku visual antara `invalid:border-rose-500` dan `user-invalid:border-rose-500` pada field `required`.

<details>
<summary>Lihat solusi</summary>

`invalid:` langsung aktif sejak halaman pertama kali dimuat (sebelum user sempat mengetik apa pun!) sehingga seluruh form `required` langsung berwarna merah. Sebaliknya, `user-invalid:` hanya aktif setelah user benar-benar mengetik atau berpindah fokus dari input tersebut dengan nilai yang salah.

</details>

## Ringkasan

- Floating Label (`peer-placeholder-shown:`), Toggle Switch (`sr-only peer` + `peer-checked:translate-x-5`), dan tombol upload (`file:*`) bisa dibangun murni dengan Tailwind CSS v4.
- Gunakan `focus-within:`, `accent-*`, `caret-*`, dan `user-invalid:` untuk pengalaman mengisi form yang modern dan ramah pengguna.

Lanjut ke [Studi Kasus Nyata: Membangun SaaS Analytics Dashboard Responsif dengan Tailwind CSS v4](/blog/tailwind4-dasar-11-studi-kasus-saas-dashboard).
