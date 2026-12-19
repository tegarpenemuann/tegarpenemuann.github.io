---
title: "Introduction to Google Apps Script from Scratch: V8 Runtime, Quotas, & Complete Map of Core Built-In Services"
---

# Introduction to Google Apps Script from Scratch: V8 Runtime, Quotas, & Complete Map of Core Built-In Services

Imagine building a complete **internal web application backed by a spreadsheet database (Google Sheets), file storage (Google Drive), automated PDF document generator (Google Docs), and email alerts (Gmail)** with zero servers to rent, zero database setup, and **100% free** inside Google's cloud! That is the superpower of **Google Apps Script (GAS)**.

Every tool, service, and API used across this **9-part step-by-step beginner series** is **100% free with a regular `@gmail.com` account** (no credit card and no paid billing required): covering Apps Script's core service cheat sheet, fast Google Sheets CRUD, Web Apps with **Secure Login**, **Google Drive & Google Docs -> PDF**, modern `clasp` & Triggers workflows, plus **PDF OCR -> Auto-Fill Form & Sheets, QR Codes, & Google Maps**!

## 1. What Is Google Apps Script & How Does It Work?

**Google Apps Script** is a serverless platform powered by modern **JavaScript (V8 Runtime)** running directly on Google's cloud servers.

```mermaid
flowchart LR
    USER["User Browser (Web App UI)"] -->|"google.script.run / HTTPS"| GAS["Google Apps Script (V8 Cloud Runtime)"]
    GAS -->|"SpreadsheetApp"| SHEET[("Google Sheets (Database)")]
    GAS -->|"DriveApp"| DRIVE[("Google Drive (Files & Folders)")]
    GAS -->|"DocumentApp"| DOCS["Google Docs (Template -> PDF)"]
    GAS -->|"MailApp / CacheService"| EXTRA["Gmail, Cache, Properties"]
```

There are **2 project types**:
1. **Container-Bound Script:** Created inside a Google Sheet (`Extensions -> Apps Script`). Directly bound to that spreadsheet.
2. **Standalone Script:** Created at [script.google.com](https://script.google.com/). Much cleaner when one web app coordinates multiple Spreadsheets, Drive folders, and Docs templates via `openById("FILE_ID")`.

## 2. Complete Map of Built-In Google Apps Script Services (Beginner Cheat Sheet!)

> **Want the full interactive reference with official Google docs links, code snippets, & visual UI simulations?** Open the dedicated page: **[Complete Google Apps Script Cheat Sheet (10 Services + Visual UI)](/en/blog/appscript-cheat-sheet-referensi-lengkap)**.

Here are the **9 core services** professional Apps Script developers rely on daily:

| Global Service | Main Responsibility | Key Functions to Master |
|---|---|---|
| **`SpreadsheetApp`** | Read/write Google Sheets data | `openById(id)`, `getSheetByName(name)`, `getDataRange().getValues()`, `getRange(r,c,rows,cols).setValues(data)`, `appendRow(arr)` |
| **`DriveApp`** | Manage folders, uploads, & sharing | `getFolderById(id)`, `createFolder(name)`, `createFile(blob)`, `getFileById(id)`, `makeCopy(name, folder)`, `setSharing(...)` |
| **`DocumentApp`** | Edit Google Docs & replace placeholders | `openById(id)`, `getBody()`, `replaceText(pattern, text)`, `saveAndClose()` |
| **`HtmlService`** | Serve Web App UI (HTML/CSS/JS) | `createTemplateFromFile(name)`, `evaluate()`, `setTitle(...)`, `setXFrameOptionsMode(...)` |
| **`PropertiesService`** | Store secrets, folder IDs, & config safely | `getScriptProperties().getProperty(key)`, `.setProperty(key, val)` (your `.env` equivalent!) |
| **`CacheService`** | Fast in-memory cache (max TTL 6h) | `getScriptCache().put(key, val, seconds)`, `.get(key)`, `.remove(key)` (ideal for **Session Tokens**!) |
| **`LockService`** | Prevent concurrent write collisions | `getScriptLock().waitLock(10000)`, `.releaseLock()` (mandatory for multi-user writes!) |
| **`Utilities`** | Hashing, Base64, UUIDs, & date formatting | `computeDigest(SHA_256, ...)`, `base64Decode(str)`, `newBlob(bytes, mime, name)`, `getUuid()`, `formatDate(...)` |
| **`Session` & `MailApp`** | Google account identity & automated email | `Session.getActiveUser().getEmail()`, `MailApp.sendEmail({ to, subject, htmlBody, attachments })` |

*(Plus **`UrlFetchApp.fetch(url, options)`** whenever you need to call external REST APIs such as WhatsApp gateways, Telegram bots, or a Golang backend!)*

## 3. Know Your Quotas Early

| Quota | Free Gmail (`@gmail.com`) | Google Workspace |
|---|---|---|
| Max execution time per call | **6 minutes** | **6 minutes** |
| Max single upload Blob size | **50 MB** | **50 MB** |
| Daily email quota (`MailApp`) | **100 emails / day** | **1,500 emails / day** |
| Max value size in `CacheService` | **100 KB / key** (max 6h TTL) | **100 KB / key** (max 6h TTL) |

> **Golden Performance Rule:** Every network call to Google Sheets costs ~100-300 ms. **Never call `getValue()` or `setValue()` inside a `for` loop!** Always read/write in batch using `getValues()` and `setValues()` (covered in Part 2!).

## 4. Your First Apps Script Program (2 Minutes!)

1. Visit [script.google.com](https://script.google.com/) and click **New project**.
2. Rename it to `LearnGAS`.
3. Paste this into `Code.gs`:

```javascript
function helloAppsScript() {
  const now = Utilities.formatDate(new Date(), "Asia/Jakarta", "dd MMM yyyy HH:mm:ss");
  const uuid = Utilities.getUuid();

  Logger.log("Hello from Google Apps Script V8!");
  Logger.log("Local Time: " + now);
  Logger.log("Random ID : " + uuid);
}
```

4. Click **Save**, pick `helloAppsScript` in the toolbar, and press **Run** to inspect the output in the **Execution log**!

## 5. Official References

- [Google Apps Script Official Overview](https://developers.google.com/apps-script/overview)
- [Google Apps Script Reference - All Services](https://developers.google.com/apps-script/reference)
- [Quotas for Google Services](https://developers.google.com/apps-script/guides/services/quotas)

---

## Mini Challenges

### Challenge 1: Picking the Right Built-In Service
You need to store a **password hashing secret** and a **Google Drive Folder ID** securely outside your source code, plus temporary **login session tokens** that expire automatically after 30 minutes. Which two Apps Script services should you use?

<details>
<summary>Show solution</summary>

1. **Secrets & Folder IDs:** store in **`PropertiesService.getScriptProperties()`**, which persists cleanly outside source code like an `.env` file.
2. **30-minute Session Tokens:** store in **`CacheService.getScriptCache()`** with a `1800`-second TTL (`cache.put(token, userJson, 1800)`) so tokens are fast and expire automatically!

</details>

### Challenge 2: Container-Bound vs Standalone Projects
When is a **Standalone Script** (`openById`) better than a **Container-Bound Script** (`getActiveSpreadsheet`)?

<details>
<summary>Show solution</summary>

Choose a **Standalone Script** when building a full web app coordinating multiple Spreadsheets, Drive folders, and Docs templates, or when managing source code professionally with Git + `clasp` + Google Antigravity decoupled from a single spreadsheet file.

</details>

---

**Next part:** [Part 2 - Mastering Google Sheets (`SpreadsheetApp`) Step-by-Step: Fast Batch CRUD, Validation, & `LockService`](/en/blog/appscript-dasar-02-google-sheets-crud-batch-lockservice)
