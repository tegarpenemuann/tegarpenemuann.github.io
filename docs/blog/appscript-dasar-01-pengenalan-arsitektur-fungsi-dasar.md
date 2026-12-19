---
title: "Pengenalan Google Apps Script dari Nol: Cara Kerja V8, Quota, & Peta Lengkap Fungsi-Fungsi Utama"
---

# Pengenalan Google Apps Script dari Nol: Cara Kerja V8, Quota, & Peta Lengkap Fungsi-Fungsi Utama

Bayangkan kamu bisa membangun **aplikasi web internal lengkap dengan database (Google Sheets), penyimpanan file (Google Drive), generator surat/invoice PDF otomatis (Google Docs), serta pengiriman email (Gmail)** tanpa menyewa VPS, tanpa setup server database, dan **100% gratis** di ekosistem Google! Itulah kekuatan **Google Apps Script (GAS)**.

Di seri **9 bagian step-by-step** ini, seluruh alat, layanan, dan API yang dipakai **100% gratis cukup dengan akun `@gmail.com` biasa** (tanpa kartu kredit dan tanpa billing berbayar): mulai dari peta lengkap fungsi bawaan Apps Script, CRUD Google Sheets, Web App dengan **Login Aman**, integrasi **Google Drive & Google Docs -> PDF**, workflow `clasp` & Triggers, hingga **baca PDF otomatis (OCR -> Form & Sheets), QR Code, & Google Maps**!

## 1. Apa Itu Google Apps Script & Bagaimana Cara Kerjanya?

**Google Apps Script** adalah platform *serverless* berbasis **JavaScript modern (Runtime V8)** yang berjalan langsung di server cloud Google.

```mermaid
flowchart LR
    USER["Browser User (Web App UI)"] -->|"google.script.run / HTTPS"| GAS["Google Apps Script (V8 Cloud Runtime)"]
    GAS -->|"SpreadsheetApp"| SHEET[("Google Sheets (Database)")]
    GAS -->|"DriveApp"| DRIVE[("Google Drive (File & Folder)")]
    GAS -->|"DocumentApp"| DOCS["Google Docs (Template -> PDF)"]
    GAS -->|"MailApp / CacheService"| EXTRA["Gmail, Cache, Properties"]
```

Ada **2 jenis proyek** Apps Script:
1. **Container-Bound Script:** Dibuat dari dalam sebuah Google Sheet (`Extensions -> Apps Script`). Terikat langsung ke file Sheet tersebut, cocok untuk otomatisasi + Web App yang satu paket dengan datanya.
2. **Standalone Script:** Dibuat mandiri di [script.google.com](https://script.google.com/). Lebih rapi jika satu aplikasi mengakses banyak Spreadsheet, folder Drive, dan template Docs sekaligus (buka file memakai `openById("ID_FILE")`).

## 2. Peta Lengkap Fungsi & Service Bawaan Google Apps Script (Cheat Sheet Pemula!)

> **Mau versi lengkap dengan contoh kode, link dokumentasi resmi Google, & simulasi visual UI interaktif?** Buka halaman khusus: **[Cheat Sheet Lengkap Google Apps Script (10 Service + Simulasi UI)](/blog/appscript-cheat-sheet-referensi-lengkap)**.

Inilah daftar **9 Service Utama** yang paling sering dipakai developer Apps Script profesional beserta fungsi-fungsi kuncinya:

| Service Global | Peran Utama | Fungsi Kunci yang Wajib Hafal |
|---|---|---|
| **`SpreadsheetApp`** | Baca/tulis database Google Sheets | `openById(id)`, `getSheetByName(name)`, `getDataRange().getValues()`, `getRange(r,c,rows,cols).setValues(data)`, `appendRow(arr)` |
| **`DriveApp`** | Kelola folder, file, upload, & izin akses | `getFolderById(id)`, `createFolder(name)`, `createFile(blob)`, `getFileById(id)`, `makeCopy(name, folder)`, `setSharing(...)` |
| **`DocumentApp`** | Edit isi Google Docs & ganti placeholder | `openById(id)`, `getBody()`, `replaceText(pattern, text)`, `saveAndClose()` |
| **`HtmlService`** | Menyajikan halaman Web App (HTML/CSS/JS) | `createTemplateFromFile(name)`, `evaluate()`, `setTitle(...)`, `setXFrameOptionsMode(...)` |
| **`PropertiesService`** | Menyimpan secret, ID folder, & config aman | `getScriptProperties().getProperty(key)`, `.setProperty(key, val)` (seperti file `.env`!) |
| **`CacheService`** | Cache memori cepat (TTL maks 6 jam) | `getScriptCache().put(key, val, seconds)`, `.get(key)`, `.remove(key)` (cocok untuk **Session Token**!) |
| **`LockService`** | Mengunci akses tulis agar tidak bentrok | `getScriptLock().waitLock(10000)`, `.releaseLock()` (wajib saat banyak user submit bersamaan!) |
| **`Utilities`** | Helper hashing, Base64, UUID, & format tanggal | `computeDigest(SHA_256, ...)`, `base64Decode(str)`, `newBlob(bytes, mime, name)`, `getUuid()`, `formatDate(...)` |
| **`Session` & `MailApp`** | Identitas akun Google & kirim email otomatis | `Session.getActiveUser().getEmail()`, `MailApp.sendEmail({ to, subject, htmlBody, attachments })` |

*(Plus **`UrlFetchApp.fetch(url, options)`** jika suatu saat kamu ingin memanggil REST API eksternal seperti WhatsApp Gateway, Telegram Bot, atau backend Golang!)*

## 3. Memahami Batasan (Quota) Apps Script Sejak Awal

Karena serverless gratis, Google menerapkan batas agar server tidak disalahgunakan. Pahami 4 batas terpenting ini:

| Batasan | Akun Gmail Gratis (`@gmail.com`) | Google Workspace (Kantor) |
|---|---|---|
| Maksimal durasi 1 eksekusi fungsi | **6 menit** | **6 menit** |
| Maksimal ukuran 1 file upload (Blob) | **50 MB** | **50 MB** |
| Kuota kirim email (`MailApp`) | **100 email / hari** | **1.500 email / hari** |
| Maksimal ukuran nilai di `CacheService` | **100 KB / key** (maks TTL 6 jam) | **100 KB / key** (maks TTL 6 jam) |

> **Prinsip Penting:** Karena batas eksekusi adalah 6 menit dan setiap panggilan ke Google Sheets lewat jaringan internal punya latency ~100-300 ms, **jangan pernah memanggil `getValue()` atau `setValue()` di dalam loop `for`!** Selalu baca/tulis sekaligus memakai `getValues()` dan `setValues()` (kita praktekkan di Part 2!).

## 4. Program Pertamamu di Apps Script (2 Menit!)

1. Buka [script.google.com](https://script.google.com/) lalu klik **New project**.
2. Ganti nama proyek menjadi `BelajarGAS`.
3. Tulis kode berikut di `Code.gs`:

```javascript
function haloAppsScript() {
  const waktu = Utilities.formatDate(new Date(), "Asia/Jakarta", "dd MMM yyyy HH:mm:ss");
  const uuid = Utilities.getUuid();

  Logger.log("Halo dari Google Apps Script V8!");
  Logger.log("Waktu WIB : " + waktu);
  Logger.log("Random ID : " + uuid);
}
```

4. Klik **Save** (ikon disket), pilih fungsi `haloAppsScript` di toolbar atas, lalu klik **Run**. Kamu akan melihat output-nya di panel **Execution log** di bagian bawah!

## 5. Referensi Dokumentasi Resmi

- [Google Apps Script Official Overview](https://developers.google.com/apps-script/overview)
- [Google Apps Script Reference - All Services](https://developers.google.com/apps-script/reference)
- [Quotas for Google Services](https://developers.google.com/apps-script/guides/services/quotas)

---

## Tantangan Mini

### Tantangan 1: Memilih Service yang Tepat
Kamu ingin menyimpan **Secret Key** untuk hashing password serta **Folder ID Google Drive** agar tidak di-hardcode di kode JavaScript, dan menyimpan **Session Token** login yang otomatis hangus setelah 30 menit. Service Apps Script mana yang tepat untuk masing-masing kebutuhan?

<details>
<summary>Lihat solusi</summary>

1. **Secret Key & Folder ID:** simpan di **`PropertiesService.getScriptProperties()`** karena bersifat persisten (tidak hilang setelah script selesai) dan aman seperti `.env`.
2. **Session Token berumur 30 menit:** simpan di **`CacheService.getScriptCache()`** dengan TTL `1800` detik (`cache.put(token, userJson, 1800)`) karena cepat di memori dan otomatis kedaluwarsa tanpa perlu menghapus manual!

</details>

### Tantangan 2: Container-Bound vs Standalone Script
Kapan sebaiknya kamu memilih **Standalone Script** (`openById`) dibanding **Container-Bound Script** (`getActiveSpreadsheet`)?

<details>
<summary>Lihat solusi</summary>

Pilih **Standalone Script** saat membangun Web App terpadu yang terhubung ke banyak file sekaligus (beberapa Spreadsheet, folder Drive, dan template Docs), atau ketika ingin mengelola kode secara profesional memakai Git + `clasp` + Antigravity tanpa terikat pada satu file Google Sheet tertentu.

</details>

---

**Lanjut ke bagian berikutnya:** [Bagian 2 - Menguasai Google Sheets (`SpreadsheetApp`) Step-by-Step: CRUD Cepat (Batch), Validasi, & `LockService`](/blog/appscript-dasar-02-google-sheets-crud-batch-lockservice)
