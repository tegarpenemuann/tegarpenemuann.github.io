---
title: "Praktek Asli & Starter Kit: Membangun .agents/ Playbook Lengkap (Rules + 4 Custom Skills + Prompt Library)"
---

# Praktek Asli & Starter Kit: Membangun `.agents/` Playbook Lengkap (Rules + 4 Custom Skills + Prompt Library)

Teori tanpa implementasi tidak akan mengubah produktivitasmu besok pagi. Di bagian penutup ini, kamu mendapatkan **Starter Kit Playbook AI siap copy-paste** ke repository proyekmu hari ini: 1 file `AGENTS.md` + 4 file `SKILL.md` inti (Perancangan, Coding Aman, Pembuatan Report, & Audit PR) beserta siklus **Compound Engineering** agar timmu makin cepat setiap minggu!

## 1. Struktur Folder Playbook AI di Repository Kamu

Commit folder ini langsung ke Git agar seluruh anggota tim (dan semua coding agent yang mereka pakai!) otomatis berbagi standar yang sama:

```text
my-fullstack-repo/
├── AGENTS.md                                      # Konstitusi proyek (selalu aktif)
└── .agents/
    └── skills/
        ├── spec-interviewer/
        │   └── SKILL.md                           # Skill 1: Merancang fitur & arsitektur
        ├── fullstack-guard/
        │   └── SKILL.md                           # Skill 2: Membangun fitur aman & clean
        ├── dev-reporter/
        │   └── SKILL.md                           # Skill 3: Sprint Report, Release Notes, RCA
        └── pr-audit/
            └── SKILL.md                           # Skill 4: Audit Security, Big O, & Test
```

## 2. File `AGENTS.md` (Aturan Ringkas & Tajam, Selalu Aktif)

```markdown
# Project Rules (AGENTS.md)

## Tech Stack
- Backend: Go 1.24 + Gin + GORM + PostgreSQL (Clean Architecture di `backend/`)
- Frontend: Vue 3 (`<script setup lang="ts">`) + Pinia + Tailwind CSS v4 (`frontend/`)

## Perintah Verifikasi Wajib
- Backend test: `cd backend && go test ./...`
- Frontend test & build: `cd frontend && npm run test:unit && npm run build`

## Pagar Keras (Hard Constraints)
1. **Keamanan Auth**: Aplikasi web WAJIB memakai `HttpOnly; Secure; SameSite=Lax` Cookie. DILARANG menyimpan JWT di `localStorage`.
2. **Minimal Diff**: Ubah hanya file yang relevan dengan task. Jangan install package baru tanpa persetujuan user.
3. **Verifikasi Objektif**: Dilarang menyatakan task selesai sebelum perintah test & build lulus dengan exit code 0.
4. **Anti Halusinasi Data**: Saat menyusun report atau benchmark, gunakan hanya data nyata dari `git log`, log server, atau output tool; tandai `[PERLU KONFIRMASI]` bila data belum tersedia.
```

## 3. 4 Custom Skills Siap Pakai (`.agents/skills/*/SKILL.md`)

### Skill 1: `.agents/skills/spec-interviewer/SKILL.md` (Merancang Aplikasi)

```markdown
---
name: spec-interviewer
description: Wawancara terstruktur untuk merancang fitur baru, PRD, ERD, diagram Mermaid, dan ADR sebelum mulai menulis kode. Gunakan saat user ingin merancang aplikasi atau fitur kompleks.
---

# Spec Interviewer & Architect

1. Jangan menulis kode implementasi sebelum spesifikasi disetujui.
2. Ajukan 4-6 pertanyaan tajam terkait aturan bisnis, edge cases (concurrency, authorization, failure mode), dan batasan Non-Goals.
3. Setelah user menjawab, susun dokumen spec ringkas berisi:
   - Goal & Non-Goals
   - Skema DB + usulan index (ERD Mermaid)
   - Kontrak API (endpoint, payload, kode status error)
   - Sequence Diagram Mermaid alur utama + alur gagal
   - Daftar Vertical Slices kecil untuk implementasi bertahap.
```

### Skill 2: `.agents/skills/fullstack-guard/SKILL.md` (Membangun Aplikasi)

```markdown
---
name: fullstack-guard
description: Standar implementasi Vertical Slice fullstack (Go + Vue/React + DB) dengan minimal diff, sinkronisasi DTO, dan verifikasi penuh.
---

# Fullstack Implementation Guard

1. Baca 1 file referensi existing di repo sebelum membuat file baru agar gaya kode konsisten.
2. Pastikan nama field JSON frontend 100% cocok dengan struct DTO backend.
3. Semua query user-owned resource wajib memfilter `user_id` dari context auth (anti-IDOR).
4. Tulis unit test untuk happy path + minimal 2 edge cases.
5. Jalankan test dan build, perbaiki hingga 0 error & 0 warning sebelum melapor selesai.
```

### Skill 3: `.agents/skills/dev-reporter/SKILL.md` (Membuat Report & Dokumentasi)

```markdown
---
name: dev-reporter
description: Menyusun Weekly/Sprint Report, Release Notes, Performance Benchmark Report (Before/After), dan Blameless Incident Postmortem (RCA) dari data git/log/metrik nyata.
---

# Developer & Engineering Reporter

1. Kumpulkan data ground-truth terlebih dahulu (misal `git log`, `git diff --stat`, output k6, atau log insiden yang diberikan user).
2. Dilarang mengarang metrik, tanggal, atau angka dampak. Gunakan `[PERLU KONFIRMASI]` untuk data yang tidak ada di sumber.
3. Sesuaikan bahasa dengan audiens:
   - Stakeholder/PM: fokus dampak bisnis, risiko, dan jadwal (hindari jargon kode).
   - Engineering/DevOps: sertakan breaking changes, migrasi DB, env baru, dan rollback plan.
   - Postmortem: gunakan gaya blameless SRE (Timeline, 5 Whys, Action Items Preventif).
```

### Skill 4: `.agents/skills/pr-audit/SKILL.md` (Audit Sebelum Merge)

```markdown
---
name: pr-audit
description: Audit git diff sebagai Senior Security & Performance Reviewer sebelum membuka Pull Request.
---

# Pre-PR Security & Performance Audit

Jalankan `git diff main...HEAD` lalu periksa 4 dimensi berikut:
1. **Security (OWASP)**: SQL injection, IDOR, secret hardcode, CORS `*` + credentials, `localStorage` token, XSS.
2. **Performance & Big O**: nested loop `O(n^2)`, `.find()`/`.includes()` di dalam loop, N+1 query DB, missing index.
3. **Reliability**: error ditelan diam-diam, resource/timer/blob URL leak, race condition.
4. **Testability**: pastikan ada test untuk perubahan logika baru.

Keluarkan tabel temuan berprioritas (`BLOCKER`, `WARNING`, `INFO`) beserta file, baris, dan saran patch ringkas.
```

## 4. Siklus Compound Engineering: Membuat AI Makin Pintar Tiap Minggu!

Rahasia tim top dunia di era vibecoding sangat sederhana:
- **Setiap kali kamu mengoreksi AI** (misal: *"Eh, di Windows PowerShell 5.1 jangan pakai `&&`"*, atau *"Di VitePress, `desc:` yang ada titik duanya harus diapit tanda kutip"*):
- **Jangan biarkan pelajaran itu hilang saat chat ditutup!** Langsung tambahkan 1 baris aturan ke `AGENTS.md` atau `SKILL.md` yang relevan.
- Dalam 1 bulan, AI di repository kamu bekerja seperti Senior Engineer yang sudah hafal seluruh sejarah, jebakan, dan budaya teknis proyekmu!

## Referensi Resmi & Bacaan Lanjutan

- [AGENTS.md Open Convention](https://agents.md/)
- [Agent Skills Specification (`agentskills.io`)](https://agentskills.io/)

## Challenge

### Challenge 1: Buat 1 Skill AI Kustom Baru untuk Kebutuhan Kerja Kamu Sendiri

Pilih 1 tugas berulang yang paling sering menyita waktumu setiap minggu (misal: membuat migration SQL aman zero-downtime, menulis dokumen API Swagger, atau membuat laporan status harian ke klien), lalu rancang frontmatter (`name`, `description`) + 4 poin checklist `SKILL.md`-nya!

<details>
<summary>Lihat solusi</summary>

Contoh untuk **Zero-Downtime DB Migration Skill**:

```markdown
---
name: safe-db-migration
description: Merancang file SQL migration PostgreSQL yang aman untuk produksi (zero-downtime, anti table lock, dan punya skrip down rollback).
---

# Safe DB Migration Checklist
1. Setiap penambahan index di tabel besar wajib memakai `CREATE INDEX CONCURRENTLY`.
2. Dilarang langsung `ALTER TABLE ... ADD COLUMN ... NOT NULL` tanpa `DEFAULT` atau strategi expand-contract.
3. Wajib menyertakan file `.down.sql` yang teruji untuk rollback aman.
4. Verifikasi migrasi naik (`up`) dan turun (`down`) di database lokal Docker sebelum commit.
```

</details>

### Challenge 2: Kenapa `AGENTS.md` dan `.agents/skills/` Sebaiknya Di-Commit ke Git, Bukan Masuk `.gitignore`?

Apa keuntungan membagikan folder `.agents/` ke seluruh repository tim?

<details>
<summary>Lihat solusi</summary>

Dengan di-commit ke Git, seluruh developer di tim (termasuk engineer baru yang baru onboarding hari pertama!) otomatis mendapatkan standar arsitektur, pagar keamanan, dan template report yang identik dari agen AI mereka. Perubahan aturan pun melalui Pull Request sehingga berevolusi bersama kode secara transparan.

</details>

## Ringkasan Seri AI Engineering & Agent Skills untuk Developer

Selamat! Kamu telah menuntaskan seluruh 8 bagian **AI Engineering & Agent Skills untuk Developer di Era Vibecoding**:
- **Mindset & Perancangan**: Context Engineering, anti *AI slop*, Spec Interview, PRD + Non-Goals, Diagram Mermaid, & ADR.
- **Kustomisasi & Eksekusi**: Rules (`AGENTS.md`), Agent Skills (`SKILL.md`), MCP, Hooks, Vertical Slice Workflow, Minimal Diff, Systematic Debugging, Automated Testing (Unit + k6), & Security/Big O Audit.
- **Reporting & Otomasi**: Sprint Report, Release Notes, Benchmark Report, Blameless Postmortem, Atomic Commits/PR, Parallel Subagents, serta **`.agents/` Playbook Starter Kit** siap pakai.

Kembali ke [Daftar Artikel Blog](/blog/).
