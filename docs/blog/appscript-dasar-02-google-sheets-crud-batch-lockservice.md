---
title: "Menguasai Google Sheets (SpreadsheetApp) Step-by-Step: CRUD Cepat (Batch), Validasi, & LockService"
---

# Menguasai Google Sheets (`SpreadsheetApp`) Step-by-Step: CRUD Cepat (Batch), Validasi, & `LockService`

Google Sheets adalah "database" tercepat dan paling mudah dilihat langsung oleh tim non-teknis. Namun, kesalahan paling umum pemula Apps Script adalah menulis kode baca/tulis sel satu per satu di dalam loop sehingga aplikasi melambat 50x lipat, atau lupa memakai **`LockService`** sehingga dua user yang submit bersamaan saling menimpa baris!

Di bagian ini kita membangun **layer Repository (`SheetRepo.gs`)** yang bersih, cepat, dan aman untuk CRUD penuh di Google Sheets.

## 1. Step 1: Siapkan Struktur Sheet & Simpan ID di `PropertiesService`

1. Buat Google Sheet baru di Google Drive dengan nama **`DB_Aplikasi_GAS`**.
2. Ambil **Spreadsheet ID** dari URL browser:
   ```text
   https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit
                                          |______ SPREADSHEET_ID _____|
   ```
3. Buat tab (sheet) bernama **`tasks`** dengan header di **Baris 1**:
   `id` | `title` | `category` | `status` | `owner_email` | `file_url` | `pdf_url` | `created_at`
4. Di Editor Apps Script, buka **Project Settings (ikon gerigi) -> Script Properties -> Add script property**:
   - Property: `SPREADSHEET_ID`
   - Value: *(paste ID Spreadsheet kamu)*

## 2. Aturan Emas Performa: Batch `getValues()` vs Anti-Pattern Loop

- **LAMBAT (Jangan lakukan!):** Memanggil `sheet.getRange(i, 1).getValue()` di dalam loop `for (let i = 2; i <= 500; i++)` = **500 kali panggilan server (~45 detik!)**.
- **CEPAT (Wajib!):** Memanggil `sheet.getDataRange().getValues()` **1 kali saja** untuk mengambil seluruh tabel sebagai array 2 dimensi `[][]` di memori JavaScript (**~0.2 detik!**), lalu olah di RAM!

## 3. Step 2: Menulis Layer CRUD + `LockService` (`SheetRepo.gs`)

Buat file baru `SheetRepo.gs` di proyek Apps Script kamu:

```javascript
/**
 * Helper mengambil sheet berdasarkan nama menggunakan SPREADSHEET_ID di Script Properties.
 */
function getSheet_(sheetName) {
  const ssId = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if (!ssId) {
    throw new Error("Script Property SPREADSHEET_ID belum diatur!");
  }
  const ss = SpreadsheetApp.openById(ssId);
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw new Error("Tab sheet tidak ditemukan: " + sheetName);
  }
  return sheet;
}

/**
 * READ: Membaca seluruh data sebagai Array of Objects (menggunakan baris 1 sebagai key).
 */
function listTasksByOwner(ownerEmail) {
  const sheet = getSheet_("tasks");
  const rows = sheet.getDataRange().getValues();
  if (rows.length <= 1) return [];

  const headers = rows[0];
  const results = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = row[idx];
    });
    if (!ownerEmail || obj.owner_email === ownerEmail) {
      results.push(obj);
    }
  }
  return results;
}

/**
 * CREATE: Menambah baris baru dengan proteksi LockService (anti race condition!).
 */
function createTask(payload, ownerEmail) {
  if (!payload || !payload.title || !payload.title.trim()) {
    throw new Error("Judul tugas wajib diisi");
  }

  const lock = LockService.getScriptLock();
  // Tunggu maksimal 10 detik jika ada user lain yang sedang menulis
  lock.waitLock(10000);

  try {
    const sheet = getSheet_("tasks");
    const id = "TSK-" + Utilities.getUuid().slice(0, 8).toUpperCase();
    const now = new Date().toISOString();

    const newRow = [
      id,
      payload.title.trim(),
      (payload.category || "Umum").trim(),
      "OPEN",
      ownerEmail,
      payload.file_url || "",
      "",
      now
    ];

    sheet.appendRow(newRow);
    SpreadsheetApp.flush(); // Pastikan langsung tertulis sebelum lock dilepas!

    return {
      id: id,
      title: newRow[1],
      category: newRow[2],
      status: newRow[3],
      owner_email: ownerEmail,
      file_url: newRow[5],
      pdf_url: "",
      created_at: now
    };
  } finally {
    lock.releaseLock(); // WAJIB di dalam finally agar lock tidak pernah macet!
  }
}

/**
 * UPDATE: Mengubah status atau melampirkan URL PDF berdasarkan ID + cek kepemilikan!
 */
function updateTaskStatus(taskId, newStatus, ownerEmail) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const sheet = getSheet_("tasks");
    const rows = sheet.getDataRange().getValues();

    for (let i = 1; i < rows.length; i++) {
      // Kolom 0 = id, Kolom 3 = status, Kolom 4 = owner_email
      if (rows[i][0] === taskId) {
        if (rows[i][4] !== ownerEmail) {
          throw new Error("Akses ditolak: bukan pemilik data");
        }
        // Ingat: index baris di Sheets mulai dari 1 (jadi i + 1), kolom status = 4!
        sheet.getRange(i + 1, 4).setValue(newStatus);
        SpreadsheetApp.flush();
        return { updated: true, id: taskId, status: newStatus };
      }
    }
    throw new Error("Tugas tidak ditemukan: " + taskId);
  } finally {
    lock.releaseLock();
  }
}

/**
 * DELETE: Menghapus baris berdasarkan ID + cek kepemilikan.
 */
function deleteTaskById(taskId, ownerEmail) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const sheet = getSheet_("tasks");
    const rows = sheet.getDataRange().getValues();

    for (let i = 1; i < rows.length; i++) {
      if (rows[i][0] === taskId) {
        if (rows[i][4] !== ownerEmail) {
          throw new Error("Akses ditolak: bukan pemilik data");
        }
        sheet.deleteRow(i + 1);
        SpreadsheetApp.flush();
        return { deleted: true, id: taskId };
      }
    }
    throw new Error("Tugas tidak ditemukan: " + taskId);
  } finally {
    lock.releaseLock();
  }
}
```

> **Trik Penamaan Fungsi Privat (`_` di akhir):** Di Apps Script, fungsi yang diakhiri garis bawah seperti `getSheet_()` bersifat **privat**, artinya tidak bisa dipanggil langsung dari browser via `google.script.run` dan tidak muncul di dropdown *Run*! Selalu beri akhiran `_` pada helper internal!

## 4. Uji Cepat CRUD dari Editor Apps Script

```javascript
function testCrudSheets() {
  const created = createTask({ title: "Belajar SpreadsheetApp", category: "Belajar" }, "alya@example.com");
  Logger.log("Created: " + JSON.stringify(created));

  const list = listTasksByOwner("alya@example.com");
  Logger.log("Total tasks: " + list.length);

  updateTaskStatus(created.id, "DONE", "alya@example.com");
  Logger.log("Status updated ke DONE!");
}
```

## 5. Referensi Dokumentasi Resmi

- [Google Apps Script - `SpreadsheetApp` Reference](https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app)
- [Google Apps Script - `LockService` Reference](https://developers.google.com/apps-script/reference/lock/lock-service)
- [Best Practices - Use Batch Operations](https://developers.google.com/apps-script/guides/support/best-practices#use_batch_operations)

---

## Tantangan Mini

### Tantangan 1: Jebakan Index 0 vs 1 di Google Sheets
Pada array JavaScript `rows = sheet.getDataRange().getValues()`, baris pertama data (di bawah header) berada di `rows[1]`. Jika kamu ingin mengedit kolom ke-6 (`file_url`) pada baris tersebut dengan `sheet.getRange(row, col)`, angka `row` dan `col` berapa yang harus dimasukkan?

<details>
<summary>Lihat solusi</summary>

**`sheet.getRange(2, 6)`**!
Array JavaScript menggunakan index berbasis **0** (`rows[0]` = baris 1 header, `rows[1]` = baris 2 data), sedangkan `sheet.getRange(row, col)` di Google Sheets menggunakan index berbasis **1** (baris 2, kolom 6 = F2).

</details>

### Tantangan 2: Mengapa `SpreadsheetApp.flush()` Dipanggil Sebelum `lock.releaseLock()`?
Apa risiko yang terjadi di `createTask` jika kita langsung memanggil `lock.releaseLock()` tanpa `SpreadsheetApp.flush()`?

<details>
<summary>Lihat solusi</summary>

Apps Script secara internal menggabungkan (*buffer*) beberapa perubahan spreadsheet agar cepat dan baru menulisnya saat fungsi selesai. Jika `lock.releaseLock()` dilepas sebelum `SpreadsheetApp.flush()`, request dari user kedua yang masuk duluan bisa membaca data lama sebelum perubahan user pertama benar-benar tersimpan ke Google Sheets!

</details>

---

**Bagian sebelumnya:** [Bagian 1 - Pengenalan Apps Script & Peta Fungsi Utama](/blog/appscript-dasar-01-pengenalan-arsitektur-fungsi-dasar) | **Bagian berikutnya:** [Bagian 3 - Membangun Web App Interaktif dengan `HtmlService`, `doGet()`, & Komunikasi `google.script.run`](/blog/appscript-dasar-03-web-app-htmlservice-google-script-run)
