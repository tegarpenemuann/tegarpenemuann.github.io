---
title: "Workflow Developer Modern: Desain UI dengan Google Stitch, Coding di Google Antigravity + clasp, Triggers, & Deploy Produksi"
---

# Workflow Developer Modern: Desain UI dengan Google Stitch, Coding di Google Antigravity + `clasp`, Triggers, & Deploy Produksi

Banyak orang berhenti belajar Apps Script karena mengedit kode di editor browser bawaan terasa sempit, tidak punya Git version control, dan susah membuat tampilan UI yang bagus.

Di bagian ini, kamu akan naik level menjadi **developer Google Apps Script modern** dengan menggabungkan 3 alat yang **semuanya dapat dipakai gratis tanpa biaya langganan**:
1. **Google Stitch (`stitch.withgoogle.com`):** Merancang UI multi-layar profesional (Login, Dashboard, Modal Upload, Preview PDF) dari teks/wireframe lalu mengekspor kode HTML/CSS + `DESIGN.md`.
2. **`clasp` (`@google/clasp`):** CLI resmi Google agar kode Apps Script hidup di folder lokal laptop, bisa masuk **Git/GitHub**, dan di-push/deploy dari terminal!
3. **Google Antigravity (`antigravity.google`):** Platform pengembangan berbasis AI agent untuk mengubah desain Stitch menjadi template `HtmlService`, menghubungkan semua tombol ke `google.script.run`, menulis validasi keamanan, serta menjalankan `clasp push` secara terstruktur!

## 1. Peta Alur Kerja End-to-End (Stitch -> Antigravity -> `clasp` -> Google Cloud)

```mermaid
flowchart LR
    STITCH["1. Google Stitch (Desain UI + Export HTML/CSS & DESIGN.md)"] --> AGY["2. Google Antigravity (Adaptasi ke HtmlService + Wiring Backend .gs)"]
    AGY -->|"Git Commit & Review"| CLASP["3. clasp push & clasp deploy"]
    CLASP --> GAS["4. Google Apps Script Web App (Sheets + Drive + Docs)"]
```

## 2. Step 1: Merancang UI Aplikasi di Google Stitch

Buka [stitch.withgoogle.com](https://stitch.withgoogle.com/) dan login dengan akun Google-mu:

1. **Tulis Prompt UI yang Spesifik (Text-to-UI) atau Upload Sketsa:**
   Contoh prompt yang langsung menghasilkan UI bersih dan siap pakai:
   ```text
   Design a clean, minimalist internal web app for task & document management:
   - Screen 1: Centered Login card (email, password, sign-in button, register link).
   - Screen 2: Dashboard with top bar (user badge + logout), summary stats, search filter,
     data table (Title, Category, Status badge, Drive Attachment link, Generate PDF button),
     and a "+ New Task" modal with file upload dropzone.
   Use crisp typography, subtle borders, neutral slate palette, and responsive mobile layout.
   ```
2. **Kunci Konsistensi di Design System Panel:** Atur warna aksen, font, dan spacing agar semua layar (Login, Dashboard, Modal) terlihat satu paket.
3. **Export Kode & Konteks Desain:** Unduh paket export (HTML, CSS/Tailwind, serta file **`DESIGN.md`** yang memuat token warna dan struktur layout), atau gunakan integrasi **MCP / handoff** langsung ke workspace lokalmu!

## 3. Step 2: Setup Proyek Lokal dengan `clasp` + Git (5 Menit!)

Dengan **`clasp` (Command Line Apps Script Projects)**, kamu tidak perlu lagi copy-paste kode ke browser!

1. Aktifkan **Google Apps Script API** sekali saja di [script.google.com/home/usersettings](https://script.google.com/home/usersettings) (geser toggle ke **ON**).
2. Install `clasp` (butuh Node.js):
   ```bash
   npm install -g @google/clasp
   clasp login
   ```
3. Buat folder proyek lokal, inisialisasi Git, lalu hubungkan ke proyek Apps Script kamu (atau buat baru dengan `clasp create`):
   ```bash
   mkdir gas-workspace-app
   cd gas-workspace-app
   git init

   # Opsi A: Buat proyek Apps Script baru langsung dari terminal
   clasp create --title "Workspace Task App" --type webapp --rootDir ./src

   # Opsi B: Clone proyek yang sudah ada memakai Script ID (lihat di Project Settings)
   # clasp clone "<SCRIPT_ID>" --rootDir ./src
   ```
4. Struktur folder profesional yang siap dibuka di **Google Antigravity**:
   ```text
   gas-workspace-app/
   ├── .clasp.json           # Script ID & rootDir: "./src"
   ├── .gitignore            # Abaikan node_modules, .env, file temp
   ├── design/               # Folder referensi export dari Google Stitch (HTML + DESIGN.md)
   └── src/
       ├── appsscript.json   # Manifest timezone, runtime V8, & OAuth scopes
       ├── Code.gs           # doGet(), include(), & endpoint publik api*()
       ├── Auth.gs           # Hashing SHA-256+salt, CacheService session, requireSession_()
       ├── SheetRepo.gs      # CRUD Sheets + LockService
       ├── DriveService.gs   # Upload Base64 -> Blob -> Drive folder bulanan
       ├── DocsPdfService.gs # Template Docs -> PDF -> MailApp
       ├── index.html        # Markup utama adaptasi dari Stitch
       ├── styles.html       # CSS bersih dari Stitch (<style>...</style>)
       └── scripts.html      # Pemanggilan callServer() -> google.script.run (<script>...</script>)
   ```

## 4. Step 3: Arahan Praktis Develop di Google Antigravity

Buka folder `gas-workspace-app` di **Google Antigravity** (`antigravity.google`). Agar hasil kerja AI agent di Antigravity selalu rapi, aman, dan bebas bug khas Apps Script, ikuti **4 arahan emas** ini:

### Arahan 1: Simpan Aturan Proyek Apps Script di File Instruksi Workspace
Buat catatan aturan kerja di proyek (misalnya `AGENTS.md` atau workspace rules) berisi batasan wajib Apps Script:
- Semua file frontend di `src/` berakhiran `.html` (CSS dibungkus `<style>` di `styles.html`, JS dibungkus `<script>` di `scripts.html`).
- Tidak pernah hardcode `SPREADSHEET_ID`, `AUTH_PEPPER`, atau `FOLDER_ID` di kode; wajib baca dari `PropertiesService.getScriptProperties()`.
- Semua helper internal backend wajib berakhiran `_` (privat), dan semua fungsi `api*()` wajib memanggil `requireSession_(token)` di baris pertama.
- Semua operasi tulis Sheets wajib dibungkus `LockService.getScriptLock()` + `SpreadsheetApp.flush()`.
- Jangan pernah me-return objek `Date` mentah ke `google.script.run` (selalu `.toISOString()`).

### Arahan 2: Ubah Desain Stitch Secara Bertahap (*Vertical Slice*)
Jangan menyuruh AI membangun semuanya dalam 1 prompt raksasa! Pecah menjadi 4 langkah pendek yang bisa langsung dites:
1. **Slice 1 (Auth):** *"Adaptasi layar Login dari `design/` ke `src/index.html` & `styles.html`, lalu hubungkan ke `apiLogin`/`apiRegister` di `Auth.gs`."*
2. **Slice 2 (CRUD Sheets):** *"Hubungkan tabel Dashboard & modal tambah tugas ke `apiListTasks` dan `apiCreateTask` di `SheetRepo.gs`."*
3. **Slice 3 (Upload Drive):** *"Sambungkan input file di modal ke `apiUploadFile` di `DriveService.gs` lalu tampilkan link Drive di tabel."*
4. **Slice 4 (Generate PDF Docs):** *"Tambahkan tombol Cetak PDF pada tiap baris tabel yang memanggil `apiGenerateTaskPdf` di `DocsPdfService.gs`."*

### Arahan 3: Push, Uji di `/dev`, & Deploy Versi Stabil via `clasp`
Setiap selesai 1 slice, jalankan perintah ini di terminal Antigravity:

```bash
# 1. Unggah kode lokal ke Google Apps Script cloud
clasp push

# 2. Buka proyek di browser untuk uji cepat di Test Deployment (/dev)
clasp open

# 3. Setelah semua dites bersih, buat versi rilis produksi!
clasp deploy --description "v1.0.0 - Login, CRUD Sheets, Drive Upload, & Docs PDF"

# 4. Catat di Git!
git add src/
git commit -m "feat: implement task app with Drive upload and Docs PDF export"
```

## 5. Step 4: Otomatisasi Terjadwal (Triggers) & Monitoring Error

Selain Web App, Apps Script punya **Time-Driven Triggers** (seperti cron job gratis!). Misalnya mengirim rekap tugas `OPEN` setiap pagi jam 08:00:

```javascript
function kirimRekapHarian() {
  const tasks = listTasksByOwner(null).filter((t) => t.status === "OPEN");
  if (tasks.length === 0) return;

  const adminEmail = PropertiesService.getScriptProperties().getProperty("ADMIN_EMAIL");
  if (!adminEmail) return;

  const daftar = tasks.map((t) => "- [" + t.id + "] " + t.title + " (" + t.owner_email + ")").join("\n");
  MailApp.sendEmail(adminEmail, "Rekap Tugas Aktif (" + tasks.length + ")", daftar);
}
```

Pasang jadwalnya di menu **Triggers (ikon jam) -> Add Trigger -> `kirimRekapHarian` -> Time-driven -> Day timer -> 8am to 9am**, dan pantau seluruh log error di menu **Executions**!

## 6. Roadmap Belajar Kamu (Dari Hari Ini Sampai Jago!)

1. **Minggu 1:** Kuasai Part 1-2 (`SpreadsheetApp` batch `getValues`/`setValues`, `PropertiesService`, `LockService`).
2. **Minggu 2:** Bangun Web App + Login Aman (Part 3-4: `HtmlService`, `google.script.run`, `SHA-256 + salt`, `CacheService`).
3. **Minggu 3:** Tambahkan Upload Google Drive + Export PDF Google Docs (Part 5-6).
4. **Minggu 4:** Terapkan full workflow **Google Stitch -> Google Antigravity -> `clasp` -> Git** (Part 7) pada 1 studi kasus nyata (misal: Aplikasi Reimbursement Kantor, Sistem Pengajuan Cuti, atau Invoice Freelancer)!

## 7. Referensi Dokumentasi Resmi

- [Google Stitch - AI UI Design Workspace](https://stitch.withgoogle.com/)
- [Google Antigravity Documentation](https://antigravity.google/docs/getting-started)
- [Google `clasp` Official GitHub Repository](https://github.com/google/clasp)
- [Google Apps Script - Installable Triggers](https://developers.google.com/apps-script/guides/triggers/installable)

---

## Tantangan Mini

### Tantangan 1: Kenapa File `.clasp.json` Sebaiknya Diperhatikan Saat Kolaborasi Tim?
Di proyek `clasp`, file `.clasp.json` menyimpan `scriptId`. Jika dua developer (Alya dan Budi) sama-sama menjalankan `clasp push` ke `scriptId` produksi yang sama, apa risikonya dan bagaimana solusinya?

<details>
<summary>Lihat solusi</summary>

`clasp push` **menimpa seluruh file** di proyek Apps Script cloud tanpa merge otomatis! Jika Alya dan Budi push bersamaan ke satu `scriptId`, perubahan salah satu bisa hilang tertimpa. Solusi profesional: simpan kode di **Git (GitHub)** sebagai sumber kebenaran, gunakan **`scriptId` terpisah untuk Dev/Staging** (`.clasp.dev.json`), dan hanya jalankan `clasp push` + `clasp deploy` ke produksi dari branch `main` (idealnya lewat GitHub Actions CI/CD)!

</details>

### Tantangan 2: Menyusun Prompt yang Baik di Google Antigravity Setelah Export dari Google Stitch
Mengapa menyertakan file **`DESIGN.md`** (hasil export Stitch) bersama HTML statis saat meminta Google Antigravity membangun fitur baru menghasilkan UI yang jauh lebih konsisten dibanding hanya menempelkan cuplikan HTML acak?

<details>
<summary>Lihat solusi</summary>

`DESIGN.md` berisi definisi terstruktur tentang **palet warna, tipografi, radius sudut, spacing, dan pola komponen** dari desain Stitch. Ketika Antigravity membaca `DESIGN.md` tersebut, setiap layar atau modal tambahan yang kamu minta nanti (seperti halaman Register, modal Edit, atau halaman Error) otomatis mewarisi gaya visual yang konsisten tanpa melenceng dari desain awal!

</details>

---

**Bagian sebelumnya:** [Bagian 6 - Integrasi Google Docs (`DocumentApp`) -> PDF Otomatis](/blog/appscript-dasar-06-integrasi-google-docs-template-pdf-otomatis) | **Bagian berikutnya:** [Bagian 8 - Membaca PDF Otomatis (OCR Drive API v3) -> Auto-Fill Form & Sheets](/blog/appscript-dasar-08-baca-pdf-ocr-autofill-form-sheets)

**Ingin mendalami cara bekerja produktif dengan AI Agent & Skills?** Lanjutkan ke seri pendamping **[AI Engineering & Agent Skills untuk Developer di Era Vibecoding](/blog/ai-dev-01-mindset-vibecoding-profesional-vs-slop)**!
