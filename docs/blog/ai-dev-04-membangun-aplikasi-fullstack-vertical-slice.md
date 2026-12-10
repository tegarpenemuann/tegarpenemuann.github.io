---
title: "Membangun Aplikasi Fullstack Bersama AI: Vertical Slice Workflow, Minimal Diff, & Design-to-Code"
---

# Membangun Aplikasi Fullstack Bersama AI: Vertical Slice Workflow, Minimal Diff, & Design-to-Code

Momen paling menentukan dalam vibecoding adalah saat mulai menulis kode produksi. Banyak proyek vibecoding gagal di tengah jalan karena developer meminta AI membangun 15 fitur sekaligus dalam satu prompt hingga kodenya kusut. Di bagian ini kita mempraktikkan **Vertical Slice Workflow**, **Minimal Diff Discipline**, dan **Visual Verification Loop**.

## 1. Vertical Slice Workflow: Rahasia Membangun Cepat Tanpa Berantakan

Jangan minta AI: *"Buat semua 8 tabel, 20 endpoint, dan 12 halaman dashboard sekaligus."*
Pecah aplikasi menjadi **Vertical Slices**, yaitu potongan kecil fungsional dari ujung ke ujung (**DB Migration -> Backend Endpoint -> Frontend Page -> Test -> Build Check**):

```text
Slice 1: Setup kerangka proyek + Health Check + DB connection (Verifikasi: curl 200)
Slice 2: Auth Register + Login (HttpOnly Cookie) + Guard Frontend (Verifikasi: test auth lulus)
Slice 3: CRUD Todo (List + Create + Toggle + Delete) + UI (Verifikasi: e2e jalan di browser)
Slice 4: Upload Avatar Multipart + Live Preview (Verifikasi: upload & tampil sukses)
Slice 5: Polishing, Load Test k6, & Dockerize
```

Kenapa Vertical Slice jauh lebih unggul?
- **Review diff mudah**: tiap slice hanya menyentuh 4-8 file, bisa di-review manusia dalam 3 menit.
- **Feedback instan**: jika kontrak JSON antara Go backend dan Vue/React frontend tidak cocok, langsung ketahuan di Slice 2, bukan setelah 40 file selesai dibuat!
- **Commit rapi**: setiap slice yang sudah lulus build + test langsung di-commit sebagai checkpoint aman (`git reset` mudah bila slice berikutnya meleset).

## 2. Disiplin Minimal Diff (Anti Over-Engineering)

Secara alami, LLM sering "terlalu rajin": saat diminta memperbaiki 1 bug atau menambah 1 tombol, AI kadang ikut me-refactor nama variabel di 5 file lain, membuat 3 layer interface baru, atau menambahkan library npm yang tidak perlu.

Pasang pagar **Minimal Diff** di prompt atau `SKILL.md` kamu:

```text
Aturan implementasi untuk task ini:
- Ubah HANYA file yang relevan dengan fitur filter status Todo.
- Jangan me-refactor kode existing yang tidak terkait agar git diff tetap bersih.
- Jangan menginstal dependency npm/Go baru tanpa persetujuan saya.
- Jika menemukan bug di luar scope, cukup catat sebagai catatan singkat di akhir jawaban tanpa mengeditnya dulu.
```

## 3. Menjaga Sinkronisasi Kontrak Fullstack (Backend <-> Frontend)

Sumber bug nomor 1 saat membangun fullstack dengan AI adalah perbedaan nama field (backend mengirim `created_at` snake_case, frontend membaca `createdAt` camelCase!).

Pola jitu agar 100% sinkron:
1. Jadikan **Backend DTO / OpenAPI Swagger** sebagai *single source of truth*.
2. Saat menyuruh AI membangun halaman frontend, selalu sertakan path file DTO backend:
   *"Baca response struct di `internal/delivery/http/dto/todo_dto.go`, lalu buat interface TypeScript & Axios service di `frontend/src/services/todoService.ts` yang cocok 100% dengan field JSON tersebut."*

## 4. Design-to-Code & Visual Verification di Frontend

Supaya frontend hasil vibecoding tidak terlihat kaku atau berantakan di layar HP:
1. **Berikan Design System Tokens terlebih dahulu** (warna utama, radius, font, dark mode tokens di Tailwind v4 `@theme` atau CSS variables).
2. **Minta AI memverifikasi langsung di Browser** (via Browser Subagent / Chrome DevTools MCP / Playwright):
   - Buka `localhost:5173` di ukuran desktop (`1280px`) dan mobile (`375px`).
   - Pastikan **0 error di Browser Console** dan **0 failed network request (4xx/5xx)**.
   - Uji interaksi nyata (klik tombol, submit form, cek empty state dan loading state).

## Referensi Resmi & Bacaan Lanjutan

- [Martin Fowler: Vertical Slice Architecture](https://martinfowler.com/bliki/VerticalSlice.html)
- [Playwright / Browser Automation for AI Verification](https://playwright.dev/docs/intro)

## Challenge

### Challenge 1: Pecah Aplikasi "Expense Tracker" Menjadi 4 Vertical Slices

Kamu ingin membangun aplikasi pencatat keuangan (Auth, Kategori, Transaksi Pemasukan/Pengeluaran, dan Laporan Grafik Bulanan) bersama AI. Susun 4 Vertical Slices berurutan lengkap dengan kriteria verifikasi tiap slice.

<details>
<summary>Lihat solusi</summary>

1. **Slice 1 (Fondasi & Auth)**: Setup proyek + Docker Postgres + Register/Login `HttpOnly` Cookie + Protected Route -> *Verifikasi*: login sukses, reload halaman tetap login, `go test` & `npm run build` lulus.
2. **Slice 2 (CRUD Transaksi Inti)**: Tabel `transactions` + API CRUD + halaman daftar & tambah transaksi -> *Verifikasi*: tambah/edit/hapus transaksi tersimpan di DB dan tampil akurat di UI.
3. **Slice 3 (Kategori, Filter Bulan, & Ringkasan Saldo)**: Relasi kategori + query agregasi `SUM` per bulan + filter UI -> *Verifikasi*: total pemasukan/pengeluaran cocok dengan data DB.
4. **Slice 4 (Grafik Bulanan & Export CSV Report)**: Endpoint ringkasan tren + visualisasi chart + tombol export CSV -> *Verifikasi*: cek tampilan mobile & desktop di browser tanpa console error.

</details>

### Challenge 2: Kenapa Wajib Melakukan `git commit` Setelah Setiap Vertical Slice Lolos Verifikasi?

Apa manfaat strategis melakukan commit kecil per slice ketika bekerja bersama Coding Agent?

<details>
<summary>Lihat solusi</summary>

Setiap commit yang terverifikasi menjadi **save point aman**. Jika pada slice berikutnya AI mengambil arah arsitektur yang salah atau merusak banyak file, kamu cukup menjalankan `git checkout .` / `git restore` dalam 1 detik untuk kembali ke kondisi bersih tanpa kehilangan progres slice-slice sebelumnya.

</details>

## Ringkasan

- Bangun aplikasi lewat **Vertical Slices kecil** (DB -> API -> UI -> Test -> Commit), bukan satu prompt raksasa.
- Terapkan disiplin **Minimal Diff**, jadikan DTO backend sebagai *source of truth* tipe frontend, dan selalu lakukan **verifikasi visual + console di browser**.

Lanjut ke [Debugging Sistematis, Automated Testing (Unit/E2E/k6), & Security Audit dengan AI](/blog/ai-dev-05-debugging-testing-security-audit-ai).
