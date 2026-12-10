---
title: "Merancang Aplikasi dengan AI: Spec Interview, PRD, ERD, Diagram Mermaid, & Architecture Decision Record (ADR)"
---

# Merancang Aplikasi dengan AI: Spec Interview, PRD, ERD, Diagram Mermaid, & Architecture Decision Record (ADR)

Satu jam merancang bersama AI bisa menghemat **tiga hari refactoring**! Kesalahan paling umum developer saat memakai AI adalah langsung menulis kode ketika ide masih samar. Di bagian ini kita mempraktikkan alur merancang aplikasi dari nol menggunakan AI: **Spec Interview**, **PRD**, **ERD & Indeks**, **Diagram Mermaid**, hingga **ADR**.

## 1. Teknik #1 Paling Ampuh: Spec Interview (Suruh AI Mewawancarai Kamu!)

Alih-alih memaksa AI menebak kebutuhan yang belum lengkap, balik perannya: **suruh AI menjadi Principal Architect yang mewawancarai kamu** untuk menemukan lubang logika sebelum 1 baris kode pun ditulis!

```text
Saya ingin merancang sistem Booking Ruang Meeting internal untuk 300 karyawan.
JANGAN tulis kode dulu.
Wawancarai saya satu per satu (maksimal 6 pertanyaan tajam) untuk mengklarifikasi:
- Aturan bisnis & konflik jadwal (double booking / timezone)
- Hak akses & approval
- Notifikasi & pembatalan
- Batasan skala & arsitektur (stack: Go + PostgreSQL + Vue 3)
Setelah semua terjawab, rangkum menjadi dokumen spesifikasi teknis.
```

Hasilnya luar biasa: AI sering menangkap *edge case* krusial sejak awal (misal: *"Bagaimana jika 2 orang klik booking jam 10:00 di detik yang sama? Pakai PostgreSQL Exclusion Constraint atau `SELECT ... FOR UPDATE`?"*).

## 2. Mengubah Hasil Interview Menjadi PRD & Kontrak API

Setelah pertanyaan terjawab, minta AI menyusun **PRD ringkas yang dapat dieksekusi** (simpan di `docs/specs/booking-spec.md`):

```markdown
## 1. Tujuan & Scope
- Pengguna dapat melihat ketersediaan ruang per tanggal dan melakukan booking tanpa bentrok.
- Non-goal v1: integrasi Google Calendar dua arah (ditunda ke v2).

## 2. Aturan Bisnis & Edge Cases
- Durasi booking minimal 30 menit, maksimal 4 jam.
- Anti double-booking dijamin di level database (PostgreSQL `btree_gist` exclusion constraint).
- Pembatalan hanya diizinkan oleh pembuat booking atau role `admin`.

## 3. Kontrak API Utama
- `GET /api/v1/rooms?date=2026-12-10` -> daftar ruang + slot terisi
- `POST /api/v1/bookings` -> `{ room_id, start_at, end_at, title }` -> `201` atau `409 Conflict`
- `DELETE /api/v1/bookings/:id` -> `204` atau `403 Forbidden`
```

## 3. Merancang Skema Database (ERD) & Diagram Alur dengan Mermaid

Developer visual jauh lebih cepat mendeteksi cacat desain lewat diagram. Minta AI menghasilkan **diagram Mermaid** (yang langsung ter-render otomatis di GitHub, GitLab, Notion, dan VitePress!):

```text
Berdasarkan docs/specs/booking-spec.md, buatkan:
1. Diagram ERD Mermaid lengkap dengan tipe kolom, Primary Key, Foreign Key, dan usulan Composite Index.
2. Sequence Diagram Mermaid untuk alur POST /api/v1/bookings termasuk skenario konflik jadwal (409).
```

Contoh output yang bisa langsung di-review tim dalam 1 menit:

```mermaid
sequenceDiagram
  participant U as User (Vue 3)
  participant API as Go API
  participant DB as PostgreSQL

  U->>API: POST /api/v1/bookings (room_id, start, end)
  API->>API: Validasi durasi & auth HttpOnly Cookie
  API->>DB: INSERT bookings (Exclusion Constraint aktif)
  alt Tidak ada jadwal bentrok
    DB-->>API: Row created
    API-->>U: 201 Created
  else Jadwal bentrok (unique/exclusion violation)
    DB-->>API: Error 23P01
    API-->>U: 409 Conflict ("Ruang sudah dibooking")
  end
```

## 4. Menulis Architecture Decision Record (ADR) Bersama AI

Ketika kamu dihadapkan pada pilihan arsitektur besar (misal: *"Pakai RabbitMQ atau Kafka?"*, *"Simpan sesi di Redis atau JWT HttpOnly Cookie?"*), minta AI membuat **ADR** yang membandingkan trade-off secara objektif:

```text
Buatkan Architecture Decision Record (ADR-004) untuk keputusan:
"Memilih PostgreSQL + Exclusion Constraint vs Redis Distributed Lock untuk mencegah double booking ruang meeting."
Format: Context, Options Considered (tabel Pro/Kontra), Decision, Consequences, dan Risiko.
```

> **Trik Red-Teaming Desain**: setelah AI selesai membuat rancangan, kirim prompt lanjutan: *"Sekarang berperanlah sebagai Senior SRE & Security Auditor yang skeptis. Temukan 5 titik kegagalan (*failure modes*), bottleneck database, atau celah keamanan dari desain di atas!"*

## Referensi Resmi & Bacaan Lanjutan

- [Mermaid Official Documentation (Flowchart, Sequence, ERD)](https://mermaid.js.org/intro/)
- [Architecture Decision Records (ADR) GitHub Organization](https://adr.github.io/)

## Challenge

### Challenge 1: Buat Prompt Red-Team untuk Desain Sistem Flash Sale

Kamu baru saja merancang arsitektur Flash Sale dengan AI (Go + Redis + Postgres). Tuliskan prompt singkat untuk memaksa AI mengaudit kelemahan desain tersebut dari sisi concurrency, overselling, dan failure recovery.

<details>
<summary>Lihat solusi</summary>

```text
Berperanlah sebagai Principal SRE dan Security Engineer yang skeptis.
Audit desain Flash Sale di docs/specs/flashsale.md dan daftar minimal 5 failure modes kritis terkait:
1. Race condition / overselling saat 500 request datang di milidetik yang sama.
2. Ketidaksinkronan antara stok di Redis dan transaksi di PostgreSQL jika worker crash.
3. Potensi bot / duplicate order (idempotency key).
4. Bottleneck connection pool atau cache stampede.
Untuk setiap temuan, berikan mitigasi konkret yang bisa diuji dengan load test k6.
```

</details>

### Challenge 2: Kenapa Bagian "Non-Goals" (Yang Tidak Dikerjakan) Sangat Penting di Dokumen Spec untuk AI?

Apa efek buruknya jika kita lupa menuliskan bagian *Non-Goals* di `spec.md` sebelum menyuruh Coding Agent mulai implementasi?

<details>
<summary>Lihat solusi</summary>

Tanpa *Non-Goals*, Coding Agent cenderung melakukan *scope creep* (menambahkan fitur bonus yang tidak diminta seperti email notification template, admin analytics, atau abstraksi generik berlebihan) sehingga diff membengkak, makin banyak bug potensial, dan menghabiskan waktu review. *Non-Goals* memberi pagar batas tegas bagi AI.

</details>

## Ringkasan

- Selalu mulai fitur besar dengan **Spec Interview** -> **PRD + Non-Goals** -> **Diagram Mermaid (ERD + Sequence)** -> **ADR**.
- Biasakan melakukan **Red-Teaming** terhadap rancangan AI sebelum masuk ke tahap penulisan kode.

Lanjut ke [Ekosistem Agent Skills: Merancang `SKILL.md`, Project Rules (`AGENTS.md`), MCP Server, & Hooks](/blog/ai-dev-03-membangun-skill-ai-rules-mcp-hooks).
