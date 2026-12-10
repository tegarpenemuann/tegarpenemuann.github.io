---
title: "Pengenalan Tailwind CSS v4: Oxide Engine, CSS-First, dan Setup Vite"
---

# Pengenalan Tailwind CSS v4: Oxide Engine, CSS-First, dan Setup Vite

**Tailwind CSS v4** adalah framework CSS utility-first modern berbasis **Oxide Engine** (Rust + Lightning CSS) yang langsung bekerja secara **CSS-first**: cukup satu baris `@import "tailwindcss";`, konfigurasi tema langsung di CSS memakai `@theme`, deteksi file otomatis, dan build super cepat. Di seri 12 bagian *learning by doing* ini, kita langsung praktik ngulik dari setup Vite, Box Model, Flexbox, CSS Grid, Positioning, Tipografi/OKLCH, Form modern, hingga membangun **SaaS Analytics Dashboard responsif** lengkap dengan Design System, Dark Mode, dan komponen UI interaktif.

## Kenapa Belajar Tailwind CSS v4?

- **Setup minimal & cepat**: satu plugin Vite (`@tailwindcss/vite`) dan satu baris `@import "tailwindcss";` langsung siap pakai.
- **Konfigurasi CSS-First**: semua token warna, font, dan breakpoint ditulis langsung di CSS lewat `@theme`, otomatis menjadi utility class dan CSS variable.
- **Fitur CSS modern bawaan**: palet warna **OKLCH**, dynamic spacing, **Container Queries (`@container`)**, `has-*`, `starting:`, dan 3D Transforms tersedia langsung tanpa plugin tambahan.
- **Deteksi template otomatis**: Tailwind memindai file proyek secara otomatis dan hanya meng-compile class yang benar-benar kamu pakai.

## Setup Tailwind CSS v4 dengan Vite + ReactTS

Cara resmi dan tercepat di v4 untuk proyek Vite adalah menggunakan plugin **`@tailwindcss/vite`** (tidak lagi membutuhkan `postcss.config.js` maupun `autoprefixer`!).

1. Buat proyek Vite React + TypeScript baru (atau gunakan proyek yang sudah ada):

```bash
npm create vite@latest tailwind4-saas -- --template react-ts
cd tailwind4-saas
npm install
```

2. Pasang `tailwindcss` dan `@tailwindcss/vite`:

```bash
npm install tailwindcss @tailwindcss/vite
```

3. Daftarkan plugin di `vite.config.ts`:

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()]
})
```

4. Buka `src/index.css`, hapus isi lama, dan tulis satu baris saja:

```css
@import "tailwindcss";
```

5. Jalankan dev server:

```bash
npm run dev
```

> **Catatan framework lain**: jika kamu memakai Next.js atau bundler yang masih berbasis PostCSS, pasang `@tailwindcss/postcss` lalu daftarkan `"@tailwindcss/postcss": {}` di `postcss.config.mjs`. Untuk proyek tanpa bundler, tersedia `@tailwindcss/cli`.

## Uji Komponen Utility-First Pertamamu

Edit `src/App.tsx` untuk membuktikan Tailwind CSS v4 aktif:

```tsx
export default function App() {
  return (
    <main className="min-h-dvh bg-slate-950 text-slate-100 grid place-items-center p-6">
      <section className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-xl">
        <span className="inline-flex items-center rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300 ring-1 ring-inset ring-indigo-500/30">
          Tailwind CSS v4
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">
          Halo dari Oxide Engine!
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          Setup satu baris CSS, deteksi class otomatis, dan rebuild instan dalam milidetik.
        </p>
        <button
          type="button"
          className="mt-6 w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
        >
          Mulai Belajar
        </button>
      </section>
    </main>
  )
}
```

<TwPreview demo="oxide-card" caption="Preview Hasil: Kartu Pertama dengan Tailwind CSS v4" />

## Cara Kerja Automatic Content Detection & `@source`

Di v4, Tailwind memindai seluruh file proyek secara otomatis sambil mengabaikan `.gitignore`, `node_modules`, dan file biner (gambar/font). Jika kamu memakai UI library eksternal di `node_modules` yang mengandung class Tailwind, cukup tambahkan satu baris `@source` di `src/index.css`:

```css
@import "tailwindcss";
@source "../node_modules/@my-org/ui-kit";
```

## Referensi Dokumentasi Resmi

- [Tailwind CSS v4 Installation (Vite)](https://tailwindcss.com/docs/installation/using-vite)
- [Tailwind CSS v4.0 Official Release Notes](https://tailwindcss.com/blog/tailwindcss-v4)
- [Detecting Classes in Source Files (`@source`)](https://tailwindcss.com/docs/detecting-classes-in-source-files)

## Challenge

### Challenge 1: Verifikasi Zero-Config & Live Rebuild

Jalankan `npm run dev`, ubah `bg-indigo-600` pada tombol menjadi `bg-emerald-600` dan `hover:bg-emerald-500`, lalu periksa tab Network / DevTools browser bahwa CSS hanya berisi utility class yang benar-benar kamu pakai.

<details>
<summary>Lihat solusi</summary>

```tsx
<button
  type="button"
  className="mt-6 w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
>
  Mulai Belajar
</button>
```

Tailwind CSS v4 menghasilkan CSS secara *on-demand*: hanya class yang muncul di source code yang di-compile ke bundle akhir.

</details>

### Challenge 2: Kenapa Tailwind v4 Tidak Lagi Membutuhkan `autoprefixer`?

Jelaskan komponen di dalam Tailwind CSS v4 yang menggantikan kebutuhan `postcss-import` dan `autoprefixer`.

<details>
<summary>Lihat solusi</summary>

Tailwind CSS v4 menyertakan **Lightning CSS** secara bawaan di dalam engine-nya, yang otomatis menangani `@import` bundling, CSS nesting, vendor prefixing, dan transformasi fitur CSS modern (seperti warna OKLCH fallback) tanpa plugin PostCSS tambahan.

</details>

## Ringkasan

- Tailwind CSS v4 memakai **Oxide Engine** + **Lightning CSS** untuk build super cepat langsung dari file CSS.
- Cukup pasang `tailwindcss` + `@tailwindcss/vite` dan tulis `@import "tailwindcss";` di `src/index.css`.
- Deteksi class berjalan otomatis dan bisa diperluas ke paket eksternal lewat `@source`.

Lanjut ke [Ngulik Box Model, Dynamic Spacing, Sizing, Aspect Ratio, dan Overflow](/blog/tailwind4-dasar-02-ngulik-box-model-spacing-sizing).
