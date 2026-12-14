---
title: "Membaca PDF Otomatis (OCR Drive API v3 + Regex): Auto-Fill Form Web App & Simpan ke Google Sheets"
---

# Membaca PDF Otomatis (OCR Drive API v3 + Regex): Auto-Fill Form Web App & Simpan ke Google Sheets

Salah satu kebutuhan kantor paling nyata adalah **membaca isi file PDF** (seperti Invoice supplier, bukti transfer, PO, atau formulir scan), lalu otomatis **mengisi kolom Form di Web App** agar user tinggal mengecek sebentar lalu klik **Simpan ke Google Sheets** (tanpa mengetik ulang satu per satu!).

Kabar baiknya: Google Apps Script memiliki mesin **Google Cloud OCR gratis bawaan** melalui **Drive API v3 (`Drive.Files.create`)** yang bisa membaca PDF berbasis teks **maupun PDF hasil scan/foto**!

## 1. Alur Kerja Baca PDF -> Auto-Fill Form -> Simpan ke Sheets

```mermaid
flowchart LR
    UP["1. User pilih PDF di Web App"] -->|"Base64 -> apiParsePdfToForm()"| OCR["2. Drive API v3: Konversi PDF ke Google Docs sementara (OCR)"]
    OCR -->|"DocumentApp.getBody().getText()"| PARSE["3. Ekstrak Field via Regex (No. Invoice, Tanggal, Vendor, Total)"]
    PARSE -->|"Hapus Docs temp + Kembalikan JSON"| FORM["4. Auto-Fill Input Form HTML (User cek & koreksi)"]
    FORM -->|"Klik Simpan"| SHEET[("5. Simpan File PDF ke Drive & Data ke Google Sheets")]
```

> **Kenapa pola "Auto-Fill Form dulu, baru user klik Simpan" (*Human-in-the-Loop*) jauh lebih baik?**
> Hasil OCR dari PDF/scan bisa sesekali salah 1 karakter (misal huruf `O` terbaca angka `0`). Dengan mengisi form Web App otomatis terlebih dahulu, user bisa memverifikasi dalam 3 detik sebelum data resmi masuk ke Google Sheets!

## 2. Step 1: Aktifkan Drive API v3 (Advanced Service)

Bawaan `DriveApp` biasa tidak memiliki fitur OCR. Kita wajib mengaktifkan **Drive API v3**:

1. Di editor Apps Script, klik tanda **`+`** di sebelah menu **Services** (sidebar kiri).
2. Pilih **Drive API**, pastikan **Version: `v3`**, Identifier: **`Drive`**, lalu klik **Add**.
3. Jika memakai **`clasp`** di lokal, tambahkan blok ini di `src/appsscript.json`:

```json
{
  "timeZone": "Asia/Jakarta",
  "runtimeVersion": "V8",
  "dependencies": {
    "enabledAdvancedServices": [
      {
        "userSymbol": "Drive",
        "version": "v3",
        "serviceId": "drive"
      }
    ]
  }
}
```

## 3. Step 2: Backend Ekstrak Teks PDF + Regex Parser (`PdfOcrService.gs`)

Buat file `PdfOcrService.gs`. Kode ini menerima PDF Base64 dari Web App, mengonversinya dengan OCR bahasa Indonesia (`ocrLanguage: "id"`), membaca teksnya, memecahnya menjadi field terstruktur dengan Regex, lalu langsung membuang dokumen sementara di blok `finally`!

```javascript
/**
 * Membaca PDF yang diunggah dari Web App menggunakan OCR Drive API v3,
 * lalu mengembalikan field terstruktur untuk auto-fill form HTML.
 */
function apiParsePdfToForm(token, payload) {
  requireSession_(token);

  if (!payload || !payload.base64Data) {
    throw new Error("File PDF tidak ditemukan");
  }
  if (payload.mimeType !== "application/pdf") {
    throw new Error("Hanya mendukung file PDF (application/pdf)");
  }

  const bytes = Utilities.base64Decode(payload.base64Data);
  if (bytes.length > 5 * 1024 * 1024) {
    throw new Error("Ukuran PDF maksimal 5 MB");
  }

  const pdfBlob = Utilities.newBlob(bytes, "application/pdf", payload.fileName || "dokumen.pdf");

  // 1. Konversi PDF -> Google Docs memakai Drive API v3 (otomatis menjalankan OCR!)
  const tempDoc = Drive.Files.create(
    {
      name: "TEMP_OCR_" + Date.now(),
      mimeType: "application/vnd.google-apps.document"
    },
    pdfBlob,
    {
      ocrLanguage: "id",
      fields: "id,name"
    }
  );

  try {
    // 2. Ekstrak seluruh teks hasil OCR dari Google Docs sementara
    const doc = DocumentApp.openById(tempDoc.id);
    const rawText = doc.getBody().getText();

    // 3. Parsing field kunci (contoh format Invoice / Kwitansi)
    const parsed = parseInvoiceText_(rawText);
    return {
      parsed: parsed,
      rawPreview: rawText.slice(0, 600) // Opsional untuk preview/debug di UI
    };
  } finally {
    // 4. WAJIB hapus dokumen sementara agar Google Drive tetap bersih!
    DriveApp.getFileById(tempDoc.id).setTrashed(true);
  }
}

/**
 * Helper privat: mengekstrak field penting dari teks mentah PDF menggunakan Regex.
 */
function parseInvoiceText_(text) {
  const clean = String(text || "");

  const matchFirst = (regex) => {
    const m = clean.match(regex);
    return m && m[1] ? m[1].trim() : "";
  };

  // Contoh teks PDF:
  // "Nomor Invoice : INV-2026-0042"
  // "Tanggal       : 14-12-2026"
  // "Vendor        : PT Sumber Jaya"
  // "Total         : Rp 1.500.000"
  const invoiceNo = matchFirst(/(?:Nomor\s*Invoice|No\.?\s*Inv|Invoice\s*No)\s*[:#]?\s*([A-Z0-9\-\/]+)/i);
  const dateStr   = matchFirst(/(?:Tanggal|Date)\s*[:]?\s*(\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4}|\d{4}-\d{2}-\d{2})/i);
  const vendor    = matchFirst(/(?:Vendor|Supplier|Dari|Kepada)\s*[:]?\s*([^\n\r]+)/i);
  const totalRaw  = matchFirst(/(?:Total|Grand\s*Total|Jumlah)\s*[:]?\s*(?:Rp\.?\s*)?([\d.,]+)/i);

  // Bersihkan angka rupiah "1.500.000" -> 1500000
  const totalAmount = totalRaw ? Number(totalRaw.replace(/\./g, "").replace(/,/g, "")) || 0 : 0;

  return {
    invoice_no: invoiceNo,
    invoice_date: dateStr,
    vendor: vendor,
    total_amount: totalAmount
  };
}
```

## 4. Step 3: Frontend Auto-Fill Form & Simpan ke Google Sheets (`scripts.html`)

Saat user memilih file PDF di `<input type="file" id="pdfInput" accept="application/pdf">`, frontend otomatis memanggil `apiParsePdfToForm`, mengisi seluruh kotak form, lalu saat tombol **Simpan** ditekan, PDF asli disimpan ke Drive + datanya ditulis ke tab `invoices` di Google Sheets!

```html
<form id="invoiceForm">
  <label>Upload PDF untuk Baca Otomatis:</label>
  <input id="pdfInput" type="file" accept="application/pdf" />
  <p id="ocrStatus"></p>

  <input id="invNo" placeholder="Nomor Invoice" required />
  <input id="invDate" placeholder="Tanggal (YYYY-MM-DD)" required />
  <input id="invVendor" placeholder="Nama Vendor" required />
  <input id="invTotal" type="number" placeholder="Total Nominal (Rp)" required />

  <button type="submit">Simpan ke Google Sheets</button>
</form>

<script>
  let pendingPdfPayload = null;

  document.getElementById("pdfInput").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const statusEl = document.getElementById("ocrStatus");
    statusEl.textContent = "Membaca teks PDF dengan Google OCR...";

    try {
      const base64Data = await readFileAsBase64(file);
      pendingPdfPayload = { fileName: file.name, mimeType: file.type, base64Data };

      const token = sessionStorage.getItem("gas_token") || "";
      const res = await callServer("apiParsePdfToForm", token, pendingPdfPayload);

      // AUTO-FILL FORM otomatis dari hasil pembacaan PDF!
      document.getElementById("invNo").value = res.parsed.invoice_no || "";
      document.getElementById("invDate").value = res.parsed.invoice_date || "";
      document.getElementById("invVendor").value = res.parsed.vendor || "";
      document.getElementById("invTotal").value = res.parsed.total_amount || "";

      statusEl.textContent = "PDF berhasil dibaca! Silakan periksa form sebelum menyimpan.";
    } catch (err) {
      statusEl.textContent = "Gagal membaca PDF: " + err.message;
    }
  });

  document.getElementById("invoiceForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const token = sessionStorage.getItem("gas_token") || "";

    // 1. Simpan PDF asli ke Google Drive (memakai apiUploadFile dari Part 5)
    let fileUrl = "";
    if (pendingPdfPayload) {
      const uploaded = await callServer("apiUploadFile", token, pendingPdfPayload);
      fileUrl = uploaded.fileUrl;
    }

    // 2. Simpan data form terverifikasi ke Google Sheets
    await callServer("apiSaveInvoice", token, {
      invoice_no: document.getElementById("invNo").value,
      invoice_date: document.getElementById("invDate").value,
      vendor: document.getElementById("invVendor").value,
      total_amount: Number(document.getElementById("invTotal").value),
      file_url: fileUrl
    });

    alert("Invoice & PDF berhasil tersimpan ke Sheets dan Drive!");
  });
</script>
```

## 5. Bonus: Batch Import Banyak PDF Langsung dari Folder Google Drive ke Sheets

Jika admin menaruh 20 file PDF sekaligus ke folder Drive **`Inbox_PDF`**, kamu bisa memproses semuanya sekaligus lewat 1 fungsi terjadwal (*Trigger*):

```javascript
function batchImportPdfsFromFolder() {
  const props = PropertiesService.getScriptProperties();
  const inboxFolder = DriveApp.getFolderById(props.getProperty("DRIVE_INBOX_PDF_ID"));
  const doneFolder = DriveApp.getFolderById(props.getProperty("DRIVE_DONE_PDF_ID"));
  const sheet = getSheet_("invoices");

  const files = inboxFolder.getFilesByType(MimeType.PDF);
  const newRows = [];

  while (files.hasNext()) {
    const pdfFile = files.next();
    const tempDoc = Drive.Files.create(
      { name: "OCR_" + pdfFile.getName(), mimeType: "application/vnd.google-apps.document" },
      pdfFile.getBlob(),
      { ocrLanguage: "id", fields: "id" }
    );

    try {
      const rawText = DocumentApp.openById(tempDoc.id).getBody().getText();
      const p = parseInvoiceText_(rawText);
      newRows.push([p.invoice_no, p.invoice_date, p.vendor, p.total_amount, pdfFile.getUrl(), new Date().toISOString()]);
      pdfFile.moveTo(doneFolder); // Pindahkan agar tidak diproses 2x!
    } finally {
      DriveApp.getFileById(tempDoc.id).setTrashed(true);
    }
  }

  // Batch write 1 kali ke Sheets!
  if (newRows.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, newRows.length, newRows[0].length).setValues(newRows);
  }
}
```

## 6. Referensi Dokumentasi Resmi

- [Google Apps Script - Advanced Drive Service (`Drive` API v3)](https://developers.google.com/apps-script/advanced/drive)
- [Google Drive API v3 - `files.create` & `ocrLanguage`](https://developers.google.com/drive/api/reference/rest/v3/files/create)

---

## Tantangan Mini

### Tantangan 1: Bagaimana Jika Format PDF dari Berbagai Supplier Berbeda-Beda?
Regex sangat cepat dan gratis untuk format PDF yang konsisten (seperti faktur internal atau 3-5 supplier tetap). Bagaimana jika kamu menerima PDF dengan layout yang sangat bervariasi dari 50 supplier berbeda?

<details>
<summary>Lihat solusi</summary>

Tetap ekstrak teks mentah PDF menggunakan **Drive API v3 OCR** (100% gratis!), lalu simpan tabel kamus pola Regex per vendor di tab Google Sheets terpisah (`vendor_rules`: `keyword_vendor`, `regex_invoice`, `regex_total`) agar 100% gratis tanpa API eksternal! Jika butuh parsing fleksibel untuk ratusan layout acak, opsi gratis lainnya adalah mengirim `rawText` via `UrlFetchApp.fetch()` ke **Gemini API Free Tier (Google AI Studio, gratis tanpa kartu kredit)** untuk menghasilkan JSON terstruktur lalu tetap di-auto-fill ke form HTML untuk dicek user.

</details>

### Tantangan 2: Mengapa `pdfFile.moveTo(doneFolder)` Penting di `batchImportPdfsFromFolder`?
Apa yang terjadi jika fungsi `batchImportPdfsFromFolder` dipasang pada Trigger setiap 1 jam tanpa memindahkan file PDF yang sudah selesai diproses?

<details>
<summary>Lihat solusi</summary>

Setiap jam fungsi akan membaca ulang PDF yang sama di `Inbox_PDF` dan **menambahkan baris duplikat terus-menerus** ke Google Sheets serta memboroskan kuota OCR! Memindahkan file ke `doneFolder` (ditambah pengecekan `invoice_no` unik di Sheets) membuat proses batch 100% **idempoten**.

</details>

---

**Bagian sebelumnya:** [Bagian 7 - Workflow Modern: Google Stitch, Antigravity, & `clasp`](/blog/appscript-dasar-07-workflow-modern-google-stitch-antigravity-clasp) | **Bagian berikutnya:** [Bagian 9 - QR Code (Generate Tiket/PDF & Scan Kamera HP) + Integrasi Google Maps (`Maps` Geocoding, Geofencing, & Static Map)](/blog/appscript-dasar-09-qrcode-dan-google-maps-absensi-lokasi)
