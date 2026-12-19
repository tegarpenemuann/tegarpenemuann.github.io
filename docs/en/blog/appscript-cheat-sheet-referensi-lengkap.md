---
title: "Complete Google Apps Script Cheat Sheet: 10 Core Services, Official Docs, Code Examples, & Interactive UI Simulations"
description: "Dedicated Google Apps Script beginner-to-production cheat sheet covering SpreadsheetApp, DriveApp, DocumentApp, HtmlService, PropertiesService, CacheService, LockService, Utilities, Session, MailApp, & UrlFetchApp with official docs and interactive UI previews."
---

# Complete Google Apps Script Cheat Sheet (Beginner Reference + Visual UI)

This page is the **dedicated quick-reference companion** to [Part 1 - Introduction to Google Apps Script](/en/blog/appscript-dasar-01-pengenalan-arsitektur-fungsi-dasar). Every built-in service includes **official Google Developers documentation links**, an **interactive visual UI simulation** (Google Sheets table, Drive explorer, Docs template, Web App form, etc.), **key methods**, and **copy-paste-ready V8 code examples**.

> **Quick Jump:** [1. SpreadsheetApp](#_1-spreadsheetapp-google-sheets) · [2. DriveApp](#_2-driveapp-google-drive) · [3. DocumentApp](#_3-documentapp-google-docs) · [4. HtmlService](#_4-htmlservice-web-app-ui) · [5. PropertiesService](#_5-propertiesservice-env-secrets) · [6. CacheService](#_6-cacheservice-cache-sessions) · [7. LockService](#_7-lockservice-concurrency-safety) · [8. Utilities](#_8-utilities-helpers-hashing) · [9. Session & MailApp](#_9-session-mailapp-identity-email) · [10. UrlFetchApp](#_10-urlfetchapp-external-rest-apis)

---

## 1. `SpreadsheetApp` (Google Sheets)

Read, insert, update, and delete Google Sheets rows like a lightweight cloud database.

- **Official Reference:** [SpreadsheetApp Reference (Google Developers)](https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app)

<GasPreview demo="sheets" lang="en" caption="Google Sheets Simulation: click buttons to test getValues(), appendRow(), & setValues()" />

### Key `SpreadsheetApp` Methods

| Method | Purpose |
|---|---|
| `SpreadsheetApp.openById(id)` | Open a Spreadsheet by its URL ID (required for Standalone Scripts) |
| `SpreadsheetApp.getActiveSpreadsheet()` | Get the bound Spreadsheet (Container-Bound Scripts only) |
| `ss.getSheetByName("Produk")` | Select a specific tab/worksheet |
| `sheet.getDataRange().getValues()` | Read all populated cells at once as a 2D array `[[...], [...]]` |
| `sheet.getRange(row, col, numRows, numCols).setValues(data)` | Write multiple rows/columns in one batch call (far faster than looping `setValue`) |
| `sheet.appendRow([a, b, c])` | Append a single new row at the bottom |
| `sheet.getLastRow()` | Return the index of the last non-empty row |
| `SpreadsheetApp.flush()` | Apply all pending sheet writes immediately before subsequent operations (e.g., PDF export) |

### Code Example

```javascript
function demoSpreadsheet() {
  const ss = SpreadsheetApp.openById("YOUR_SPREADSHEET_ID");
  const sheet = ss.getSheetByName("Produk");

  // 1. Batch-read all rows (2D array)
  const rows = sheet.getDataRange().getValues();
  const [header, ...data] = rows;
  Logger.log("Header: " + header.join(", "));
  Logger.log("Data rows: " + data.length);

  // 2. Append one new row
  sheet.appendRow(["PRD-04", "Mouse Wireless", 15, "Available"]);

  // 3. Batch-update C3:D3 (row 3, col 3, 1 row x 2 cols)
  sheet.getRange(3, 3, 1, 2).setValues([[0, "Out of Stock"]]);
}
```

---

## 2. `DriveApp` (Google Drive)

Create folders automatically, store uploaded files or exported PDFs (`Blob`), copy templates, and manage sharing permissions.

- **Official Reference:** [DriveApp Reference (Google Developers)](https://developers.google.com/apps-script/reference/drive/drive-app)

<GasPreview demo="drive" lang="en" caption="Google Drive Simulation: create folders, save PDF files, & toggle link sharing" />

### Key `DriveApp` Methods

| Method | Purpose |
|---|---|
| `DriveApp.getFolderById(folderId)` | Retrieve a target Google Drive folder |
| `folder.createFolder("2026-12")` | Create a new subfolder |
| `folder.createFile(blob)` | Save a `Blob` (image, PDF, CSV, etc.) into the folder |
| `DriveApp.getFileById(fileId)` | Retrieve an existing file reference |
| `file.makeCopy("New Name", targetFolder)` | Clone a template file into a destination folder |
| `file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW)` | Enable read-only link sharing |
| `file.getUrl()` / `file.getId()` | Retrieve the shareable URL or unique file ID |
| `file.setTrashed(true)` | Move temporary files to Trash |

### Code Example

```javascript
function demoDrive() {
  const root = DriveApp.getFolderById("ARCHIVE_FOLDER_ID");
  const subFolder = root.createFolder("2026-12");

  const blob = Utilities.newBlob("Hello Drive archive!", "text/plain", "notes.txt");
  const file = subFolder.createFile(blob);

  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  Logger.log("File URL: " + file.getUrl());
}
```

---

## 3. `DocumentApp` (Google Docs)

Open Google Docs templates, swap placeholders with dynamic values, and convert the result into a clean PDF via `DriveApp`.

- **Official Reference:** [DocumentApp Reference (Google Developers)](https://developers.google.com/apps-script/reference/document/document-app)

<GasPreview demo="docs" lang="en" caption="Google Docs Simulation: switch between Template -> replaceText() -> PDF Export" />

### Key `DocumentApp` Methods

| Method | Purpose |
|---|---|
| `DocumentApp.openById(docId)` | Open a Google Doc by ID |
| `doc.getBody()` | Access the main document body |
| `body.replaceText(pattern, value)` | Replace regex placeholders across the document |
| `body.appendParagraph(text)` | Append a new paragraph |
| `body.appendTable(matrix2D)` | Insert an itemized table from a 2D array |
| `doc.saveAndClose()` | **Must be called** before PDF conversion so edits are persisted |

### Code Example

```javascript
function generateInvoicePdf(name, number, total) {
  const templateFile = DriveApp.getFileById("TEMPLATE_DOC_ID");
  const outputFolder = DriveApp.getFolderById("PDF_FOLDER_ID");

  const copy = templateFile.makeCopy("Invoice_" + number, outputFolder);
  const doc = DocumentApp.openById(copy.getId());
  const body = doc.getBody();

  body.replaceText("\\{\\{NOMOR\\}\\}", number);
  body.replaceText("\\{\\{NAMA\\}\\}", name);
  body.replaceText("\\{\\{TOTAL\\}\\}", total);
  body.replaceText("\\{\\{TANGGAL\\}\\}", Utilities.formatDate(new Date(), "Asia/Jakarta", "dd MMM yyyy"));

  doc.saveAndClose();
  const pdfBlob = copy.getAs("application/pdf").setName("Invoice_" + number + ".pdf");
  const pdfFile = outputFolder.createFile(pdfBlob);

  copy.setTrashed(true);
  return pdfFile.getUrl();
}
```

---

## 4. `HtmlService` (Web App UI)

Serve HTML/CSS/JS interfaces via `doGet(e)` and call server-side Apps Script functions from the browser with `google.script.run`.

- **Official Reference:** [HtmlService Reference (Google Developers)](https://developers.google.com/apps-script/reference/html/html-service)

<GasPreview demo="html" lang="en" caption="HtmlService Web App Simulation: test submitting a form via google.script.run" />

### Key `HtmlService` Methods

| Method | Purpose |
|---|---|
| `HtmlService.createTemplateFromFile("index")` | Load an HTML file with scriptlet support for variables and partials |
| `template.evaluate()` | Render the template into a browser-ready `HtmlOutput` |
| `HtmlService.createHtmlOutputFromFile("partials")` | Load raw HTML fragments (useful for `include()` helpers) |
| `output.setTitle("App Title")` | Set the browser tab title |
| `output.addMetaTag("viewport", "width=device-width, initial-scale=1")` | Make the Web App mobile responsive |
| `output.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)` | Allow embedding in Google Sites or iframes |

### Code Example

```javascript
// Code.gs
function doGet() {
  return HtmlService.createTemplateFromFile("index")
    .evaluate()
    .setTitle("Internal Portal")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

function saveRecord(name, dept) {
  return { ok: true, message: "Saved: " + name + " (" + dept + ")" };
}
```

```html
<!-- index.html -->
<button onclick="submitData()">Save</button>
<script>
  function submitData() {
    google.script.run
      .withSuccessHandler((res) => alert(res.message))
      .withFailureHandler((err) => alert("Error: " + err.message))
      .saveRecord("Rina Kusuma", "Finance");
  }
</script>
```

---

## 5. `PropertiesService` (`.env` Secrets)

Store persistent configuration such as Spreadsheet IDs, Drive Folder IDs, and hashing secrets outside your source code.

- **Official Reference:** [PropertiesService Reference (Google Developers)](https://developers.google.com/apps-script/reference/properties/properties-service)

<GasPreview demo="properties" lang="en" caption="Script Properties Simulation: persistent key-value store like an .env file" />

### Key `PropertiesService` Methods

| Method | Purpose |
|---|---|
| `PropertiesService.getScriptProperties()` | Shared project-wide config accessible across all executions |
| `PropertiesService.getUserProperties()` | Per-user settings tied to the signed-in Google account |
| `props.setProperty(key, value)` | Save one key-value string pair |
| `props.setProperties({ K1: "V1", K2: "V2" })` | Save multiple properties in a single call |
| `props.getProperty(key)` | Retrieve a stored string (`null` if missing) |
| `props.deleteProperty(key)` | Remove a stored key |

### Code Example

```javascript
function setupConfig() {
  PropertiesService.getScriptProperties().setProperties({
    SHEET_ID: "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs",
    DRIVE_FOLDER_ID: "19kLmNoPqRsTuVwXyZ0123456",
    APP_SECRET: "replace_with_a_long_random_secret"
  });
}

function getSheetId() {
  return PropertiesService.getScriptProperties().getProperty("SHEET_ID");
}
```

---

## 6. `CacheService` (Cache & Sessions)

Fast in-memory key-value cache with automatic expiration (**TTL** up to **6 hours / `21600` seconds**) and `100 KB` max per key. Ideal for **login session tokens** and short-lived master data caches.

- **Official Reference:** [CacheService Reference (Google Developers)](https://developers.google.com/apps-script/reference/cache/cache-service)

<GasPreview demo="cache" lang="en" caption="CacheService Simulation: test put() with TTL, get() HIT/MISS, & remove()" />

### Key `CacheService` Methods

| Method | Purpose |
|---|---|
| `CacheService.getScriptCache()` | Shared in-memory cache for the entire script |
| `cache.put(key, value, expirationInSeconds)` | Store a string with TTL (default 600s, max 21600s) |
| `cache.get(key)` | Read cached value (`null` on miss or expiry) |
| `cache.remove(key)` | Evict a key immediately (e.g., on user Logout) |

### Code Example

```javascript
function createSession(email, role) {
  const token = Utilities.getUuid();
  CacheService.getScriptCache().put("sess_" + token, JSON.stringify({ email, role }), 1800);
  return token;
}

function readSession(token) {
  const raw = CacheService.getScriptCache().get("sess_" + token);
  return raw ? JSON.parse(raw) : null;
}
```

---

## 7. `LockService` (Concurrency Safety)

Prevents simultaneous users from overwriting the same Google Sheets row when submitting forms at the exact same second.

- **Official Reference:** [LockService Reference (Google Developers)](https://developers.google.com/apps-script/reference/lock/lock-service)

<GasPreview demo="lock" lang="en" caption="LockService Simulation: compare safe queued writes vs concurrent race condition" />

### Key `LockService` Methods

| Method | Purpose |
|---|---|
| `LockService.getScriptLock()` | Acquire a global mutex so writes execute sequentially |
| `lock.waitLock(10000)` | Wait up to 10 seconds to obtain the lock (throws on timeout) |
| `lock.tryLock(10000)` | Same as `waitLock`, returning `true`/`false` without throwing |
| `lock.releaseLock()` | **Always call inside `finally`** so locks never stay stuck on error |

### Code Example

```javascript
function createOrderSafe(item, qty) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.openById(getSheetId()).getSheetByName("Order");
    const seq = sheet.getLastRow();
    sheet.appendRow(["ORD-" + seq, item, qty, new Date()]);
    SpreadsheetApp.flush();
    return { ok: true, id: "ORD-" + seq };
  } finally {
    lock.releaseLock();
  }
}
```

---

## 8. `Utilities` (Helpers & Hashing)

Everyday helpers: timezone-aware date formatting, UUID v4 generation, `SHA-256` password hashing, and Base64-to-`Blob` conversion.

- **Official Reference:** [Utilities Reference (Google Developers)](https://developers.google.com/apps-script/reference/utilities/utilities)

<GasPreview demo="utilities" lang="en" caption="Utilities Simulation: switch tabs to inspect each helper's call and output" />

### Key `Utilities` Methods

| Method | Purpose |
|---|---|
| `Utilities.formatDate(date, "Asia/Jakarta", "dd/MM/yyyy HH:mm")` | Format dates in any timezone |
| `Utilities.getUuid()` | Generate a random UUID v4 for IDs or tokens |
| `Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text)` | Compute SHA-256 digest bytes |
| `Utilities.base64Decode(str)` / `Utilities.base64Encode(bytes)` | Convert frontend Base64 uploads to raw bytes and vice versa |
| `Utilities.newBlob(bytes, mimeType, fileName)` | Wrap bytes into a `Blob` ready for Drive or email attachments |
| `Utilities.sleep(1000)` | Pause execution for N milliseconds (useful for API retries) |

### Code Example

```javascript
function hashSha256(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text);
  return bytes.map((b) => ((b < 0 ? b + 256 : b).toString(16).padStart(2, "0"))).join("");
}
```

---

## 9. `Session` & `MailApp` (Identity & Email)

`Session` inspects active Google user identity and script timezone, while `MailApp` sends plain-text or rich HTML emails with PDF/image attachments (free up to **100 emails/day** on `@gmail.com`).

- **Official `Session` Reference:** [Session Reference (Google Developers)](https://developers.google.com/apps-script/reference/base/session)
- **Official `MailApp` Reference:** [MailApp Reference (Google Developers)](https://developers.google.com/apps-script/reference/mail/mail-app)

<GasPreview demo="mail" lang="en" caption="Gmail & MailApp Simulation: send an email with a PDF attachment & watch daily quota" />

### Key `Session` & `MailApp` Methods

| Method | Purpose |
|---|---|
| `Session.getActiveUser().getEmail()` | Read the active Google account email (full support in Google Workspace) |
| `Session.getScriptTimeZone()` | Read the project's configured timezone |
| `MailApp.sendEmail({ to, subject, htmlBody, attachments })` | Send rich HTML emails with `Blob` attachments |
| `MailApp.getRemainingDailyQuota()` | Check remaining daily email quota before sending |

### Code Example

```javascript
function sendInvoiceEmail(recipient, number, pdfFile) {
  if (MailApp.getRemainingDailyQuota() <= 0) {
    throw new Error("Daily email quota exhausted.");
  }

  MailApp.sendEmail({
    to: recipient,
    subject: "Invoice #" + number,
    htmlBody: "<p>Hello,</p><p>Your PDF invoice is attached.</p>",
    attachments: [pdfFile.getAs(MimeType.PDF)]
  });
}
```

---

## 10. `UrlFetchApp` (External REST APIs)

Connect Google Apps Script to external services: send Telegram/WhatsApp webhooks, consume public APIs, or call your own Golang/Node.js backend.

- **Official Reference:** [UrlFetchApp Reference (Google Developers)](https://developers.google.com/apps-script/reference/url-fetch/url-fetch-app)

<GasPreview demo="urlfetch" lang="en" caption="UrlFetchApp Simulation: compare GET JSON & POST Webhook calls" />

### Key `UrlFetchApp` Methods

| Method | Purpose |
|---|---|
| `UrlFetchApp.fetch(url, options)` | Send HTTP requests (`get`, `post`, `put`, `delete`) |
| `res.getResponseCode()` | Read HTTP status code (`200`, `201`, `400`, `500`) |
| `res.getContentText()` | Read response body as text (parse with `JSON.parse`) |
| `muteHttpExceptions: true` | Prevent automatic crashes on 4xx/5xx responses so you can handle errors cleanly |

### Code Example

```javascript
function postWebhook(message) {
  const res = UrlFetchApp.fetch("https://api.example.com/v1/notify", {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: "Bearer " + PropertiesService.getScriptProperties().getProperty("API_TOKEN") },
    payload: JSON.stringify({ text: message }),
    muteHttpExceptions: true
  });

  if (res.getResponseCode() >= 400) {
    throw new Error("Webhook failed: " + res.getContentText());
  }
  return JSON.parse(res.getContentText());
}
```

---

## More Official References

- [Google Apps Script - All Reference APIs](https://developers.google.com/apps-script/reference)
- [Quotas for Google Services](https://developers.google.com/apps-script/guides/services/quotas)
- [Back to Part 1 - Introduction to Google Apps Script](/en/blog/appscript-dasar-01-pengenalan-arsitektur-fungsi-dasar)
- [Continue to Part 2 - Mastering Google Sheets CRUD Step-by-Step](/en/blog/appscript-dasar-02-google-sheets-crud-batch-lockservice)
