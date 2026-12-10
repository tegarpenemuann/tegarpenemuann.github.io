---
title: "Ekosistem Agent Skills: Merancang SKILL.md, Project Rules (AGENTS.md), MCP Server, & Hooks"
---

# Ekosistem Agent Skills: Merancang `SKILL.md`, Project Rules (`AGENTS.md`), MCP Server, & Hooks

Jika kamu masih mengetik ulang aturan yang sama (*"pakai TypeScript ketat"*, *"pakai Tailwind v4"*, *"jangan pakai `localStorage` untuk token"*) setiap kali membuka chat AI baru, berarti kamu belum memanfaatkan kekuatan utama era vibecoding: **Rules, Agent Skills (`SKILL.md`), MCP, dan Hooks**.

## 1. Kapan Pakai Rules, Skills, MCP, atau Hooks?

Pahami perbedaan ke-4 mekanisme kustomisasi agen AI agar tidak salah tempat:

| Mekanisme | Kapan Aktif? | Fungsi Utama | Contoh Nyata |
|---|---|---|---|
| **Project Rules (`AGENTS.md` / `CLAUDE.md`)** | **Selalu aktif** di setiap percakapan repo ini | Konstitusi ringkas proyek: tech stack, perintah build/test, aturan wajib | *"Repo ini memakai Go 1.24 + Gin + Postgres. Jalankan `go test ./...` sebelum selesai."* |
| **Agent Skill (`SKILL.md`)** | **On-demand** saat deskripsinya cocok dengan tugas user | SOP mendalam / workflow multi-langkah untuk spesialisasi tertentu | Skill `db-query-audit`, `sprint-reporter`, `k6-loadtest-writer`, `pr-security-review` |
| **MCP Server** | Saat agen perlu data/aksi dari sistem luar | Jembatan standar antara AI dan tools eksternal secara live | MCP PostgreSQL (read-only), Figma, GitHub, Linear, Context7 Docs |
| **Hooks** | **Deterministik** otomatis sebelum/sesudah tool dijalankan | Penjaga otomatis yang 100% pasti jalan tanpa mengandalkan ingatan LLM | Auto-run `prettier`/`gofmt` tiap file diedit; blokir perintah `rm -rf` atau push force |

## 2. Anatomi `SKILL.md` Berkualitas Tinggi (Standar Lintas Agen)

Format **Agent Skills (`SKILL.md`)** kini diadopsi luas di Antigravity, Claude Code, Codex, Cursor, dan OpenCode. Letakkan di folder `.agents/skills/<nama-skill>/SKILL.md` (atau global di `~/.agents/skills/`):

```markdown
---
name: api-security-guard
description: Audit dan terapkan standar keamanan REST API (auth HttpOnly Cookie, validasi input, anti-IDOR, rate limit). Gunakan saat membuat endpoint baru atau mereview diff backend.
---

# API Security Guard

Setiap kali membuat, mengubah, atau mereview endpoint backend:

## 1. Checklist Wajib
- **Auth & Session**: Untuk aplikasi web, gunakan `HttpOnly; Secure; SameSite=Lax` Cookie. Dilarang menyimpan JWT di `localStorage`.
- **Anti-IDOR (Otorisasi Ownership)**: Setiap query `GET/PUT/DELETE` resource milik user WAJIB memfilter `WHERE id = $1 AND user_id = $2` (userID diambil dari session/token terverifikasi, bukan dari body request!).
- **SQL & Input Validation**: Wajib parameterized query (GORM/pgx placeholder), validasi panjang string, dan batas ukuran file upload (`http.MaxBytesReader`).
- **CORS & Error Hygiene**: Dilarang `AllowOrigins: ["*"]` bersama `AllowCredentials: true`. Jangan pernah bocorkan stack trace SQL ke respon klien `500`.

## 2. Format Output Audit
Laporkan temuan berdasarkan tingkat keparahan (`Critical`, `High`, `Medium`), sertakan file + nomor baris, dan langsung berikan patch perbaikan minimal.
```

### 3 Rahasia Membuat `SKILL.md` yang Benar-Benar Efektif:
1. **`description` yang tajam di frontmatter**: agen AI memilih skill mana yang akan dibaca berdasarkan field `description`. Tulis jelas *apa fungsinya* dan *kapan harus dipakai*!
2. **Singkat, imperatif, dan terukur**: hindari esai panjang 500 baris! Fokus pada checklist konkret, contoh benar vs salah, dan perintah verifikasi.
3. **Sertakan folder pendukung bila perlu**: kamu boleh menambahkan `templates/` atau `scripts/` di samping `SKILL.md` agar agen cukup membaca template saat dibutuhkan (hemat context window!).

## 3. Daftar Katalog Skill AI Wajib Punya untuk Developer

Simpan kombinasi skill berikut di workspace proyekmu sesuai peran:

- **Perancangan**: `spec-interviewer` (menggali kebutuhan & edge-case), `adr-writer` (membuat catatan keputusan arsitektur).
- **Frontend**: `frontend-craft` (standar Tailwind v4 / Vue 3 / ReactTS + aksesibilitas), `browser-verifier` (cek visual & console error langsung di browser).
- **Backend & DB**: `api-security-guard` (OWASP & anti-IDOR), `sql-index-advisor` (cek N+1 query & B-Tree index via `EXPLAIN ANALYZE`).
- **Testing & Quality**: `systematic-debugger` (reproduksi -> root cause -> failing test -> fix), `minimal-diff` (mencegah overengineering & refactor melebar).
- **Reporting**: `dev-reporter` (menyusun Sprint Report, Release Notes, Benchmark Report, dan Postmortem dari `git log` & data nyata).

## 4. Menghubungkan AI ke Dunia Nyata dengan MCP Server

Dengan **Model Context Protocol (MCP)**, agen AI tidak perlu lagi kamu copy-paste isi tiket atau skema database secara manual:
- **Context7 / Docs MCP**: AI mengambil dokumentasi library versi paling baru secara real-time (anti halusinasi API lawas).
- **Figma MCP**: AI membaca token warna, spacing, dan layer desain langsung dari file Figma.
- **Database MCP (Mode Read-Only!)**: AI memeriksa skema tabel staging dan menjalankan `EXPLAIN` untuk menyarankan index paling akurat.
- **GitHub / Linear / Notion MCP**: AI membaca deskripsi issue, komentar PR, lalu langsung membuat draf PR atau laporan sprint.

> **Aturan Keamanan MCP**: selalu gunakan kredensial **least-privilege** (misalnya user database `SELECT`-only untuk MCP staging, jangan pernah sambungkan MCP dengan akses `DROP/DELETE` ke database produksi!).

## Referensi Resmi & Bacaan Lanjutan

- [Agent Skills Open Standard (`agentskills.io`)](https://agentskills.io/)
- [Model Context Protocol (MCP) Architecture & Servers](https://modelcontextprotocol.io/docs/learn/architecture)

## Challenge

### Challenge 1: Kenapa Tidak Semua Instruksi Dimasukkan ke `AGENTS.md` (Rules) Saja?

Jika kamu punya 15 panduan mendalam (SQL tuning, k6 load testing, postmortem template, Flutter release checklist, dsb.), apa kerugiannya menumpuk semua 3.000 baris tersebut ke dalam satu file `AGENTS.md`?

<details>
<summary>Lihat solusi</summary>

`AGENTS.md` dimuat di **setiap sesi dan setiap giliran**. Menumpuk 3.000 baris panduan yang sedang tidak relevan akan memboroskan ribuan token, mempercepat *context rot*, dan membuat instruksi penting tenggelam. Pindahkan panduan khusus tugas ke **`SKILL.md`** terpisah sehingga agen hanya memuatnya secara on-demand ketika benar-benar relevan!

</details>

### Challenge 2: Pilih Mekanisme Tepat (Rules vs Skill vs MCP vs Hook)

Tentukan mekanisme terbaik untuk 4 kebutuhan ini:
1. Memastikan setiap file `.go` otomatis ter-format dengan `gofmt` setelah diedit AI.
2. Menyambungkan AI ke workspace Notion untuk membaca dokumen PRD tim.
3. Prosedur 6 langkah membuat Laporan Insiden Postmortem.
4. Aturan global bahwa seluruh proyek memakai `pnpm`, bukan `npm`.

<details>
<summary>Lihat solusi</summary>

1. **Hook** (post-edit hook deterministik menjalankan `gofmt`).
2. **MCP Server** (Notion MCP server).
3. **Agent Skill (`SKILL.md`)** (aktif hanya saat diminta membuat postmortem).
4. **Project Rules (`AGENTS.md`)** (singkat dan berlaku untuk setiap sesi di repo).

</details>

## Ringkasan

- Gunakan **Rules (`AGENTS.md`)** untuk aturan global singkat, **Skills (`SKILL.md`)** untuk SOP spesialisasi on-demand, **MCP** untuk integrasi tools eksternal, dan **Hooks** untuk penegakan otomatis deterministik.
- Tulis `SKILL.md` dengan `description` yang jelas, checklist terukur, dan hemat kata agar presisi saat dieksekusi AI.

Lanjut ke [Membangun Aplikasi Fullstack Bersama AI: Vertical Slice Workflow, Minimal Diff, & Design-to-Code](/blog/ai-dev-04-membangun-aplikasi-fullstack-vertical-slice).
