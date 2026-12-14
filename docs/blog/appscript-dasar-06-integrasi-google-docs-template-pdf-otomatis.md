---
title: "Integrasi Google Docs (DocumentApp) ke PDF Otomatis: Template Surat/Invoice, replaceText(), & Kirim Email (MailApp)"
---

# Integrasi Google Docs (`DocumentApp`) ke PDF Otomatis: Template Surat/Invoice, `replaceText()`, & Kirim Email (`MailApp`)

Inilah fitur Google Apps Script yang paling disukai perusahaan karena langsung menghemat berjam-jam kerja admin setiap minggu: **mengubah baris data di Google Sheets menjadi dokumen PDF resmi (Surat Tugas, Sertifikat, Kwitansi, atau Invoice) secara otomatis menggunakan Template Google Docs**, menyimpannya ke Google Drive, menulis link PDF ke Sheets, dan mengirimkannya lewat Gmail!

## 1. Alur Kerja Generator PDF Otomatis

```mermaid
flowchart LR
    TPL["1. Template Google Docs (Kop Surat + Placeholder)"] -->|"makeCopy()"| COPY["2. Salinan Google Docs Sementara"]
    COPY -->|"DocumentApp.openById -> replaceText -> saveAndClose"| FILLED["3. Dokumen Terisi Data Sheets"]
    FILLED -->|"getAs(MimeType.PDF)"| PDF["4. Simpan PDF ke Google Drive"]
    PDF -->|"Hapus salinan sementara + Catat URL"| DONE["5. Update Sheets & Kirim Email (MailApp)"]
```

## 2. Step 1: Buat Template Google Docs yang Rapi (2 Menit!)

1. Buka Google Docs dan buat dokumen baru bernama **`Template_Surat_Tugas`**.
2. Desain layout persis seperti dokumen resmi kantormu (logo, kop surat, tabel, tanda tangan), lalu letakkan **placeholder** unik di bagian yang ingin diisi otomatis, misalnya:

```text
SURAT PENUGASAN KERJA
Nomor   : {{TASK_ID}}
Tanggal : {{TANGGAL}}

Judul Tugas : {{JUDUL}}
Kategori    : {{KATEGORI}}
Status      : {{STATUS}}
Penanggung Jawab : {{PEMILIK}}
```

3. Salin **Document ID** dari URL Google Docs:
   ```text
   https://docs.google.com/document/d/1DocTemplateIdContoh123456789/edit
                                      |_____ DOC_TEMPLATE_ID _____|
   ```
4. Simpan di **Project Settings -> Script Properties**:
   - `DOC_TEMPLATE_ID`: *(paste Document ID template)*
   - `DRIVE_PDF_FOLDER_ID`: *(paste Folder ID di Drive khusus menyimpan hasil PDF)*

## 3. Step 2: Kode Generator Google Docs -> PDF -> Sheets -> Email (`DocsPdfService.gs`)

Perhatikan **2 hal krusial** di kode produksi ini:
1. **WAJIB panggil `doc.saveAndClose()`** sebelum memanggil `copyFile.getAs(MimeType.PDF)`! Jika kamu lupa `saveAndClose()`, isi PDF yang ter-export masih berisi placeholder mentah sebelum di-replace!
2. **WAJIB bersihkan salinan Docs sementara** (`copyFile.setTrashed(true)`) di blok `finally` agar Google Drive tidak dipenuhi file duplikat.

Buat file `DocsPdfService.gs`:

```javascript
/**
 * Generate PDF dari Template Google Docs berdasarkan taskId di Sheets,
 * simpan PDF ke Drive, perbarui kolom pdf_url di Sheets, dan opsional kirim email!
 */
function apiGenerateTaskPdf(token, taskId, sendEmailFlag) {
  const user = requireSession_(token);

  // 1. Ambil data tugas dari Google Sheets + cek kepemilikan
  const tasks = listTasksByOwner(user.email);
  const task = tasks.find((t) => t.id === taskId);
  if (!task) {
    throw new Error("Tugas tidak ditemukan atau bukan milikmu: " + taskId);
  }

  const props = PropertiesService.getScriptProperties();
  const templateId = props.getProperty("DOC_TEMPLATE_ID");
  const pdfFolderId = props.getProperty("DRIVE_PDF_FOLDER_ID");
  if (!templateId || !pdfFolderId) {
    throw new Error("DOC_TEMPLATE_ID atau DRIVE_PDF_FOLDER_ID belum diatur di Script Properties");
  }

  const pdfFolder = DriveApp.getFolderById(pdfFolderId);
  const templateFile = DriveApp.getFileById(templateId);

  // 2. Salin template ke dokumen sementara (JANGAN pernah edit file template aslinya!)
  const tempName = "TEMP_" + task.id + "_" + Date.now();
  const copyFile = templateFile.makeCopy(tempName, pdfFolder);

  try {
    // 3. Buka salinan dengan DocumentApp & ganti seluruh placeholder
    const doc = DocumentApp.openById(copyFile.getId());
    const body = doc.getBody();

    const tanggal = Utilities.formatDate(new Date(), "Asia/Jakarta", "dd MMMM yyyy");
    body.replaceText("\\{\\{TASK_ID\\}\\}", String(task.id));
    body.replaceText("\\{\\{TANGGAL\\}\\}", tanggal);
    body.replaceText("\\{\\{JUDUL\\}\\}", String(task.title));
    body.replaceText("\\{\\{KATEGORI\\}\\}", String(task.category));
    body.replaceText("\\{\\{STATUS\\}\\}", String(task.status));
    body.replaceText("\\{\\{PEMILIK\\}\\}", String(user.name + " (" + user.email + ")"));

    // KRUSIAL: Simpan & tutup dokumen dulu sebelum diekspor ke PDF!
    doc.saveAndClose();

    // 4. Konversi Google Docs -> PDF Blob & simpan ke folder Drive
    const pdfBlob = copyFile.getAs(MimeType.PDF).setName("Laporan_" + task.id + ".pdf");
    const pdfFile = pdfFolder.createFile(pdfBlob);

    // 5. Catat link PDF ke kolom `pdf_url` (kolom ke-7) di Google Sheets
    updateTaskPdfUrl_(task.id, pdfFile.getUrl());

    // 6. Opsional: kirim PDF langsung sebagai lampiran Gmail
    if (sendEmailFlag) {
      MailApp.sendEmail({
        to: user.email,
        subject: "Dokumen PDF Tugas: " + task.title,
        htmlBody:
          "<p>Halo <b>" + user.name + "</b>,</p>" +
          "<p>Terlampir dokumen PDF otomatis untuk tugas <b>" + task.id + "</b>.</p>",
        attachments: [pdfBlob]
      });
    }

    return {
      pdfId: pdfFile.getId(),
      pdfName: pdfFile.getName(),
      pdfUrl: pdfFile.getUrl()
    };
  } finally {
    // 7. Selalu hapus salinan Docs sementara agar Drive tetap bersih!
    copyFile.setTrashed(true);
  }
}

/**
 * Helper privat: update kolom pdf_url (kolom ke-7) di tab `tasks`.
 */
function updateTaskPdfUrl_(taskId, pdfUrl) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSheet_("tasks");
    const rows = sheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (rows[i][0] === taskId) {
        sheet.getRange(i + 1, 7).setValue(pdfUrl);
        SpreadsheetApp.flush();
        return;
      }
    }
  } finally {
    lock.releaseLock();
  }
}
```

## 4. Bonus: Menyisipkan Tabel Dinamis atau Gambar ke Google Docs

Selain `body.replaceText(...)`, `DocumentApp` juga mendukung manipulasi elemen lanjutan:
- **Menambah tabel daftar item (untuk Invoice multi-baris):**
  ```javascript
  const rows = [
    ["Item", "Qty", "Harga"],
    ["Jasa Setup Cloud", "1", "Rp 2.500.000"],
    ["Maintenance Bulanan", "1", "Rp 750.000"]
  ];
  body.appendTable(rows);
  ```
- **Menyisipkan gambar tanda tangan / foto dari Drive:**
  ```javascript
  const sigBlob = DriveApp.getFileById(signatureFileId).getBlob();
  const img = body.appendImage(sigBlob);
  img.setWidth(140).setHeight(60);
  ```

## 5. Referensi Dokumentasi Resmi

- [Google Apps Script - `DocumentApp` Reference](https://developers.google.com/apps-script/reference/document/document-app)
- [Google Apps Script - `Body.replaceText()` (RE2 Regex)](https://developers.google.com/apps-script/reference/document/body#replacetextsearchpattern,-replacement)
- [Google Apps Script - `MailApp` Reference](https://developers.google.com/apps-script/reference/mail/mail-app)

---

## Tantangan Mini

### Tantangan 1: Kenapa Harus Menulis `\\{\\{TASK_ID\\}\\}` (Ada Backslash Ganda)?
Di `DocsPdfService.gs`, kenapa kita menulis `body.replaceText("\\{\\{TASK_ID\\}\\}", ...)` padahal di template tertulis tanda kurung kurawal biasa?

<details>
<summary>Lihat solusi</summary>

Parameter pertama `body.replaceText(searchPattern, replacement)` adalah **Regular Expression (RE2)**, bukan string biasa! Dalam Regex, karakter `{` dan `}` adalah quantifier khusus, sehingga harus di-escape dengan backslash (`\{`), dan karena ditulis di dalam string JavaScript, backslash itu sendiri harus di-escape menjadi `\\{`.

</details>

### Tantangan 2: Mengapa Placeholder di Header / Footer Google Docs Tidak Ikut Terganti oleh `body.replaceText()`?
Kamu menaruh nomor surat di bagian **Header** paling atas dokumen Google Docs, tetapi setelah export PDF nomor surat di Header belum terganti walau isi utama sudah terganti. Bagaimana memperbaikinya?

<details>
<summary>Lihat solusi</summary>

`doc.getBody()` hanya mengakses badan utama dokumen! Untuk mengganti teks di Header atau Footer, panggil secara terpisah:

```javascript
const header = doc.getHeader();
if (header) header.replaceText("\\{\\{TASK_ID\\}\\}", String(task.id));
const footer = doc.getFooter();
if (footer) footer.replaceText("\\{\\{TASK_ID\\}\\}", String(task.id));
```

</details>

---

**Bagian sebelumnya:** [Bagian 5 - Integrasi Google Drive (`DriveApp`)](/blog/appscript-dasar-05-integrasi-google-drive-upload-folder) | **Bagian berikutnya:** [Bagian 7 - Workflow Developer Modern: Desain UI dengan Google Stitch, Coding di Google Antigravity + `clasp`, Triggers, & Deploy Produksi](/blog/appscript-dasar-07-workflow-modern-google-stitch-antigravity-clasp)
