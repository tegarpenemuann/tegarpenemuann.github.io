---
title: "Google Drive Integration (DriveApp): Auto Folders, Base64-to-Blob Uploads, Sharing Permissions, & Saving Links to Sheets"
---

# Google Drive Integration (`DriveApp`): Auto Folders, Base64-to-Blob Uploads, Sharing Permissions, & Saving Links to Sheets

In almost every workplace app (expense reimbursements, field reports, document requests, or tasks with attachments), users need to **upload a file from your Web App**, have it automatically organized into **monthly Google Drive folders (`2026-12`)**, and record its link inside **Google Sheets**!

In this part, we build a secure end-to-end **Google Drive Upload** pipeline!

## 1. Web App File Upload Flow

```mermaid
flowchart LR
    INPUT["Browser: input type='file'"] -->|"FileReader.readAsDataURL()"| B64["Base64 String + mimeType + fileName"]
    B64 -->|"google.script.run.apiUploadFile(token, payload)"| GAS["DriveService.gs (Verify Auth, MIME, & Size)"]
    GAS -->|"Utilities.base64Decode -> newBlob -> createFile"| DRV[("Google Drive / Uploads / 2026-12")]
    DRV -->|"file.getUrl()"| SHEET[("Save URL to Google Sheets")]
```

## 2. Step 1: Create the Root Upload Folder in Google Drive

1. Create a folder named **`GAS_Uploads`** in Google Drive.
2. Open it and copy the **Folder ID** from the browser URL:
   ```text
   https://drive.google.com/drive/folders/1XyZ987654321AbCdEfGhIj
                                          |______ FOLDER_ID _____|
   ```
3. Store it in **Project Settings -> Script Properties**:
   - Property: `DRIVE_UPLOAD_FOLDER_ID`
   - Value: *(paste Folder ID)*

## 3. Step 2: Backend Google Drive Service (`DriveService.gs`)

Always enforce 4 upload security guardrails:
1. **Verify `requireSession_(token)`** on line 1.
2. **Strict MIME whitelist** (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`; reject `.exe`, `.html`, `.js`!).
3. **Max file size cap** (e.g., 5 MB).
4. **Filename sanitization** + timestamp prefix to avoid collisions.

Create `DriveService.gs`:

```javascript
const ALLOWED_MIME_TYPES_ = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf"
];
const MAX_UPLOAD_BYTES_ = 5 * 1024 * 1024; // 5 MB

/**
 * Finds or creates a subfolder (e.g., "2026-12") automatically to keep Drive tidy!
 */
function getOrCreateSubFolder_(parentFolder, folderName) {
  const iter = parentFolder.getFoldersByName(folderName);
  if (iter.hasNext()) {
    return iter.next();
  }
  return parentFolder.createFolder(folderName);
}

/**
 * Strips unsafe characters from uploaded filenames.
 */
function sanitizeFileName_(name) {
  return String(name || "attachment")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 80);
}

/**
 * Web App File Upload API -> Google Drive (Monthly Subfolder).
 */
function apiUploadFile(token, payload) {
  const user = requireSession_(token);

  if (!payload || !payload.base64Data || !payload.mimeType) {
    throw new Error("Incomplete file payload");
  }

  // 1. Validate MIME type against strict whitelist
  if (ALLOWED_MIME_TYPES_.indexOf(payload.mimeType) === -1) {
    throw new Error("File type not allowed. Only JPG, PNG, WEBP, or PDF accepted.");
  }

  // 2. Decode Base64 to bytes & verify size cap
  const bytes = Utilities.base64Decode(payload.base64Data);
  if (bytes.length > MAX_UPLOAD_BYTES_) {
    throw new Error("Maximum file size is 5 MB");
  }

  // 3. Resolve monthly subfolder ("yyyy-MM")
  const rootId = PropertiesService.getScriptProperties().getProperty("DRIVE_UPLOAD_FOLDER_ID");
  if (!rootId) {
    throw new Error("Script Property DRIVE_UPLOAD_FOLDER_ID is not set");
  }

  const rootFolder = DriveApp.getFolderById(rootId);
  const monthKey = Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM");
  const monthFolder = getOrCreateSubFolder_(rootFolder, monthKey);

  // 4. Create Blob & save to Drive
  const stamp = Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyyMMdd_HHmmss");
  const safeName = stamp + "_" + sanitizeFileName_(payload.fileName);
  const blob = Utilities.newBlob(bytes, payload.mimeType, safeName);

  const savedFile = monthFolder.createFile(blob);
  savedFile.setDescription("Uploaded by: " + user.email);

  // Security default: inherit private folder permissions rather than making files public!
  // savedFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  return {
    fileId: savedFile.getId(),
    fileName: savedFile.getName(),
    fileUrl: savedFile.getUrl(),
    sizeBytes: savedFile.getSize()
  };
}
```

## 4. Step 3: Frontend Upload Helper (`scripts.html`)

```html
<script>
  function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        // Strip the "data:image/png;base64," header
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
      throw new Error("Maximum file size is 5 MB!");
    }

    const token = sessionStorage.getItem("gas_token") || "";
    const base64Data = await readFileAsBase64(file);

    const uploaded = await callServer("apiUploadFile", token, {
      fileName: file.name,
      mimeType: file.type,
      base64Data: base64Data
    });

    return uploaded.fileUrl; // Save fileUrl into createTask({ title, file_url })!
  }
</script>
```

## 5. Handy `DriveApp` Cheat Sheet

| Need | `DriveApp` Snippet |
|---|---|
| List files in a folder | `folder.getFiles()` (`while (iter.hasNext()) { const f = iter.next(); }`) |
| Move file to another folder | `file.moveTo(targetFolder)` |
| Safely trash a file | `file.setTrashed(true)` |
| Share view access with a teammate | `file.addViewer("budi@company.com")` |
| Convert Docs/Sheets to PDF | `file.getAs(MimeType.PDF)` |

## 6. Official References

- [Google Apps Script - `DriveApp` Reference](https://developers.google.com/apps-script/reference/drive/drive-app)
- [Google Apps Script - `File` & `setSharing()` Reference](https://developers.google.com/apps-script/reference/drive/file)

---

## Mini Challenges

### Challenge 1: Why Avoid Setting `ANYONE_WITH_LINK` on Sensitive Uploads?
A developer sets `savedFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW)` on employee ID cards and payslips uploaded to an HR app. What is the risk and the safer alternative?

<details>
<summary>Show solution</summary>

Anyone who receives or discovers that Drive link (via browser history, forwarded chat, or screenshots) can download private IDs and payslips without authenticating! Keep the folder and files **PRIVATE** (shared strictly with HR accounts via `folder.addViewer(...)`), or proxy previews through an authenticated backend function guarded by `requireSession_(token)`.

</details>

### Challenge 2: Cleaning Up Drive Files When a Task Is Deleted
When a user deletes a task row in Sheets (`deleteTaskById`), how should you prevent orphaned attachments from piling up in Google Drive?

<details>
<summary>Show solution</summary>

Store `file_id` (not just `file_url`) in the sheet, and inside `deleteTaskById()` call `DriveApp.getFileById(fileId).setTrashed(true)` wrapped in a `try-catch` (so deletion still succeeds if an admin already trashed the file manually).

</details>

---

**Previous part:** [Part 4 - Secure Login, Hashing, & `CacheService` Sessions](/en/blog/appscript-dasar-04-login-aman-session-hashing-properties) | **Next part:** [Part 6 - Google Docs (`DocumentApp`) -> Automated PDFs: Letter/Invoice Templates, `replaceText()`, & Email (`MailApp`)](/en/blog/appscript-dasar-06-integrasi-google-docs-template-pdf-otomatis)
