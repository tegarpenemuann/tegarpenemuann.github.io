---
title: "Pengenalan ReactTS: Setup Vite, Struktur Proyek, dan Komponen Pertama"
---

# Pengenalan ReactTS: Setup Vite, Struktur Proyek, dan Komponen Pertama

React adalah library JavaScript untuk membangun antarmuka pengguna berbasis komponen, sedangkan TypeScript menambahkan sistem tipe statis di atas JavaScript. Menggabungkan keduanya (**ReactTS**) membantu kamu menangkap bug lebih awal sebelum kode jalan di browser, sekaligus membuat refactoring jauh lebih aman.

## Kenapa React + TypeScript?

Beberapa keuntungan utama memakai TypeScript di proyek React:

- **Deteksi error lebih cepat**: typo nama prop, tipe data yang salah, atau akses properti dari nilai `undefined` langsung terlihat di editor.
- **Autocomplete yang akurat**: editor tahu persis props, event, dan state apa saja yang tersedia.
- **Dokumentasi hidup**: definisi tipe pada props dan API response memudahkan tim memahami kontrak komponen tanpa menebak-nebak.
- **Refactor lebih percaya diri**: mengubah nama properti atau struktur data akan langsung menyorot semua komponen yang terdampak.


## Setup Proyek dengan Vite

Pastikan Node.js (disarankan versi LTS 20+) sudah terpasang:

```bash
node -v
npm -v
```

Buat proyek React + TypeScript menggunakan Vite:

```bash
npm create vite@latest belajar-reactts -- --template react-ts
cd belajar-reactts
npm install
npm run dev
```

Setelah `npm run dev` berjalan, buka URL lokal yang ditampilkan di terminal (biasanya `http://localhost:5173`).


## Struktur Proyek dan `tsconfig.json`

Struktur folder dasar dari template `react-ts`:

```text
belajar-reactts/
├── index.html
├── package.json
├── tsconfig.json
├── tsconfig.app.json
├── vite.config.ts
└── src/
    ├── main.tsx
    ├── App.tsx
    └── App.css
```

Hal penting yang perlu diketahui:

- **Ekstensi `.tsx` vs `.ts`**: gunakan `.tsx` untuk file yang mengandung JSX (komponen React), dan `.ts` untuk file TypeScript murni (helper, tipe, API client).
- **`src/main.tsx`**: titik masuk aplikasi yang me-render komponen `<App />` ke elemen `#root` di `index.html`.
- **`tsconfig.app.json`**: mengatur compiler TypeScript, termasuk `"strict": true` dan `"jsx": "react-jsx"`.

Aktifkan mode ketat (`"strict": true`) sejak awal agar kamu mendapat manfaat penuh dari pengecekan tipe.


## TSX dan Komponen Pertama

Komponen React modern ditulis sebagai fungsi biasa yang mengembalikan JSX. Contoh `src/App.tsx`:

```tsx
function Greeting() {
  const name: string = 'Tegar'
  const year: number = 2026

  return (
    <section>
      <h1>Halo, {name}!</h1>
      <p>Selamat belajar React + TypeScript di tahun {year}.</p>
    </section>
  )
}

export default function App() {
  return (
    <main>
      <Greeting />
    </main>
  )
}
```

Beberapa aturan dasar TSX:

- Nama komponen **wajib diawali huruf kapital** (`Greeting`, bukan `greeting`).
- Ekspresi JavaScript/TypeScript di dalam markup ditulis di dalam kurung kurawal `{...}`.
- Atribut HTML tertentu memakai camelCase di React, misalnya `className` (bukan `class`) dan `htmlFor` (bukan `for`).
- Setiap komponen harus mengembalikan satu root element (atau Fragment `<>...</>`).


## Challenge

### Challenge 1: Buat Proyek dan Komponen Profil

Buat proyek Vite ReactTS bernama `profil-reactts`, lalu buat komponen `ProfileCard` yang menampilkan nama, peran, dan status belajar kamu.

<details>
<summary>Lihat solusi</summary>

Buat proyek:

```bash
npm create vite@latest profil-reactts -- --template react-ts
cd profil-reactts
npm install
npm run dev
```

Isi `src/App.tsx`:

```tsx
function ProfileCard() {
  const name = 'Tegar Penemuan'
  const role = 'Fullstack Developer'
  const isLearning = true

  return (
    <article>
      <h2>{name}</h2>
      <p>Peran: {role}</p>
      <p>Status: {isLearning ? 'Sedang belajar ReactTS' : 'Siap produksi'}</p>
    </article>
  )
}

export default function App() {
  return (
    <main>
      <ProfileCard />
    </main>
  )
}
```

</details>

### Challenge 2: Eksperimen Type Safety

Coba buat variabel `const count: number = '10'` di dalam komponen lalu lihat error yang muncul. Perbaiki agar valid dan tampilkan hasil `count * 2`.

<details>
<summary>Lihat solusi</summary>

TypeScript akan menolak `'10'` karena bertipe `string`, bukan `number`. Perbaikannya:

```tsx
function CounterPreview() {
  const count: number = 10

  return <p>Hasil kali dua: {count * 2}</p>
}
```

</details>


## Ringkasan

- ReactTS menggabungkan model komponen React dengan type safety TypeScript.
- Gunakan `npm create vite@latest nama-app -- --template react-ts` untuk setup cepat.
- Pakai `.tsx` untuk file berisi JSX dan `.ts` untuk kode TypeScript tanpa JSX.
- Pastikan `"strict": true` aktif agar bug tertangkap sejak di editor.

Lanjut ke [Props, Type vs Interface, dan Komposisi Komponen](/blog/reactts-dasar-02-props-komponen).
