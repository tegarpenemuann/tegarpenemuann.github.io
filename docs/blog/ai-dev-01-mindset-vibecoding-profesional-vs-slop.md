---
title: "Mindset Vibecoding Profesional vs AI Slop: Anatomi Coding Agent, Context Engineering, & Pagar Kualitas"
---

# Mindset Vibecoding Profesional vs AI Slop: Anatomi Coding Agent, Context Engineering, & Pagar Kualitas

Di era **vibecoding**, menulis 500 baris kode sekarang hanya butuh 20 detik. Tantangan terbesar developer hari ini bukan lagi kecepatan mengetik, melainkan **kualitas desain, keamanan, pemeliharaan jangka panjang, dan akurasi komunikasi**. Tanpa pagar yang jelas, AI dengan cepat menghasilkan *AI slop*: kode yang tampak rapi tetapi penuh celah keamanan, arsitektur tumpang tindih, dan mustahil di-debug saat produksi bermasalah.

Dalam seri **8 bagian** ini, kita akan membedah skill AI yang paling dibutuhkan developer modern: mulai dari **merancang arsitektur**, membangun **Agent Skills (`SKILL.md`), Rules, & MCP**, **membangun dan mengaudit aplikasi fullstack**, hingga **membuat report & dokumentasi profesional** (Sprint Report, Release Notes, Benchmark Report, & Postmortem).

## 1. Vibecoding Asal Jadi vs AI-Assisted Engineering

| Dimensi | Vibecoding Asal Jadi (*Prompt-and-Pray*) | AI-Assisted Engineering (Profesional) |
|---|---|---|
| Cara memulai | Langsung suruh: *"bikinin app e-commerce lengkap"* | Mulai dari **Spec, batasan, ERD, & kontrak API** dulu |
| Ukuran perubahan | Sekali prompt ubah 25 file sekaligus | **Vertical Slice kecil** (1 fitur utuh + test -> review -> lanjut) |
| Keamanan & performa | Percaya default AI (sering taruh JWT di `localStorage` & N+1 query!) | Memasang **Rules & Skills** keamanan/performa sebagai standar wajib |
| Verifikasi | Percaya kalimat AI *"sudah selesai dan berjalan lancar"* | Wajib verifikasi objektif (`test`, `lint`, `build`, browser check) |
| Pengetahuan tim | Mengulang koreksi yang sama setiap sesi chat baru | Menyimpan pelajaran berulang ke `AGENTS.md` / `SKILL.md` |

## 2. Anatomi Coding Agent Modern (Pahami Alat Kerja Kamu!)

Coding agent modern (Antigravity, Claude Code, Cursor, Codex, OpenCode) bukan sekadar chatbot teks. Ia adalah **LLM di dalam loop eksekusi** yang dilengkapi 5 lapisan kunci:

1. **Context Window**: memori kerja aktif (isi file yang dibaca, riwayat percakapan, output terminal). Makin penuh sampah/log tidak relevan, makin turun kecerdasan model (*context rot*)!
2. **Tools**: kemampuan nyata membaca/mengedit file, menjalankan shell command (`go test`, `npm run build`), mencari kode, atau mengontrol browser.
3. **Project Rules (`AGENTS.md` / `CLAUDE.md`)**: konstitusi proyek yang **selalu aktif** setiap kali agen masuk ke repository (stack, gaya kode, larangan keras).
4. **Agent Skills (`SKILL.md`)**: buku panduan spesialisasi yang dimuat **sesuai konteks tugas** (misal skill khusus audit keamanan, skill membuat postmortem, skill migrasi DB).
5. **MCP (Model Context Protocol) & Hooks**: koneksi standar ke sistem eksternal (Postgres, GitHub, Figma, Linear, Docs live) serta skrip otomatis sebelum/sesudah aksi agen.

## 3. Dari Prompt Engineering ke Context Engineering

Prompt satu kalimat jarang menghasilkan kode produksi yang tepat. Yang menentukan kualitas hasil AI adalah **Context Engineering**, yaitu menyuplai 4 bahan bakar konteks secara presisi:

- **Goal & Constraints**: apa tujuan fitur, dan apa yang **tidak boleh** dilakukan (contoh: *"jangan tambah library baru"*, *"auth wajib HttpOnly Cookie"*).
- **Reference Patterns**: tunjuk 1 file referensi yang sudah ada di repo (*"ikuti pola handler & error handling di `internal/handler/todo_handler.go`"*).
- **Ground Truth Data**: berikan error log asli, skema tabel asli, atau kontrak JSON asli (jangan biarkan AI menebak!).
- **Definition of Done (DoD)**: syarat objektif selesai (*"unit test hijau, `npm run build` exit code 0, dan diff hanya menyentuh 3 file"*).

### Contoh Prompt Lemah vs Context-Engineered Prompt

```text
[LEMAH]
Tolong buatkan endpoint update profile dengan upload avatar di Go.

[CONTEXT-ENGINEERED]
Buatkan endpoint PUT /api/v1/profile dengan upload avatar multipart.
Konteks & batasan:
- Ikuti pola Clean Architecture di internal/handler/todo_handler.go dan internal/usecase/todo_usecase.go.
- Auth membaca userID dari Gin context (middleware HttpOnly Cookie).
- Validasi file wajib cek ukuran maks 2 MB (http.MaxBytesReader) dan magic bytes JPEG/PNG/WebP.
- Hapus file avatar lama jika user sudah pernah upload.
Definition of Done:
- Tambahkan unit test usecase untuk happy path + file terlalu besar + format ditolak.
- Jalankan `go test ./...` sampai seluruh test lulus.
```

## 4. Peran Baru Developer di Era AI

Di era vibecoding, nilai seorang developer justru **naik** ketika ia menguasai 4 peran ini:
1. **Problem Framer & Architect**: memecah kebutuhan bisnis ambigu menjadi spesifikasi teknis yang tajam.
2. **Context & Skill Curator**: membangun `AGENTS.md`, `SKILL.md`, dan integrasi MCP agar AI bekerja sesuai standar tim.
3. **Critical Reviewer & Security Gatekeeper**: membaca `git diff`, menangkap celah logika, race condition, dan bug Big O.
4. **Communicator & Reporter**: menyaring perubahan teknis menjadi laporan jelas bagi PM, klien, dan stakeholder.

## Referensi Resmi & Bacaan Lanjutan

- [Anthropic Engineering: Effective Context Engineering for AI Agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- [Model Context Protocol (MCP) Official Introduction](https://modelcontextprotocol.io/introduction)

## Challenge

### Challenge 1: Ubah Prompt Lemah Menjadi Context-Engineered Prompt

Ubah prompt berikut menjadi prompt profesional lengkap dengan Constraints, Reference Pattern, dan Definition of Done:
*"Bikinin halaman login di Vue 3 yang terhubung ke backend."*

<details>
<summary>Lihat solusi</summary>

```text
Buatkan halaman LoginView.vue di src/views/LoginView.vue menggunakan Vue 3 <script setup lang="ts">.
Konteks & batasan:
- Ikuti pola form & styling yang sudah dipakai di src/views/RegisterView.vue.
- Gunakan authStore.login() dari src/stores/useAuthStore.ts (auth berbasis HttpOnly Cookie, JANGAN simpan token di localStorage).
- Tampilkan state loading pada tombol submit dan pesan error ramah dari getApiErrorMessage().
- Setelah login sukses, redirect ke query ?redirect (hanya jika diawali '/') atau default '/todos'.
Definition of Done:
- Tambahkan unit test Vitest untuk validasi submit sukses dan tampilan pesan error.
- Jalankan `npm run test:unit` dan `npm run build` tanpa error.
```

</details>

### Challenge 2: Apa Itu *Context Rot* dan Bagaimana Cara Mencegahnya?

Kenapa kualitas jawaban Coding Agent sering menurun drastis pada chat yang sudah sangat panjang (puluhan giliran lintas 5 fitur berbeda)?

<details>
<summary>Lihat solusi</summary>

*Context rot* terjadi ketika jendela konteks dipenuhi histori lama, stack trace usang, dan percobaan gagal dari topik berbeda sehingga perhatian model terpecah dan instruksi awal tergeser. Pencegahannya: mulai sesi baru (atau lakukan ringkasan / compact) setiap berpindah fitur besar, dan simpan aturan permanen di `AGENTS.md` / `SKILL.md` alih-alih mengandalkan riwayat chat panjang.

</details>

## Ringkasan

- Vibecoding profesional berfokus pada **Context Engineering**, **Vertical Slice**, dan **verifikasi objektif**, bukan menembak prompt raksasa lalu berharap beres.
- Pahami peran 5 lapisan Coding Agent: Context Window, Tools, Project Rules, Skills (`SKILL.md`), dan MCP/Hooks.

Lanjut ke [Merancang Aplikasi dengan AI: Spec Interview, PRD, ERD, Diagram Mermaid, & Architecture Decision Record (ADR)](/blog/ai-dev-02-merancang-aplikasi-prd-arsitektur-mermaid).
