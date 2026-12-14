---
title: "Google Docs (DocumentApp) to Automated PDFs: Letter/Invoice Templates, replaceText(), & Email (MailApp)"
---

# Google Docs (`DocumentApp`) to Automated PDFs: Letter/Invoice Templates, `replaceText()`, & Email (`MailApp`)

Here is the Apps Script feature teams love most because it saves hours of manual admin work every week: **turning rows in Google Sheets into polished PDF documents (Work Orders, Certificates, Receipts, or Invoices) automatically from a Google Docs Template**, archiving the PDF in Google Drive, recording the PDF link back in Sheets, and emailing it via Gmail!

## 1. Automated PDF Pipeline

```mermaid
flowchart LR
    TPL["1. Google Docs Template (Letterhead + Placeholders)"] -->|"makeCopy()"| COPY["2. Temporary Docs Copy"]
    COPY -->|"DocumentApp.openById -> replaceText -> saveAndClose"| FILLED["3. Filled Document"]
    FILLED -->|"getAs(MimeType.PDF)"| PDF["4. Save PDF to Google Drive"]
    PDF -->|"Trash temp copy + Save URL"| DONE["5. Update Sheets & Send Email (MailApp)"]
```

## 2. Step 1: Design Your Google Docs Template (2 Minutes!)

1. Create a Google Doc named **`Task_Report_Template`**.
2. Format your letterhead, logo, and layout normally, inserting unique placeholders where dynamic values belong:

```text
WORK ASSIGNMENT REPORT
Number : {{TASK_ID}}
Date   : {{TANGGAL}}

Task Title : {{JUDUL}}
Category   : {{KATEGORI}}
Status     : {{STATUS}}
Assignee   : {{PEMILIK}}
```

3. Copy the **Document ID** from the Google Docs URL:
   ```text
   https://docs.google.com/document/d/1DocTemplateIdExample123456789/edit
                                      |_____ DOC_TEMPLATE_ID _____|
   ```
4. Save in **Project Settings -> Script Properties**:
   - `DOC_TEMPLATE_ID`: *(paste template Document ID)*
   - `DRIVE_PDF_FOLDER_ID`: *(paste Drive Folder ID for generated PDFs)*

## 3. Step 2: Automated Docs -> PDF -> Sheets -> Email (`DocsPdfService.gs`)

Remember **2 critical rules**:
1. **ALWAYS call `doc.saveAndClose()`** before `copyFile.getAs(MimeType.PDF)`! Skipping `saveAndClose()` exports the unedited placeholders into your PDF!
2. **ALWAYS trash the temporary Docs copy** (`copyFile.setTrashed(true)`) inside `finally` so Drive stays clean.

Create `DocsPdfService.gs`:

```javascript
/**
 * Generates a PDF from a Google Docs template for a task row in Sheets,
 * saves the PDF to Drive, updates pdf_url in Sheets, and optionally emails it!
 */
function apiGenerateTaskPdf(token, taskId, sendEmailFlag) {
  const user = requireSession_(token);

  // 1. Fetch task from Sheets & verify ownership
  const tasks = listTasksByOwner(user.email);
  const task = tasks.find((t) => t.id === taskId);
  if (!task) {
    throw new Error("Task not found or access denied: " + taskId);
  }

  const props = PropertiesService.getScriptProperties();
  const templateId = props.getProperty("DOC_TEMPLATE_ID");
  const pdfFolderId = props.getProperty("DRIVE_PDF_FOLDER_ID");
  if (!templateId || !pdfFolderId) {
    throw new Error("DOC_TEMPLATE_ID or DRIVE_PDF_FOLDER_ID missing in Script Properties");
  }

  const pdfFolder = DriveApp.getFolderById(pdfFolderId);
  const templateFile = DriveApp.getFileById(templateId);

  // 2. Copy template (NEVER modify the original template!)
  const tempName = "TEMP_" + task.id + "_" + Date.now();
  const copyFile = templateFile.makeCopy(tempName, pdfFolder);

  try {
    // 3. Open copy via DocumentApp & replace all placeholders
    const doc = DocumentApp.openById(copyFile.getId());
    const body = doc.getBody();

    const today = Utilities.formatDate(new Date(), "Asia/Jakarta", "dd MMMM yyyy");
    body.replaceText("\\{\\{TASK_ID\\}\\}", String(task.id));
    body.replaceText("\\{\\{TANGGAL\\}\\}", today);
    body.replaceText("\\{\\{JUDUL\\}\\}", String(task.title));
    body.replaceText("\\{\\{KATEGORI\\}\\}", String(task.category));
    body.replaceText("\\{\\{STATUS\\}\\}", String(task.status));
    body.replaceText("\\{\\{PEMILIK\\}\\}", String(user.name + " (" + user.email + ")"));

    // CRITICAL: Save & close before converting to PDF!
    doc.saveAndClose();

    // 4. Convert Google Docs -> PDF Blob & save in Drive
    const pdfBlob = copyFile.getAs(MimeType.PDF).setName("Report_" + task.id + ".pdf");
    const pdfFile = pdfFolder.createFile(pdfBlob);

    // 5. Write PDF URL into column 7 (`pdf_url`) of Google Sheets
    updateTaskPdfUrl_(task.id, pdfFile.getUrl());

    // 6. Optional: attach PDF & send email via Gmail
    if (sendEmailFlag) {
      MailApp.sendEmail({
        to: user.email,
        subject: "Task PDF Report: " + task.title,
        htmlBody:
          "<p>Hello <b>" + user.name + "</b>,</p>" +
          "<p>Attached is the generated PDF report for task <b>" + task.id + "</b>.</p>",
        attachments: [pdfBlob]
      });
    }

    return {
      pdfId: pdfFile.getId(),
      pdfName: pdfFile.getName(),
      pdfUrl: pdfFile.getUrl()
    };
  } finally {
    // 7. Always trash temporary Docs copy!
    copyFile.setTrashed(true);
  }
}

/**
 * Private helper: updates pdf_url (column 7) in the `tasks` sheet.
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

## 4. Bonus: Appending Dynamic Tables & Signature Images in `DocumentApp`

- **Dynamic Invoice Line-Item Table:**
  ```javascript
  const rows = [
    ["Item", "Qty", "Price"],
    ["Cloud Setup", "1", "$250"],
    ["Monthly Support", "1", "$75"]
  ];
  body.appendTable(rows);
  ```
- **Inserting a Signature Image from Drive:**
  ```javascript
  const sigBlob = DriveApp.getFileById(signatureFileId).getBlob();
  const img = body.appendImage(sigBlob);
  img.setWidth(140).setHeight(60);
  ```

## 5. Official References

- [Google Apps Script - `DocumentApp` Reference](https://developers.google.com/apps-script/reference/document/document-app)
- [Google Apps Script - `Body.replaceText()` (RE2 Regex)](https://developers.google.com/apps-script/reference/document/body#replacetextsearchpattern,-replacement)
- [Google Apps Script - `MailApp` Reference](https://developers.google.com/apps-script/reference/mail/mail-app)

---

## Mini Challenges

### Challenge 1: Why Double Backslashes in `\\{\\{TASK_ID\\}\\}`?
Why does `body.replaceText("\\{\\{TASK_ID\\}\\}", ...)` need double backslashes instead of plain curly braces?

<details>
<summary>Show solution</summary>

`body.replaceText(searchPattern, replacement)` interprets the first argument as an **RE2 Regular Expression**, where `{` and `}` are special quantifier tokens. They must be escaped as `\{` in regex, and inside a JavaScript string literal the backslash itself must be escaped as `\\{`.

</details>

### Challenge 2: Why Placeholders Inside Document Headers/Footers Stay Unchanged
You placed a document number placeholder inside the top **Header** of your Google Doc, yet `body.replaceText()` only replaced placeholders in the main body. How do you fix it?

<details>
<summary>Show solution</summary>

`doc.getBody()` only edits the main body! Replace placeholders in the Header and Footer explicitly:

```javascript
const header = doc.getHeader();
if (header) header.replaceText("\\{\\{TASK_ID\\}\\}", String(task.id));
const footer = doc.getFooter();
if (footer) footer.replaceText("\\{\\{TASK_ID\\}\\}", String(task.id));
```

</details>

---

**Previous part:** [Part 5 - Google Drive Integration (`DriveApp`)](/en/blog/appscript-dasar-05-integrasi-google-drive-upload-folder) | **Next part:** [Part 7 - Modern Developer Workflow: Designing UI in Google Stitch, Coding in Google Antigravity + `clasp`, Triggers, & Production Deploy](/en/blog/appscript-dasar-07-workflow-modern-google-stitch-antigravity-clasp)
