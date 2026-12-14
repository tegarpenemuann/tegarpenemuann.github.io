---
title: "Mastering Google Sheets (SpreadsheetApp) Step-by-Step: Fast Batch CRUD, Validation, & LockService"
---

# Mastering Google Sheets (`SpreadsheetApp`) Step-by-Step: Fast Batch CRUD, Validation, & `LockService`

Google Sheets is the fastest database you can inspect and share with non-technical teams. The two biggest beginner mistakes in Apps Script are reading/writing single cells inside loops (making scripts 50x slower) and skipping **`LockService`** (allowing concurrent users to overwrite each other's rows!).

In this part, we build a fast, race-safe **`SheetRepo.gs`** repository layer for complete CRUD on Google Sheets.

## 1. Step 1: Prepare the Spreadsheet & Store Its ID in `PropertiesService`

1. Create a Google Sheet named **`GAS_App_DB`**.
2. Copy the **Spreadsheet ID** from the browser URL:
   ```text
   https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit
                                          |______ SPREADSHEET_ID _____|
   ```
3. Create a tab named **`tasks`** with Row 1 headers:
   `id` | `title` | `category` | `status` | `owner_email` | `file_url` | `pdf_url` | `created_at`
4. In the Apps Script editor, open **Project Settings (gear icon) -> Script Properties -> Add script property**:
   - Property: `SPREADSHEET_ID`
   - Value: *(paste your Spreadsheet ID)*

## 2. Batch `getValues()` vs Slow Loop Anti-Pattern

- **SLOW (Never do this!):** Calling `sheet.getRange(i, 1).getValue()` inside `for (let i = 2; i <= 500; i++)` = **500 remote calls (~45 seconds!)**.
- **FAST (Always do this!):** Calling `sheet.getDataRange().getValues()` **once** loads the entire table into a 2D JavaScript array `[][]` in **~0.2 seconds**, letting you filter/process in memory!

## 3. Step 2: Writing the CRUD + `LockService` Layer (`SheetRepo.gs`)

Create `SheetRepo.gs`:

```javascript
/**
 * Private helper: opens a sheet tab via SPREADSHEET_ID stored in Script Properties.
 */
function getSheet_(sheetName) {
  const ssId = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if (!ssId) {
    throw new Error("Script Property SPREADSHEET_ID is not configured!");
  }
  const ss = SpreadsheetApp.openById(ssId);
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw new Error("Sheet tab not found: " + sheetName);
  }
  return sheet;
}

/**
 * READ: Loads rows as an Array of Objects using Row 1 as keys.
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
 * CREATE: Appends a new row safely under LockService (prevents race conditions!).
 */
function createTask(payload, ownerEmail) {
  if (!payload || !payload.title || !payload.title.trim()) {
    throw new Error("Task title is required");
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000); // Wait up to 10 seconds if another request is writing

  try {
    const sheet = getSheet_("tasks");
    const id = "TSK-" + Utilities.getUuid().slice(0, 8).toUpperCase();
    const now = new Date().toISOString();

    const newRow = [
      id,
      payload.title.trim(),
      (payload.category || "General").trim(),
      "OPEN",
      ownerEmail,
      payload.file_url || "",
      "",
      now
    ];

    sheet.appendRow(newRow);
    SpreadsheetApp.flush(); // Commit writes before releasing the lock!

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
    lock.releaseLock(); // ALWAYS release inside finally!
  }
}

/**
 * UPDATE: Updates task status by ID with ownership check.
 */
function updateTaskStatus(taskId, newStatus, ownerEmail) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const sheet = getSheet_("tasks");
    const rows = sheet.getDataRange().getValues();

    for (let i = 1; i < rows.length; i++) {
      // Col 0 = id, Col 3 = status, Col 4 = owner_email
      if (rows[i][0] === taskId) {
        if (rows[i][4] !== ownerEmail) {
          throw new Error("Forbidden: you do not own this task");
        }
        // Sheets rows/cols are 1-indexed (row = i + 1, status col = 4)
        sheet.getRange(i + 1, 4).setValue(newStatus);
        SpreadsheetApp.flush();
        return { updated: true, id: taskId, status: newStatus };
      }
    }
    throw new Error("Task not found: " + taskId);
  } finally {
    lock.releaseLock();
  }
}

/**
 * DELETE: Removes a row by ID with ownership check.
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
          throw new Error("Forbidden: you do not own this task");
        }
        sheet.deleteRow(i + 1);
        SpreadsheetApp.flush();
        return { deleted: true, id: taskId };
      }
    }
    throw new Error("Task not found: " + taskId);
  } finally {
    lock.releaseLock();
  }
}
```

> **Private Function Naming (`_` Suffix):** In Apps Script, any function ending with an underscore like `getSheet_()` is **private**, meaning browsers cannot invoke it via `google.script.run` and it stays hidden from the Run menu!

## 4. Quick Test in the Apps Script Editor

```javascript
function testCrudSheets() {
  const created = createTask({ title: "Learn SpreadsheetApp", category: "Study" }, "alya@example.com");
  Logger.log("Created: " + JSON.stringify(created));

  const list = listTasksByOwner("alya@example.com");
  Logger.log("Total tasks: " + list.length);

  updateTaskStatus(created.id, "DONE", "alya@example.com");
  Logger.log("Status updated to DONE!");
}
```

## 5. Official References

- [Google Apps Script - `SpreadsheetApp` Reference](https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app)
- [Google Apps Script - `LockService` Reference](https://developers.google.com/apps-script/reference/lock/lock-service)
- [Best Practices - Use Batch Operations](https://developers.google.com/apps-script/guides/support/best-practices#use_batch_operations)

---

## Mini Challenges

### Challenge 1: 0-Based JS Arrays vs 1-Based Sheet Ranges
In `rows = sheet.getDataRange().getValues()`, the first data row beneath the header is `rows[1]`. Which `row` and `col` arguments do you pass to `sheet.getRange(row, col)` to update column 6 (`file_url`) on that row?

<details>
<summary>Show solution</summary>

**`sheet.getRange(2, 6)`**!
JavaScript arrays are **0-indexed** (`rows[0]` = Row 1 header, `rows[1]` = Row 2 data), while `sheet.getRange(row, col)` in Google Sheets is **1-indexed** (Row 2, Column 6 = cell F2).

</details>

### Challenge 2: Why Call `SpreadsheetApp.flush()` Before `lock.releaseLock()`?
What can go wrong in `createTask` if you release the lock without calling `SpreadsheetApp.flush()` first?

<details>
<summary>Show solution</summary>

Apps Script buffers pending spreadsheet edits internally for efficiency. Releasing the lock before `SpreadsheetApp.flush()` allows the next queued user's request to read stale rows before the first user's write is actually flushed to Google Sheets!

</details>

---

**Previous part:** [Part 1 - Introduction to Apps Script & Core Services Map](/en/blog/appscript-dasar-01-pengenalan-arsitektur-fungsi-dasar) | **Next part:** [Part 3 - Building Interactive Web Apps with `HtmlService`, `doGet()`, & `google.script.run`](/en/blog/appscript-dasar-03-web-app-htmlservice-google-script-run)
