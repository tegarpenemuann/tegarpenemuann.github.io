---
title: "Reading PDFs Automatically (Drive API v3 OCR + Regex): Auto-Fill Web App Forms & Save to Google Sheets"
---

# Reading PDFs Automatically (Drive API v3 OCR + Regex): Auto-Fill Web App Forms & Save to Google Sheets

One of the highest-ROI office automations is **extracting structured data from PDFs** (supplier invoices, transfer receipts, purchase orders, or scanned forms), automatically **filling your Web App HTML Form**, and letting the user verify and click **Save to Google Sheets** with zero manual retyping!

Even better: Google Apps Script includes **free built-in Google Cloud OCR** via **Drive API v3 (`Drive.Files.create`)**, working on both digital PDFs **and scanned PDFs/images**!

## 1. End-to-End Flow: PDF -> Auto-Fill Form -> Save to Sheets

```mermaid
flowchart LR
    UP["1. User picks PDF in Web App"] -->|"Base64 -> apiParsePdfToForm()"| OCR["2. Drive API v3: Convert PDF to temp Google Doc (OCR)"]
    OCR -->|"DocumentApp.getBody().getText()"| PARSE["3. Extract Fields via Regex (Invoice No, Date, Vendor, Total)"]
    PARSE -->|"Trash temp Doc + Return JSON"| FORM["4. Auto-Fill HTML Form (User reviews & edits)"]
    FORM -->|"Click Save"| SHEET[("5. Archive PDF in Drive & Save Row in Sheets")]
```

> **Why "Auto-Fill Form first, then User clicks Save" (*Human-in-the-Loop*) wins:**
> OCR on scanned documents can occasionally misread a single character (e.g., letter `O` as `0`). Auto-filling your Web App form lets the user confirm accuracy in 3 seconds before committing clean data to Google Sheets!

## 2. Step 1: Enable Drive API v3 (Advanced Service)

Standard `DriveApp` does not expose OCR conversion. Enable **Drive API v3**:

1. In the Apps Script editor, click **`+`** next to **Services** (left sidebar).
2. Select **Drive API**, confirm **Version: `v3`**, Identifier: **`Drive`**, and click **Add**.
3. If using **`clasp`** locally, add this block to `src/appsscript.json`:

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

## 3. Step 2: Backend PDF Text Extractor + Regex Parser (`PdfOcrService.gs`)

Create `PdfOcrService.gs`. It decodes the uploaded PDF Base64, runs Drive API v3 OCR, parses invoice fields with Regex, and always trashes the temporary Google Doc in `finally`:

```javascript
/**
 * Reads an uploaded PDF via Drive API v3 OCR and returns structured fields
 * to auto-fill the Web App HTML form.
 */
function apiParsePdfToForm(token, payload) {
  requireSession_(token);

  if (!payload || !payload.base64Data) {
    throw new Error("Missing PDF payload");
  }
  if (payload.mimeType !== "application/pdf") {
    throw new Error("Only PDF files (application/pdf) are supported");
  }

  const bytes = Utilities.base64Decode(payload.base64Data);
  if (bytes.length > 5 * 1024 * 1024) {
    throw new Error("Maximum PDF size is 5 MB");
  }

  const pdfBlob = Utilities.newBlob(bytes, "application/pdf", payload.fileName || "document.pdf");

  // 1. Convert PDF -> Google Doc via Drive API v3 (triggers OCR automatically!)
  const tempDoc = Drive.Files.create(
    {
      name: "TEMP_OCR_" + Date.now(),
      mimeType: "application/vnd.google-apps.document"
    },
    pdfBlob,
    {
      ocrLanguage: "en",
      fields: "id,name"
    }
  );

  try {
    // 2. Extract full OCR text from the temporary Google Doc
    const doc = DocumentApp.openById(tempDoc.id);
    const rawText = doc.getBody().getText();

    // 3. Parse key fields with Regex
    const parsed = parseInvoiceText_(rawText);
    return {
      parsed: parsed,
      rawPreview: rawText.slice(0, 600)
    };
  } finally {
    // 4. ALWAYS trash the temporary Doc so Google Drive stays clean!
    DriveApp.getFileById(tempDoc.id).setTrashed(true);
  }
}

/**
 * Private helper: parses invoice/receipt fields from raw OCR text via Regex.
 */
function parseInvoiceText_(text) {
  const clean = String(text || "");

  const matchFirst = (regex) => {
    const m = clean.match(regex);
    return m && m[1] ? m[1].trim() : "";
  };

  const invoiceNo = matchFirst(/(?:Invoice\s*No|No\.?\s*Inv|Nomor\s*Invoice)\s*[:#]?\s*([A-Z0-9\-\/]+)/i);
  const dateStr   = matchFirst(/(?:Date|Tanggal)\s*[:]?\s*(\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4}|\d{4}-\d{2}-\d{2})/i);
  const vendor    = matchFirst(/(?:Vendor|Supplier|From)\s*[:]?\s*([^\n\r]+)/i);
  const totalRaw  = matchFirst(/(?:Grand\s*Total|Total|Amount)\s*[:]?\s*(?:Rp\.?|\$)?\s*([\d.,]+)/i);

  const totalAmount = totalRaw ? Number(totalRaw.replace(/\./g, "").replace(/,/g, "")) || 0 : 0;

  return {
    invoice_no: invoiceNo,
    invoice_date: dateStr,
    vendor: vendor,
    total_amount: totalAmount
  };
}
```

## 4. Step 3: Frontend Form Auto-Fill & Save to Google Sheets (`scripts.html`)

```html
<form id="invoiceForm">
  <label>Upload PDF to Auto-Fill Form:</label>
  <input id="pdfInput" type="file" accept="application/pdf" />
  <p id="ocrStatus"></p>

  <input id="invNo" placeholder="Invoice Number" required />
  <input id="invDate" placeholder="Date (YYYY-MM-DD)" required />
  <input id="invVendor" placeholder="Vendor Name" required />
  <input id="invTotal" type="number" placeholder="Total Amount" required />

  <button type="submit">Save to Google Sheets</button>
</form>

<script>
  let pendingPdfPayload = null;

  document.getElementById("pdfInput").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const statusEl = document.getElementById("ocrStatus");
    statusEl.textContent = "Reading PDF with Google OCR...";

    try {
      const base64Data = await readFileAsBase64(file);
      pendingPdfPayload = { fileName: file.name, mimeType: file.type, base64Data };

      const token = sessionStorage.getItem("gas_token") || "";
      const res = await callServer("apiParsePdfToForm", token, pendingPdfPayload);

      // AUTO-FILL FORM inputs directly from parsed PDF data!
      document.getElementById("invNo").value = res.parsed.invoice_no || "";
      document.getElementById("invDate").value = res.parsed.invoice_date || "";
      document.getElementById("invVendor").value = res.parsed.vendor || "";
      document.getElementById("invTotal").value = res.parsed.total_amount || "";

      statusEl.textContent = "PDF parsed! Please review the fields before saving.";
    } catch (err) {
      statusEl.textContent = "PDF parse failed: " + err.message;
    }
  });

  document.getElementById("invoiceForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const token = sessionStorage.getItem("gas_token") || "";

    // 1. Archive original PDF in Google Drive (using apiUploadFile from Part 5)
    let fileUrl = "";
    if (pendingPdfPayload) {
      const uploaded = await callServer("apiUploadFile", token, pendingPdfPayload);
      fileUrl = uploaded.fileUrl;
    }

    // 2. Persist verified form values to Google Sheets
    await callServer("apiSaveInvoice", token, {
      invoice_no: document.getElementById("invNo").value,
      invoice_date: document.getElementById("invDate").value,
      vendor: document.getElementById("invVendor").value,
      total_amount: Number(document.getElementById("invTotal").value),
      file_url: fileUrl
    });

    alert("Invoice & PDF saved cleanly to Sheets and Drive!");
  });
</script>
```

## 5. Bonus: Batch-Import PDFs from a Google Drive Folder into Sheets

Drop 20 PDFs into a Drive folder named **`Inbox_PDF`** and let a scheduled Trigger import all of them in one batch:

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
      { ocrLanguage: "en", fields: "id" }
    );

    try {
      const rawText = DocumentApp.openById(tempDoc.id).getBody().getText();
      const p = parseInvoiceText_(rawText);
      newRows.push([p.invoice_no, p.invoice_date, p.vendor, p.total_amount, pdfFile.getUrl(), new Date().toISOString()]);
      pdfFile.moveTo(doneFolder); // Prevent reprocessing!
    } finally {
      DriveApp.getFileById(tempDoc.id).setTrashed(true);
    }
  }

  // Single batch write to Sheets!
  if (newRows.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, newRows.length, newRows[0].length).setValues(newRows);
  }
}
```

## 6. Official References

- [Google Apps Script - Advanced Drive Service (`Drive` API v3)](https://developers.google.com/apps-script/advanced/drive)
- [Google Drive API v3 - `files.create` & `ocrLanguage`](https://developers.google.com/drive/api/reference/rest/v3/files/create)

---

## Mini Challenges

### Challenge 1: Handling 50 Different Supplier PDF Layouts
Regex works great for predictable formats. What if you receive PDFs with completely different layouts from 50 external suppliers?

<details>
<summary>Show solution</summary>

Keep extracting the raw text for free via **Drive API v3 OCR**, then store a lookup table of per-vendor Regex patterns inside a dedicated Google Sheets tab (`vendor_rules`: `vendor_keyword`, `invoice_regex`, `total_regex`) so it stays 100% free with zero external APIs! If you need flexible parsing across hundreds of unpredictable layouts, another free option is sending `rawText` via `UrlFetchApp.fetch()` to the **Gemini API Free Tier (Google AI Studio, free without a credit card)** for structured JSON output that still auto-fills your HTML form for human review.

</details>

### Challenge 2: Why Move Processed PDFs to `doneFolder`?
What happens if `batchImportPdfsFromFolder` runs on an hourly Trigger without `pdfFile.moveTo(doneFolder)`?

<details>
<summary>Show solution</summary>

Every hour it would re-OCR the same PDFs in `Inbox_PDF`, inserting **duplicate rows** into Google Sheets and burning OCR quotas! Moving processed files to `doneFolder` (paired with checking duplicate `invoice_no` values) makes the batch job **idempotent**.

</details>

---

**Previous part:** [Part 7 - Modern Workflow: Google Stitch, Antigravity, & `clasp`](/en/blog/appscript-dasar-07-workflow-modern-google-stitch-antigravity-clasp) | **Next part:** [Part 9 - QR Codes (PDF/Ticket Generation & Mobile Camera Scanning) + Google Maps (`Maps` Geocoding, Geofencing, & Static Maps)](/en/blog/appscript-dasar-09-qrcode-dan-google-maps-absensi-lokasi)
