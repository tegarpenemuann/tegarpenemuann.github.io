---
title: "Cheat Sheet Lengkap Google Apps Script: 10 Service Utama, Referensi Resmi, Contoh Kode, & Simulasi UI"
description: "Halaman cheat sheet khusus Google Apps Script untuk pemula hingga produksi: SpreadsheetApp, DriveApp, DocumentApp, HtmlService, PropertiesService, CacheService, LockService, Utilities, Session, MailApp, & UrlFetchApp lengkap dengan link dokumentasi resmi dan simulasi visual."
---

# Cheat Sheet Lengkap Google Apps Script (Referensi Pemula + Simulasi UI)

Halaman ini adalah **kamus praktis** pendamping [Bagian 1 - Pengenalan Google Apps Script](/blog/appscript-dasar-01-pengenalan-arsitektur-fungsi-dasar). Setiap service bawaan dilengkapi **link dokumentasi resmi Google**, **simulasi visual UI interaktif** (tabel Google Sheets, explorer Google Drive, dokumen Docs, Web App, dll.), **daftar fungsi kunci**, dan **contoh kode siap pakai**.

> **Daftar Isi Cepat:** [1. SpreadsheetApp](#_1-spreadsheetapp-google-sheets) · [2. DriveApp](#_2-driveapp-google-drive) · [3. DocumentApp](#_3-documentapp-google-docs) · [4. HtmlService](#_4-htmlservice-web-app-ui) · [5. PropertiesService](#_5-propertiesservice-env-rahasia) · [6. CacheService](#_6-cacheservice-cache-session) · [7. LockService](#_7-lockservice-anti-bentrok) · [8. Utilities](#_8-utilities-helper-hashing) · [9. Session & MailApp](#_9-session-mailapp-akun-email) · [10. UrlFetchApp](#_10-urlfetchapp-rest-api-eksternal)

---

## 1. `SpreadsheetApp` (Google Sheets)

Digunakan untuk membaca, menambah, memperbarui, dan menghapus data di Google Sheets layaknya database tabel.

- **Referensi Resmi:** [SpreadsheetApp Reference (Google Developers)](https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app?hl=id)

<GasPreview demo="sheets" lang="id" caption="Simulasi Google Sheets: klik tombol untuk mencoba getValues(), appendRow(), & setValues()" />

### Fungsi Kunci `SpreadsheetApp`

| Fungsi | Kegunaan |
|---|---|
| `SpreadsheetApp.openById(id)` | Membuka file Spreadsheet berdasarkan ID dari URL (wajib untuk Standalone Script) |
| `SpreadsheetApp.getActiveSpreadsheet()` | Mengambil Spreadsheet aktif (khusus Container-Bound Script) |
| `ss.getSheetByName("Produk")` | Memilih tab/lembar kerja tertentu |
| `sheet.getDataRange().getValues()` | Membaca seluruh sel berisi data sekaligus sebagai array 2D `[[...], [...]]` |
| `sheet.getRange(row, col, numRows, numCols).setValues(data)` | Menulis banyak baris/kolom sekaligus (jauh lebih cepat daripada loop `setValue`) |
| `sheet.appendRow([a, b, c])` | Menambahkan 1 baris baru di paling bawah tabel |
| `sheet.getLastRow()` | Mengetahui nomor baris terakhir yang terisi data |
| `SpreadsheetApp.flush()` | Memaksa semua perubahan tertunda langsung ditulis sebelum proses berikutnya (misal sebelum ekspor PDF) |

### Contoh Kode

```javascript
function demoSpreadsheet() {
  const ss = SpreadsheetApp.openById("ID_SPREADSHEET_KAMU");
  const sheet = ss.getSheetByName("Produk");

  // 1. Baca semua data sekaligus (array 2D)
  const rows = sheet.getDataRange().getValues();
  const [header, ...data] = rows;
  Logger.log("Header: " + header.join(", "));
  Logger.log("Jumlah baris data: " + data.length);

  // 2. Tambah 1 baris baru di bawah
  sheet.appendRow(["PRD-04", "Mouse Wireless", 15, "Tersedia"]);

  // 3. Update beberapa sel sekaligus (baris 3, kolom 3-4 => C3:D3)
  sheet.getRange(3, 3, 1, 2).setValues([[0, "Habis"]]);
}
```

---

## 2. `DriveApp` (Google Drive)

Digunakan untuk membuat folder otomatis, menyimpan file hasil upload/PDF (`Blob`), menyalin template, serta mengatur izin berbagi link.

- **Referensi Resmi:** [DriveApp Reference (Google Developers)](https://developers.google.com/apps-script/reference/drive/drive-app?hl=id)

<GasPreview demo="drive" lang="id" caption="Simulasi Google Drive: coba buat folder, simpan file PDF, & ubah izin sharing" />

### Fungsi Kunci `DriveApp`

| Fungsi | Kegunaan |
|---|---|
| `DriveApp.getFolderById(folderId)` | Mengambil objek folder tujuan di Google Drive |
| `folder.createFolder("2026-12")` | Membuat sub-folder baru di dalam folder |
| `folder.createFile(blob)` | Menyimpan file (`Blob` gambar, PDF, CSV, dll.) ke dalam folder |
| `DriveApp.getFileById(fileId)` | Mengambil referensi file yang sudah ada |
| `file.makeCopy("Nama Baru", folderTujuan)` | Menyalin template file ke folder tujuan |
| `file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW)` | Membuka akses baca lewat link |
| `file.getUrl()` / `file.getId()` | Mengambil tautan Google Drive atau ID unik file |
| `file.setTrashed(true)` | Memindahkan file sementara ke Trash |

### Contoh Kode

```javascript
function demoDrive() {
  const root = DriveApp.getFolderById("ID_FOLDER_ARSIP");

  // 1. Buat folder bulanan
  const subFolder = root.createFolder("2026-12");

  // 2. Buat file teks/PDF dari Blob dan simpan ke folder
  const blob = Utilities.newBlob("Halo arsip Drive!", "text/plain", "catatan.txt");
  const file = subFolder.createFile(blob);

  // 3. Atur izin baca lewat link
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  Logger.log("Link file: " + file.getUrl());
}
```

---

## 3. `DocumentApp` (Google Docs)

Digunakan untuk membuka template surat/invoice Google Docs, mengganti teks placeholder dengan data dinamis, lalu mengekspornya menjadi PDF lewat `DriveApp`.

- **Referensi Resmi:** [DocumentApp Reference (Google Developers)](https://developers.google.com/apps-script/reference/document/document-app?hl=id)

<GasPreview demo="docs" lang="id" caption="Simulasi Google Docs: lihat perubahan Template -> replaceText() -> Ekspor PDF" />

### Fungsi Kunci `DocumentApp`

| Fungsi | Kegunaan |
|---|---|
| `DocumentApp.openById(docId)` | Membuka file Google Docs berdasarkan ID |
| `doc.getBody()` | Mengambil isi utama dokumen untuk diedit |
| `body.replaceText(pattern, nilai)` | Mengganti placeholder (regex) di seluruh isi dokumen |
| `body.appendParagraph(teks)` | Menambahkan paragraf baru di akhir dokumen |
| `body.appendTable(data2D)` | Menyisipkan tabel rincian item dari array 2D |
| `doc.saveAndClose()` | **Wajib dipanggil** sebelum konversi ke PDF agar hasil edit tersimpan |

### Contoh Kode

```javascript
function buatInvoicePdf(nama, nomor, total) {
  const templateFile = DriveApp.getFileById("ID_TEMPLATE_DOCS");
  const folderTujuan = DriveApp.getFolderById("ID_FOLDER_PDF");

  // 1. Salin template agar file asli tidak rusak
  const salinan = templateFile.makeCopy("Invoice_" + nomor, folderTujuan);
  const doc = DocumentApp.openById(salinan.getId());
  const body = doc.getBody();

  // 2. Ganti placeholder
  body.replaceText("\\{\\{NOMOR\\}\\}", nomor);
  body.replaceText("\\{\\{NAMA\\}\\}", nama);
  body.replaceText("\\{\\{TOTAL\\}\\}", total);
  body.replaceText("\\{\\{TANGGAL\\}\\}", Utilities.formatDate(new Date(), "Asia/Jakarta", "dd MMM yyyy"));

  // 3. Simpan perubahan lalu ubah ke PDF
  doc.saveAndClose();
  const pdfBlob = salinan.getAs("application/pdf").setName("Invoice_" + nomor + ".pdf");
  const pdfFile = folderTujuan.createFile(pdfBlob);

  // 4. Hapus salinan Docs sementara
  salinan.setTrashed(true);
  return pdfFile.getUrl();
}
```

---

## 4. `HtmlService` (Web App UI)

Digunakan untuk merender antarmuka HTML/CSS/JS sebagai Web App lewat fungsi `doGet(e)` dan menghubungkan frontend ke backend lewat `google.script.run`.

- **Referensi Resmi:** [HtmlService Reference (Google Developers)](https://developers.google.com/apps-script/reference/html/html-service?hl=id)

<GasPreview demo="html" lang="id" caption="Simulasi Web App HtmlService: coba kirim form lewat google.script.run" />

### Fungsi Kunci `HtmlService`

| Fungsi | Kegunaan |
|---|---|
| `HtmlService.createTemplateFromFile("index")` | Memuat file HTML dan mendukung scriptlet (bisa inject variabel/partial file) |
| `template.evaluate()` | Menjalankan template dan mengubahnya menjadi `HtmlOutput` siap tampil |
| `HtmlService.createHtmlOutputFromFile("partials")` | Mengambil potongan HTML murni (cocok untuk helper `include()`) |
| `output.setTitle("Judul App")` | Mengatur judul tab browser Web App |
| `output.addMetaTag("viewport", "width=device-width, initial-scale=1")` | Membuat tampilan responsif di layar HP |
| `output.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)` | Mengizinkan Web App di-embed di Google Sites atau iframe |

### Contoh Kode

```javascript
// Code.gs
function doGet() {
  return HtmlService.createTemplateFromFile("index")
    .evaluate()
    .setTitle("Portal Internal")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

function simpanData(nama, divisi) {
  return { ok: true, pesan: "Tersimpan: " + nama + " (" + divisi + ")" };
}
```

```html
<!-- index.html -->
<button onclick="kirim()">Simpan</button>
<script>
  function kirim() {
    google.script.run
      .withSuccessHandler((res) => alert(res.pesan))
      .withFailureHandler((err) => alert("Error: " + err.message))
      .simpanData("Rina Kusuma", "Finance");
  }
</script>
```

---

## 5. `PropertiesService` (`.env` Rahasia)

Digunakan untuk menyimpan konfigurasi persisten seperti ID Spreadsheet, ID Folder Drive, dan Secret Key agar tidak pernah di-hardcode di kode JavaScript.

- **Referensi Resmi:** [PropertiesService Reference (Google Developers)](https://developers.google.com/apps-script/reference/properties/properties-service?hl=id)

<GasPreview demo="properties" lang="id" caption="Simulasi Script Properties: penyimpanan key-value aman setara file .env" />

### Fungsi Kunci `PropertiesService`

| Fungsi | Kegunaan |
|---|---|
| `PropertiesService.getScriptProperties()` | Konfigurasi global yang dibagikan ke seluruh user proyek |
| `PropertiesService.getUserProperties()` | Preferensi khusus per pengguna yang sedang login |
| `props.setProperty(key, value)` | Menyimpan 1 pasangan key-value (harus bertipe `string`) |
| `props.setProperties({ K1: "V1", K2: "V2" })` | Menyimpan banyak konfigurasi sekaligus |
| `props.getProperty(key)` | Membaca nilai konfigurasi (mengembalikan `null` jika tidak ada) |
| `props.deleteProperty(key)` | Menghapus konfigurasi tertentu |

### Contoh Kode

```javascript
function setupConfig() {
  const props = PropertiesService.getScriptProperties();
  props.setProperties({
    SHEET_ID: "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs",
    DRIVE_FOLDER_ID: "19kLmNoPqRsTuVwXyZ0123456",
    APP_SECRET: "ganti_dengan_string_acak_panjang"
  });
}

function getSheetId() {
  return PropertiesService.getScriptProperties().getProperty("SHEET_ID");
}
```

---

## 6. `CacheService` (Cache & Session)

Penyimpanan sementara di memori super cepat dengan masa berlaku (**TTL**) maksimal **6 jam (`21600` detik)** dan ukuran maksimal `100 KB` per key. Sangat ideal untuk **Session Token login** dan cache data master.

- **Referensi Resmi:** [CacheService Reference (Google Developers)](https://developers.google.com/apps-script/reference/cache/cache-service?hl=id)

<GasPreview demo="cache" lang="id" caption="Simulasi CacheService: uji simpan token dengan TTL, baca (HIT/MISS), & hapus" />

### Fungsi Kunci `CacheService`

| Fungsi | Kegunaan |
|---|---|
| `CacheService.getScriptCache()` | Cache bersama untuk seluruh script/Web App |
| `cache.put(key, value, expirationInSeconds)` | Menyimpan string di memori dengan batas waktu (default 600 dtk, maks 21600 dtk) |
| `cache.get(key)` | Mengambil nilai dari cache (`null` jika belum ada atau sudah kedaluwarsa) |
| `cache.remove(key)` | Menghapus key lebih awal (misalnya saat user klik Logout) |

### Contoh Kode

```javascript
function buatSession(email, role) {
  const token = Utilities.getUuid();
  const cache = CacheService.getScriptCache();
  // Berlaku 30 menit (1800 detik)
  cache.put("sess_" + token, JSON.stringify({ email, role }), 1800);
  return token;
}

function cekSession(token) {
  const raw = CacheService.getScriptCache().get("sess_" + token);
  return raw ? JSON.parse(raw) : null;
}
```

---

## 7. `LockService` (Anti Bentrok / Race Condition)

Mencegah 2 atau lebih user menimpa baris Google Sheets yang sama ketika menekan tombol Submit di detik yang bersamaan.

- **Referensi Resmi:** [LockService Reference (Google Developers)](https://developers.google.com/apps-script/reference/lock/lock-service?hl=id)

<GasPreview demo="lock" lang="id" caption="Simulasi LockService: bandingkan antrean aman vs bentrok data (race condition)" />

### Fungsi Kunci `LockService`

| Fungsi | Kegunaan |
|---|---|
| `LockService.getScriptLock()` | Mengambil mutex global agar antrean tulis berjalan satu per satu |
| `lock.waitLock(10000)` | Menunggu hingga 10 detik sampai giliran menulis diperoleh (throw error jika timeout) |
| `lock.tryLock(10000)` | Sama seperti `waitLock`, tetapi mengembalikan `true`/`false` tanpa melempar error |
| `lock.releaseLock()` | **Wajib ditaruh di blok `finally`** agar kunci selalu dilepas meskipun terjadi error |

### Contoh Kode

```javascript
function tambahOrderAman(item, qty) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000); // Tunggu maks 10 detik
  try {
    const sheet = SpreadsheetApp.openById(getSheetId()).getSheetByName("Order");
    const nomorUrut = sheet.getLastRow();
    sheet.appendRow(["ORD-" + nomorUrut, item, qty, new Date()]);
    SpreadsheetApp.flush();
    return { ok: true, nomor: "ORD-" + nomorUrut };
  } finally {
    lock.releaseLock(); // Wajib dilepas!
  }
}
```

---

## 8. `Utilities` (Helper, Hashing, Base64, & Tanggal)

Kumpulan fungsi utilitas harian: format tanggal zona waktu WIB/WITA/WIT, generator UUID, hashing `SHA-256` untuk password, serta konversi Base64 ke `Blob`.

- **Referensi Resmi:** [Utilities Reference (Google Developers)](https://developers.google.com/apps-script/reference/utilities/utilities?hl=id)

<GasPreview demo="utilities" lang="id" caption="Simulasi Utilities: klik tiap tab untuk melihat input dan hasil output-nya" />

### Fungsi Kunci `Utilities`

| Fungsi | Kegunaan |
|---|---|
| `Utilities.formatDate(date, "Asia/Jakarta", "dd/MM/yyyy HH:mm")` | Memformat objek `Date` sesuai zona waktu |
| `Utilities.getUuid()` | Membuat ID acak unik (UUID v4) untuk ID transaksi atau token |
| `Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, teks)` | Menghasilkan array byte hash SHA-256 |
| `Utilities.base64Decode(str)` / `Utilities.base64Encode(bytes)` | Konversi file upload frontend (Base64) ke bytes dan sebaliknya |
| `Utilities.newBlob(bytes, mimeType, fileName)` | Membungkus bytes menjadi `Blob` siap simpan ke Drive atau lampiran email |
| `Utilities.sleep(1000)` | Menjeda eksekusi selama milidetik tertentu (misal retry API) |

### Contoh Kode

```javascript
function hashSha256(teks) {
  const rawBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, teks);
  return rawBytes
    .map((b) => ((b < 0 ? b + 256 : b).toString(16).padStart(2, "0")))
    .join("");
}

function contohUtilities() {
  const tgl = Utilities.formatDate(new Date(), "Asia/Jakarta", "dd MMM yyyy HH:mm");
  const id = Utilities.getUuid();
  Logger.log({ tgl, id, hash: hashSha256("rahasia+salt") });
}
```

---

## 9. `Session` & `MailApp` (Identitas Akun & Kirim Email)

`Session` mengambil identitas akun & zona waktu script, sedangkan `MailApp` mengirim email teks maupun HTML lengkap dengan lampiran PDF/gambar (gratis hingga **100 email/hari** di `@gmail.com`).

- **Referensi Resmi `Session`:** [Session Reference (Google Developers)](https://developers.google.com/apps-script/reference/base/session?hl=id)
- **Referensi Resmi `MailApp`:** [MailApp Reference (Google Developers)](https://developers.google.com/apps-script/reference/mail/mail-app?hl=id)

<GasPreview demo="mail" lang="id" caption="Simulasi Gmail & MailApp: coba kirim email berlampiran PDF & pantau sisa kuota harian" />

### Fungsi Kunci `Session` & `MailApp`

| Fungsi | Kegunaan |
|---|---|
| `Session.getActiveUser().getEmail()` | Mengambil email akun Google user yang aktif (ideal di domain Workspace) |
| `Session.getScriptTimeZone()` | Mengetahui zona waktu default proyek Apps Script |
| `MailApp.sendEmail({ to, subject, htmlBody, attachments })` | Mengirim email HTML rapi lengkap dengan lampiran `Blob` |
| `MailApp.getRemainingDailyQuota()` | Mengecek sisa kuota pengiriman email untuk hari ini |

### Contoh Kode

```javascript
function kirimInvoiceEmail(emailTujuan, nomor, pdfFile) {
  const sisa = MailApp.getRemainingDailyQuota();
  if (sisa <= 0) throw new Error("Kuota email harian habis.");

  MailApp.sendEmail({
    to: emailTujuan,
    subject: "Invoice #" + nomor,
    htmlBody: "<p>Halo,</p><p>Terlampir invoice PDF Anda.</p>",
    attachments: [pdfFile.getAs(MimeType.PDF)]
  });
}
```

---

## 10. `UrlFetchApp` (Memanggil REST API Eksternal)

Menghubungkan Google Apps Script ke dunia luar: kirim notifikasi ke Telegram/WhatsApp Gateway, tarik data dari API publik, atau integrasi ke backend Golang/Node.js.

- **Referensi Resmi:** [UrlFetchApp Reference (Google Developers)](https://developers.google.com/apps-script/reference/url-fetch/url-fetch-app?hl=id)

<GasPreview demo="urlfetch" lang="id" caption="Simulasi UrlFetchApp: bandingkan request GET JSON & POST Webhook" />

### Fungsi Kunci `UrlFetchApp`

| Fungsi | Kegunaan |
|---|---|
| `UrlFetchApp.fetch(url, options)` | Mengirim HTTP request (`get`, `post`, `put`, `delete`) |
| `res.getResponseCode()` | Membaca kode status HTTP (`200`, `201`, `400`, `500`) |
| `res.getContentText()` | Membaca body respons sebagai string (lalu parse dengan `JSON.parse`) |
| `muteHttpExceptions: true` | Mencegah script langsung crash saat API membalas status 4xx/5xx agar bisa ditangani rapi |

### Contoh Kode

```javascript
function kirimWebhook(pesan) {
  const url = "https://api.example.com/v1/notify";
  const res = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: "Bearer " + PropertiesService.getScriptProperties().getProperty("API_TOKEN") },
    payload: JSON.stringify({ text: pesan }),
    muteHttpExceptions: true
  });

  if (res.getResponseCode() >= 400) {
    throw new Error("Webhook gagal: " + res.getContentText());
  }
  return JSON.parse(res.getContentText());
}
```

---

## Referensi Resmi Lainnya

- [Google Apps Script - Semua Reference API](https://developers.google.com/apps-script/reference?hl=id)
- [Batas Kuota Layanan Google Apps Script](https://developers.google.com/apps-script/guides/services/quotas?hl=id)
- [Kembali ke Bagian 1 - Pengenalan Google Apps Script](/blog/appscript-dasar-01-pengenalan-arsitektur-fungsi-dasar)
- [Lanjut ke Bagian 2 - CRUD Google Sheets Step-by-Step](/blog/appscript-dasar-02-google-sheets-crud-batch-lockservice)
