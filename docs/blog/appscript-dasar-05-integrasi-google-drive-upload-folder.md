---
title: "Integrasi Google Drive (DriveApp): Folder Otomatis, Upload File Base64 ke Blob, Izin Berbagi, & Simpan Link ke Sheets"
---

# Integrasi Google Drive (`DriveApp`): Folder Otomatis, Upload File Base64 ke Blob, Izin Berbagi, & Simpan Link ke Sheets

Di hampir semua aplikasi kantor (reimbursement, laporan lapangan, pengajuan dokumen, atau tugas dengan lampiran foto/PDF), user perlu **mengunggah file dari Web App**, lalu sistem menyimpannya dengan rapi ke **folder Google Drive per bulan (`2026-12`)** dan mencatat link-nya otomatis di **Google Sheets**!

Di bagian ini kita membangun fitur **Upload File Aman ke Google Drive** dari frontend Web App sampai tersimpan di Drive + Sheets!

## 1. Alur Upload File di Apps Script Web App

```mermaid
flowchart LR
    INPUT["Browser: input type='file'"] -->|"FileReader.readAsDataURL()"| B64["Base64 String + mimeType + fileName"]
    B64 -->|"google.script.run.apiUploadFile(token, payload)"| GAS["DriveService.gs (Validasi Auth, MIME, & Ukuran)"]
    GAS -->|"Utilities.base64Decode -> newBlob -> createFile"| DRV[("Google Drive / Uploads / 2026-12")]
    DRV -->|"file.getUrl()"| SHEET[("Simpan URL ke Google Sheets")]
```

## 2. Step 1: Siapkan Folder Root di Google Drive

1. Buka Google Drive dan buat folder utama bernama **`GAS_Uploads`**.
2. Buka folder tersebut, lalu salin **Folder ID** dari URL browser:
   ```text
   https://drive.google.com/drive/folders/1XyZ987654321AbCdEfGhIj
                                          |______ FOLDER_ID _____|
   ```
3. Simpan di **Project Settings -> Script Properties**:
   - Property: `DRIVE_UPLOAD_FOLDER_ID`
   - Value: *(paste Folder ID tadi)*

## 3. Step 2: Backend Google Drive Service (`DriveService.gs`)

Perhatikan 4 praktik keamanan wajib saat menerima upload file:
1. **Wajib verifikasi `requireSession_(token)`** di baris pertama.
2. **Whitelist MIME Type** (hanya izinkan `image/jpeg`, `image/png`, `application/pdf`; tolak `.exe`, `.html`, `.js`!).
3. **Batas ukuran file** (misal maks 5 MB agar cepat dan hemat kuota Drive).
4. **Sanitasi nama file** (hapus karakter aneh) + tambahkan timestamp agar tidak bentrok.

Buat file `DriveService.gs`:

```javascript
const ALLOWED_MIME_TYPES_ = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf"
];
const MAX_UPLOAD_BYTES_ = 5 * 1024 * 1024; // 5 MB

/**
 * Mengambil atau membuat subfolder secara otomatis (misal "2026-12") agar Drive selalu rapi!
 */
function getOrCreateSubFolder_(parentFolder, folderName) {
  const iter = parentFolder.getFoldersByName(folderName);
  if (iter.hasNext()) {
    return iter.next();
  }
  return parentFolder.createFolder(folderName);
}

/**
 * Membersihkan nama file dari karakter ilegal.
 */
function sanitizeFileName_(name) {
  return String(name || "lampiran")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 80);
}

/**
 * API Upload File dari Web App -> Google Drive (Folder per Bulan).
 */
function apiUploadFile(token, payload) {
  const user = requireSession_(token);

  if (!payload || !payload.base64Data || !payload.mimeType) {
    throw new Error("Data file tidak lengkap");
  }

  // 1. Validasi MIME type (whitelist ketat!)
  if (ALLOWED_MIME_TYPES_.indexOf(payload.mimeType) === -1) {
    throw new Error("Tipe file tidak diizinkan. Hanya JPG, PNG, WEBP, atau PDF.");
  }

  // 2. Decode Base64 menjadi byte array & cek ukuran
  const bytes = Utilities.base64Decode(payload.base64Data);
  if (bytes.length > MAX_UPLOAD_BYTES_) {
    throw new Error("Ukuran file maksimal 5 MB");
  }

  // 3. Siapkan folder target berdasarkan tahun-bulan saat ini (misal "2026-12")
  const rootId = PropertiesService.getScriptProperties().getProperty("DRIVE_UPLOAD_FOLDER_ID");
  if (!rootId) {
    throw new Error("Script Property DRIVE_UPLOAD_FOLDER_ID belum diatur");
  }

  const rootFolder = DriveApp.getFolderById(rootId);
  const monthKey = Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM");
  const monthFolder = getOrCreateSubFolder_(rootFolder, monthKey);

  // 4. Buat Blob & simpan file ke Google Drive
  const stamp = Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyyMMdd_HHmmss");
  const safeName = stamp + "_" + sanitizeFileName_(payload.fileName);
  const blob = Utilities.newBlob(bytes, payload.mimeType, safeName);

  const savedFile = monthFolder.createFile(blob);
  savedFile.setDescription("Diunggah oleh: " + user.email);

  // Atur izin berbagi: PRIVATE (hanya pemilik/tim folder) atau ANYONE_WITH_LINK jika perlu preview cepat
  // Rekomendasi keamanan: biarkan mewarisi izin folder private kecuali memang perlu link publik!
  // savedFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  return {
    fileId: savedFile.getId(),
    fileName: savedFile.getName(),
    fileUrl: savedFile.getUrl(),
    sizeBytes: savedFile.getSize()
  };
}
```

## 4. Step 3: Kode Frontend Upload File (`scripts.html`)

Di sisi browser, kita membaca file dengan `FileReader.readAsDataURL(file)`, memotong prefix `data:...;base64,`, lalu mengirimkannya ke `apiUploadFile` via `callServer`:

```html
<script>
  function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        // Potong header "data:image/png;base64," agar tersisa pure base64
        const base64Data = result.split(",")[1] || "";
        resolve(base64Data);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function uploadAttachment(fileInputEl) {
    const file = fileInputEl.files[0];
    if (!file) return "";

    if (file.size > 5 * 1024 * 1024) {
      throw new Error("Ukuran file maksimal 5 MB!");
    }

    const token = sessionStorage.getItem("gas_token") || "";
    const base64Data = await readFileAsBase64(file);

    const uploaded = await callServer("apiUploadFile", token, {
      fileName: file.name,
      mimeType: file.type,
      base64Data: base64Data
    });

    return uploaded.fileUrl; // Lalu simpan fileUrl ini ke createTask({ title, file_url })!
  }
</script>
```

## 5. Daftar Fungsi Penting `DriveApp` yang Sering Dipakai

| Kebutuhan | Kode `DriveApp` |
|---|---|
| Cari file di dalam folder | `folder.getFiles()` (pakai `while (iter.hasNext()) { const f = iter.next(); }`) |
| Pindahkan file ke folder lain | `file.moveTo(targetFolder)` |
| Hapus file dengan aman (ke Trash) | `file.setTrashed(true)` |
| Beri akses view ke email tertentu | `file.addViewer("budi@perusahaan.com")` |
| Ekspor file Docs/Sheets ke PDF | `file.getAs(MimeType.PDF)` |

## 6. Referensi Dokumentasi Resmi

- [Google Apps Script - `DriveApp` Reference](https://developers.google.com/apps-script/reference/drive/drive-app)
- [Google Apps Script - `File` & `setSharing()` Reference](https://developers.google.com/apps-script/reference/drive/file)

---

## Tantangan Mini

### Tantangan 1: Kenapa Jangan Sembarangan Memasang `ANYONE_WITH_LINK`?
Seorang pemula memasang `savedFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW)` pada semua file KTP dan slip gaji yang diunggah ke aplikasi HR. Apa bahayanya dan bagaimana solusi yang lebih aman?

<details>
<summary>Lihat solusi</summary>

Siapa pun yang mendapatkan atau menebak/membocorkan tautan Drive tersebut (misalnya lewat history browser, forward WhatsApp, atau screenshot) bisa langsung mengunduh KTP dan slip gaji tanpa login! Solusi aman: biarkan file tetap **PRIVATE** di dalam folder Drive khusus tim HR (`folder.addViewer(...)`), atau sajikan preview-nya lewat fungsi backend terautentikasi yang mengecek `requireSession_(token)` terlebih dahulu.

</details>

### Tantangan 2: Menghapus File Lama di Drive Saat Tugas Dihapus
Ketika user menghapus sebuah task di Sheets (`deleteTaskById`), bagaimana cara kita agar file lampirannya di Google Drive juga ikut dipindahkan ke Trash supaya Drive tidak penuh sampah?

<details>
<summary>Lihat solusi</summary>

Simpan `file_id` (bukan hanya `file_url`) di kolom Google Sheets, lalu di dalam `deleteTaskById()` panggil `DriveApp.getFileById(fileId).setTrashed(true)` di dalam blok `try-catch` (agar tidak crash jika file sudah lebih dulu dihapus manual oleh admin).

</details>

---

**Bagian sebelumnya:** [Bagian 4 - Login Aman, Hashing, & `CacheService` Session](/blog/appscript-dasar-04-login-aman-session-hashing-properties) | **Bagian berikutnya:** [Bagian 6 - Integrasi Google Docs (`DocumentApp`) -> PDF Otomatis: Template Surat/Invoice, `replaceText()`, & Kirim Email (`MailApp`)](/blog/appscript-dasar-06-integrasi-google-docs-template-pdf-otomatis)
