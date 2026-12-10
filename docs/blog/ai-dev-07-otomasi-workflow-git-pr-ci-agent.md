---
title: "Otomasi Workflow Developer: AI Git Helper, Automated PR Review, CI/CD Assistant, & Multi-Agent Delegation"
---

# Otomasi Workflow Developer: AI Git Helper, Automated PR Review, CI/CD Assistant, & Multi-Agent Delegation

Di level lanjut, AI tidak hanya membantu menulis file kode satu per satu, tetapi **mengotomatisasi seluruh jalur kerja Git, Pull Request, CI/CD, hingga mendelegasikan tugas paralel ke beberapa subagent sekaligus**. Di bagian ini kita membahas teknik otomasi yang langsung memangkas gesekan harian tim engineering!

## 1. AI Git Workflow: Atomic Commit & Deskripsi PR Berkualitas

### A. Memecah Perubahan Besar Menjadi Atomic Commits
Sering kali setelah sesi coding panjang, `git status` menampilkan 14 file berubah lintas 3 topik berbeda. Minta agen AI melihat `git diff --stat` lalu mengusulkan pemisahan commit sesuai standar **Conventional Commits** (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`).

### B. Menggenerasi Deskripsi PR Siap Review dalam 10 Detik
Reviewer manusia paling malas membaca PR yang deskripsinya kosong! Minta AI menyusun deskripsi PR lengkap dari `git diff main...HEAD`:

```markdown
## Ringkasan Perubahan
Menambahkan proteksi autentikasi berbasis HttpOnly Cookie pada Axios client Vue 3 beserta refresh token queue anti-race-condition.

## File Utama yang Berubah
- `src/services/api.ts`: konfigurasi `withCredentials: true` dan interceptor antrean refresh 401.
- `src/stores/useAuthStore.ts`: session hydration via `GET /api/v1/profile`.
- `vite.config.ts`: dev proxy `/api` ke Go backend port `8080`.

## Bukti Pengujian
- `npm run test:unit`: 14/14 test lulus.
- `npm run build`: exit code 0, 0 error TypeScript.
- Uji manual browser: reload halaman tetap login, token tidak muncul di `localStorage`.

## Risiko & Rollback Plan
- Membutuhkan backend Go versi >= `v1.3.0` yang mengirim cookie `HttpOnly`.
- Rollback aman dengan revert PR ini.
```

## 2. Automated First-Pass PR Review di GitHub Actions

Kamu bisa memasang workflow CI yang otomatis menjalankan verifikasi deterministik (linter, typecheck, unit test, build, k6 smoke test) **ditambah** AI diff review untuk menangkap isu keamanan & kompleksitas sebelum senior engineer turun tangan!

Prinsip emas otomasi CI dengan AI:
- **Deterministic checks selalu jadi gerbang keras**: `go test`, `vitest`, `eslint`, `vue-tsc`, `k6 thresholds` (exit code non-zero langsung memblokir merge).
- **AI Review berperan sebagai asisten penasehat (advisory)**: memberi komentar fokus pada *security*, *edge cases*, *race condition*, dan *Big O*, bukan berdebat soal spasi/koma (serahkan formatting ke Prettier/gofmt!).

## 3. Single Agent vs Multi-Agent / Subagent Delegation

Coding agent modern mendukung **delegasi paralel ke subagent terisolasi**! Kapan kamu cukup memakai 1 agen, dan kapan jauh lebih cepat membagi ke beberapa subagent?

| Skenario | Pilihan Tepat | Alasan |
|---|---|---|
| Mengedit 2-3 file yang saling bergantung erat | **Single Agent** | Butuh satu konteks utuh yang sinkron terus-menerus |
| Riset codebase besar (mencari pola di 50 file) sambil merancang fitur | **Research Subagent** | Menjaga context window agen utama tetap bersih (anti *context rot*!) |
| Audit 3 sudut sekaligus (1 cek Security, 1 cek Performa/Big O, 1 cek Test Coverage) | **Parallel Subagents** | 3 perspektif independen selesai 3x lebih cepat lalu digabungkan |
| Verifikasi UI live di browser (klik, isi form, cek responsif) | **Browser Subagent** | Terisolasi khusus untuk interaksi DOM/DevTools tanpa memenuhi log utama |

### Contoh Prompt Orkestrasi Paralel yang Efektif

```text
Saya baru selesai mengerjakan fitur Checkout Order di branch ini.
Lakukan 3 pemeriksaan secara paralel sebelum saya buka PR:
1. Security Auditor: audit diff terhadap IDOR, SQL injection, dan validasi harga/stok di server.
2. Performance Auditor: cek potensi N+1 query, missing DB index, dan kompleksitas Big O O(n^2).
3. Test Reviewer: cek apakah semua edge case kritis (stok habis, double submit, timeout) sudah tercakup unit test.
Rangkum seluruh temuan dalam 1 tabel prioritas akhir.
```

## Referensi Resmi & Bacaan Lanjutan

- [Conventional Commits Specification](https://www.conventionalcommits.org/)
- [Anthropic Engineering: Building Effective Agents (Orchestrator-Workers & Evaluators)](https://www.anthropic.com/engineering/building-effective-agents)

## Challenge

### Challenge 1: Kenapa Formatting Kode (Indentasi / Semicolon) Sebaiknya Diserahkan ke Linter/Hook, Bukan ke AI PR Reviewer?

Jelaskan mengapa membuang token AI untuk menegur gaya spasi atau tanda titik koma adalah antipattern.

<details>
<summary>Lihat solusi</summary>

Formatter deterministik (`Prettier`, `ESLint`, `gofmt`, `ruff`) bekerja dalam milidetik, 100% konsisten, gratis (0 token), dan bisa langsung melakukan auto-fix lewat pre-commit/post-edit hook. Fokuskan kapasitas penalaran AI sepenuhnya pada hal yang tidak bisa dideteksi linter biasa: bug logika bisnis, race condition, celah otorisasi IDOR, dan bottleneck arsitektur.

</details>

### Challenge 2: Kapan Delegasi ke Subagent Justru Lebih Buruk daripada Single Agent?

Berikan 1 contoh tugas di mana memecahnya ke 3 subagent paralel justru memperlambat kerja atau memicu konflik.

<details>
<summary>Lihat solusi</summary>

Ketika 3 subagent sama-sama mengedit file yang sama atau saling bergantung ketat secara berurutan (misal mengubah tipe interface di `types.ts`, mengubah implementasi fungsi di `service.ts`, dan mengedit pemanggilnya di `handler.ts`). Tugas sekuensial yang saling terkait erat jauh lebih cepat dan bebas konflik jika dikerjakan oleh 1 agen tunggal.

</details>

## Ringkasan

- Manfaatkan AI untuk membuat **Atomic Commits** dan **PR Description lengkap dengan bukti pengujian**.
- Pisahkan tugas deterministik (linter/test/build/k6) dari penalaran AI (security, edge cases, arsitektur).
- Gunakan **Parallel Subagents** untuk tugas independen (riset besar, audit multi-perspektif, verifikasi browser) demi kecepatan dan mencegah *context rot*.

Lanjut ke [Praktek Asli & Starter Kit: Membangun `.agents/` Playbook Lengkap (Rules + 4 Custom Skills + Prompt Library)](/blog/ai-dev-08-praktek-asli-playbook-starter-kit-tim).
