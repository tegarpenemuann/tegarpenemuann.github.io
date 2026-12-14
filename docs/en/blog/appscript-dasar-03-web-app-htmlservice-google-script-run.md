---
title: "Building Interactive Web Apps with HtmlService, doGet(), & google.script.run"
---

# Building Interactive Web Apps with `HtmlService`, `doGet()`, & `google.script.run`

Beyond background automations, Google Apps Script lets you deploy real **HTTPS Web Apps (`https://script.google.com/macros/s/.../exec`)**! In this part, you will learn how `doGet()` works, split HTML/CSS/JS cleanly with modular `include()` templates, and connect frontend forms to backend Google Sheets logic via **`google.script.run`**.

## 1. Apps Script Web App Request Flow

```mermaid
flowchart LR
    B["Browser opens Web App URL (/exec)"] -->|"HTTP GET"| DOGET["doGet(e) in Code.gs"]
    DOGET -->|"HtmlService.createTemplateFromFile('index').evaluate()"| HTML["HTML + CSS + JS Page"]
    HTML -->|"google.script.run.withSuccessHandler(...).apiListTasks(token)"| GAS["Backend .gs Functions"]
    GAS -->|"Return JSON/Object"| HTML
```

## 2. Step 1: `doGet()` Entry Point & Modular `include()` (`Code.gs`)

Never cram 1,000 lines of HTML, CSS, and JS into one file! Separate them into `index.html`, `styles.html`, and `scripts.html` and compose them with `include(filename)`:

```javascript
/**
 * Automatically invoked by Google when a user visits the Web App URL.
 */
function doGet(e) {
  const template = HtmlService.createTemplateFromFile("index");
  return template
    .evaluate()
    .setTitle("Workspace Task App")
    .addMetaTag("viewport", "width=device-width, initial-scale=1")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/**
 * Helper to include modular CSS / JS HTML partials into index.html.
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}
```

## 3. Step 2: Clean `index.html` & Promise-Wrapped `google.script.run` (`scripts.html`)

In `index.html`, pull in `styles.html` and `scripts.html` using `<?!= include(...) ?>`:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <base target="_top">
  <?!= include('styles'); ?>
</head>
<body>
  <main class="container">
    <h1>Task List</h1>
    <form id="taskForm">
      <input id="titleInput" type="text" placeholder="Enter a task title..." required />
      <button type="submit" id="submitBtn">Add</button>
    </form>
    <p id="statusMsg"></p>
    <ul id="taskList"></ul>
  </main>
  <?!= include('scripts'); ?>
</body>
</html>
```

In **`scripts.html`**, wrap `google.script.run` inside a clean **`async/await` Promise helper (`callServer`)** so your frontend code reads like modern `fetch()` instead of nested callbacks:

```html
<script>
  /**
   * Promise wrapper so google.script.run works cleanly with async/await!
   */
  function callServer(fnName, ...args) {
    return new Promise((resolve, reject) => {
      google.script.run
        .withSuccessHandler(resolve)
        .withFailureHandler(reject)[fnName](...args);
    });
  }

  async function loadTasks() {
    const token = sessionStorage.getItem("gas_token") || "";
    const listEl = document.getElementById("taskList");
    listEl.innerHTML = "<li>Loading...</li>";

    try {
      const tasks = await callServer("apiListTasks", token);
      listEl.innerHTML = "";
      tasks.forEach((t) => {
        const li = document.createElement("li");
        // IMPORTANT: always use textContent (NOT innerHTML) to prevent XSS!
        li.textContent = `[${t.status}] ${t.title} (${t.category})`;
        listEl.appendChild(li);
      });
    } catch (err) {
      document.getElementById("statusMsg").textContent = "Error: " + err.message;
    }
  }

  document.getElementById("taskForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = document.getElementById("titleInput").value;
    const token = sessionStorage.getItem("gas_token") || "";

    try {
      await callServer("apiCreateTask", token, { title: title, category: "Work" });
      document.getElementById("titleInput").value = "";
      await loadTasks();
    } catch (err) {
      alert("Save failed: " + err.message);
    }
  });
</script>
```

> **`google.script.run` Serialization Gotcha:**
> Never return raw JavaScript `Date` objects to `google.script.run`! Apps Script silently turns the entire return value into **`null`** whenever a `Date` appears inside! Always convert dates to ISO strings (`new Date().toISOString()`) before returning.

## 4. Step 3: Deploying Your Web App ("Execute as" & "Who has access")

Click **Deploy -> New deployment -> Select type: Web app**:

| Setting | Common Choice | Meaning |
|---|---|---|
| **Execute as** | **Me (Script Owner)** | The script uses your permissions for Sheets, Drive, & Docs, so **end users never need direct edit access to your backing Spreadsheet!** (Best for custom-login apps!) |
| **Execute as** | **User accessing the web app** | Runs under each visitor's own Google account (ideal for internal Workspace tools acting on each user's personal Drive). |
| **Who has access** | **Anyone** / **Anyone within [Org]** | Controls who can open the Web App URL. |

> **Dev Workflow Tip:** Use **Deploy -> Test deployments** (URL ending in `/dev`) while coding so every save is immediately live on browser refresh without creating a new versioned deployment!

## 5. Official References

- [Google Apps Script - HTML Service: Create and Serve HTML](https://developers.google.com/apps-script/guides/html)
- [Google Apps Script - Client-to-Server Communication (`google.script.run`)](https://developers.google.com/apps-script/guides/html/communication)
- [Google Apps Script - Web Apps Deployment Guide](https://developers.google.com/apps-script/guides/web)

---

## Mini Challenges

### Challenge 1: Why Does `google.script.run` Silently Return `null`?
You read a Google Sheet containing a date-formatted `created_at` column and return the rows array straight to the browser. In `withSuccessHandler(data)`, **`data` is `null`** with no error thrown! Why did this happen and how do you fix it?

<details>
<summary>Show solution</summary>

`getValues()` returns date-formatted cells as native JavaScript **`Date`** objects, which `google.script.run`'s serializer **rejects**, silently returning `null`! Convert any `val instanceof Date` into `val.toISOString()`, or return `JSON.stringify(results)` and `JSON.parse()` on the client.

</details>

### Challenge 2: Preventing XSS in `HtmlService`
Why did `scripts.html` assign `li.textContent` instead of `li.innerHTML` when rendering `t.title`?

<details>
<summary>Show solution</summary>

If a user submits a malicious title containing HTML/JS like `<img src=x onerror=alert(1)>`, assigning it to `innerHTML` executes attacker JavaScript inside the victim's browser (**XSS**)! `textContent` renders all characters strictly as inert plain text.

</details>

---

**Previous part:** [Part 2 - Google Sheets CRUD & `LockService`](/en/blog/appscript-dasar-02-google-sheets-crud-batch-lockservice) | **Next part:** [Part 4 - Secure Login in Apps Script: Google SSO, Custom Auth (`SHA-256 + Salt`), `CacheService` Sessions, & `PropertiesService`](/en/blog/appscript-dasar-04-login-aman-session-hashing-properties)
