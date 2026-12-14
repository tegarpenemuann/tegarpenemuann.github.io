---
title: "Modern Developer Workflow: Designing UI in Google Stitch, Coding in Google Antigravity + clasp, Triggers, & Production Deploy"
---

# Modern Developer Workflow: Designing UI in Google Stitch, Coding in Google Antigravity + `clasp`, Triggers, & Production Deploy

Many beginners outgrow Apps Script's browser editor quickly because it lacks Git version control, local tooling, and rapid UI design.

In this part, you will level up into a **modern Google Apps Script developer** by combining 3 powerful tools that **you can use for free with no paid subscription**:
1. **Google Stitch (`stitch.withgoogle.com`):** AI-native UI design workspace that generates clean multi-screen interfaces (Login, Dashboard, Upload Modal, PDF Preview) from prompts or wireframes and exports HTML/CSS + `DESIGN.md`.
2. **`clasp` (`@google/clasp`):** Google's official CLI to develop Apps Script locally with **Git/GitHub** and push/deploy straight from your terminal.
3. **Google Antigravity (`antigravity.google`):** AI-first development platform to adapt Stitch's exported HTML into modular `HtmlService` partials, wire every action to `google.script.run`, enforce security guardrails, and run `clasp push` cleanly!

## 1. End-to-End Modern Workflow (Stitch -> Antigravity -> `clasp` -> Google Cloud)

```mermaid
flowchart LR
    STITCH["1. Google Stitch (UI Design + Export HTML/CSS & DESIGN.md)"] --> AGY["2. Google Antigravity (Adapt to HtmlService + Wire Backend .gs)"]
    AGY -->|"Git Commit & Review"| CLASP["3. clasp push & clasp deploy"]
    CLASP --> GAS["4. Google Apps Script Web App (Sheets + Drive + Docs)"]
```

## 2. Step 1: Design Your Web App UI in Google Stitch

Visit [stitch.withgoogle.com](https://stitch.withgoogle.com/) and sign in with your Google account:

1. **Prompt Your Screens (Text-to-UI) or Upload a Sketch:**
   Example prompt for a clean internal app:
   ```text
   Design a clean, minimalist internal web app for task & document management:
   - Screen 1: Centered Login card (email, password, sign-in button, register link).
   - Screen 2: Dashboard with top bar (user badge + logout), summary stats, search filter,
     data table (Title, Category, Status badge, Drive Attachment link, Generate PDF button),
     and a "+ New Task" modal with file upload dropzone.
   Use crisp typography, subtle borders, neutral slate palette, and responsive mobile layout.
   ```
2. **Lock Visual Consistency in the Design System Panel:** Standardize colors, typography, and spacing across every screen.
3. **Export Code & Design Context:** Export your project (HTML, CSS/Tailwind, and **`DESIGN.md`** capturing design tokens and layout structure), or hand off via **MCP** directly into your local workspace!

## 3. Step 2: Set Up Local Development with `clasp` + Git (5 Minutes!)

1. Enable the **Google Apps Script API** once at [script.google.com/home/usersettings](https://script.google.com/home/usersettings) (toggle **ON**).
2. Install `clasp` (requires Node.js):
   ```bash
   npm install -g @google/clasp
   clasp login
   ```
3. Initialize your local Git repository and connect to Apps Script:
   ```bash
   mkdir gas-workspace-app
   cd gas-workspace-app
   git init

   # Option A: Create a fresh Apps Script Web App project
   clasp create --title "Workspace Task App" --type webapp --rootDir ./src

   # Option B: Clone an existing project via its Script ID (from Project Settings)
   # clasp clone "<SCRIPT_ID>" --rootDir ./src
   ```
4. Clean project structure ready for **Google Antigravity**:
   ```text
   gas-workspace-app/
   ├── .clasp.json           # Script ID & rootDir: "./src"
   ├── .gitignore            # Ignore node_modules, .env, temp files
   ├── design/               # Exported reference from Google Stitch (HTML + DESIGN.md)
   └── src/
       ├── appsscript.json   # Timezone, V8 runtime, & minimal OAuth scopes
       ├── Code.gs           # doGet(), include(), & public api*() entrypoints
       ├── Auth.gs           # SHA-256+salt hashing, CacheService sessions, requireSession_()
       ├── SheetRepo.gs      # Batch Sheets CRUD + LockService
       ├── DriveService.gs   # Base64 -> Blob uploads into monthly Drive folders
       ├── DocsPdfService.gs # Docs Template -> PDF -> MailApp
       ├── index.html        # Main markup adapted from Stitch
       ├── styles.html       # Clean CSS from Stitch (<style>...</style>)
       └── scripts.html      # Promise-wrapped callServer() -> google.script.run (<script>...</script>)
   ```

## 4. Step 3: Practical Playbook Inside Google Antigravity

Open `gas-workspace-app` in **Google Antigravity** (`antigravity.google`). Follow these **4 golden guidelines** so Antigravity generates rock-solid Apps Script code every time:

### Guideline 1: Document Apps Script Guardrails in Your Workspace Instructions
Keep a concise `AGENTS.md` / rules file encoding Apps Script constraints:
- All frontend partials inside `src/` end in `.html` (CSS wrapped in `<style>` inside `styles.html`, JS wrapped in `<script>` inside `scripts.html`).
- Never hardcode `SPREADSHEET_ID`, `AUTH_PEPPER`, or `FOLDER_ID`; always read via `PropertiesService.getScriptProperties()`.
- All internal helpers end with `_` (private), and every public `api*()` function validates `requireSession_(token)` first.
- All Sheet writes acquire `LockService.getScriptLock()` and call `SpreadsheetApp.flush()` before releasing.
- Never return raw `Date` objects to `google.script.run` (always `.toISOString()`).

### Guideline 2: Convert Stitch Designs in Small *Vertical Slices*
Avoid one giant prompt! Deliver and test 1 vertical slice at a time:
1. **Slice 1 (Auth):** *"Adapt the Login screen from `design/` into `src/index.html` & `styles.html`, and wire it to `apiLogin`/`apiRegister` in `Auth.gs`."*
2. **Slice 2 (Sheets CRUD):** *"Connect the Dashboard table and New Task modal to `apiListTasks` and `apiCreateTask` in `SheetRepo.gs`."*
3. **Slice 3 (Drive Uploads):** *"Wire the file input in the modal to `apiUploadFile` in `DriveService.gs` and display the Drive attachment link."*
4. **Slice 4 (Docs PDF):** *"Add a Generate PDF button per row calling `apiGenerateTaskPdf` in `DocsPdfService.gs`."*

### Guideline 3: Push, Test at `/dev`, & Deploy Cleanly via `clasp`
After verifying each slice, run directly in Antigravity's terminal:

```bash
# 1. Push local src/ files to Google Apps Script cloud
clasp push

# 2. Open in browser to test live via Test Deployment (/dev)
clasp open

# 3. Cut a versioned production deployment once verified!
clasp deploy --description "v1.0.0 - Auth, Sheets CRUD, Drive Upload, & Docs PDF"

# 4. Commit cleanly to Git!
git add src/
git commit -m "feat: implement task app with Drive upload and Docs PDF export"
```

## 5. Step 4: Scheduled Automations (Triggers) & Execution Monitoring

Apps Script also gives you free **Time-Driven Triggers** (serverless cron jobs!). Example: sending a daily 08:00 digest of open tasks:

```javascript
function sendDailyDigest() {
  const tasks = listTasksByOwner(null).filter((t) => t.status === "OPEN");
  if (tasks.length === 0) return;

  const adminEmail = PropertiesService.getScriptProperties().getProperty("ADMIN_EMAIL");
  if (!adminEmail) return;

  const list = tasks.map((t) => "- [" + t.id + "] " + t.title + " (" + t.owner_email + ")").join("\n");
  MailApp.sendEmail(adminEmail, "Active Tasks Digest (" + tasks.length + ")", list);
}
```

Schedule it via **Triggers (clock icon) -> Add Trigger -> `sendDailyDigest` -> Time-driven -> Day timer -> 8am to 9am**, and monitor failures in the **Executions** dashboard!

## 6. Your 4-Week Learning Roadmap

1. **Week 1:** Master Parts 1-2 (`SpreadsheetApp` batch `getValues`/`setValues`, `PropertiesService`, `LockService`).
2. **Week 2:** Build your Web App + Secure Login (Parts 3-4: `HtmlService`, `google.script.run`, `SHA-256 + salt`, `CacheService`).
3. **Week 3:** Add Google Drive uploads + automated Google Docs PDF generation (Parts 5-6).
4. **Week 4:** Run the full **Google Stitch -> Google Antigravity -> `clasp` -> Git** workflow (Part 7) on 1 real project (Expense Reimbursement, Leave Tracker, or Freelance Invoice Generator)!

## 7. Official References

- [Google Stitch - AI UI Design Workspace](https://stitch.withgoogle.com/)
- [Google Antigravity Documentation](https://antigravity.google/docs/getting-started)
- [Google `clasp` Official GitHub Repository](https://github.com/google/clasp)
- [Google Apps Script - Installable Triggers](https://developers.google.com/apps-script/guides/triggers/installable)

---

## Mini Challenges

### Challenge 1: Avoiding Overwrites with `.clasp.json` on a Team
In `clasp`, `.clasp.json` stores `scriptId`. What goes wrong if two teammates both run `clasp push` against the production `scriptId`, and what is the clean team workflow?

<details>
<summary>Show solution</summary>

`clasp push` **overwrites all cloud files** without merging! Two developers pushing to the same `scriptId` will clobber each other's work. Use **Git (GitHub)** as the single source of truth, give each developer/staging environment a separate Dev `scriptId` (`.clasp.dev.json`), and only run `clasp push` + `clasp deploy` to production from `main` (ideally via GitHub Actions CI/CD).

</details>

### Challenge 2: Why Include Stitch's `DESIGN.md` When Prompting Google Antigravity?
Why does keeping `DESIGN.md` alongside the exported HTML inside `design/` yield much more consistent UIs when asking Antigravity to add new screens later?

<details>
<summary>Show solution</summary>

`DESIGN.md` captures the exact **color palette, typography scale, border radii, spacing, and component patterns** established in Google Stitch. When Antigravity reads `DESIGN.md`, every new modal, registration form, or error banner you build later matches the original visual system seamlessly without style drift!

</details>

---

**Previous part:** [Part 6 - Google Docs (`DocumentApp`) -> Automated PDFs](/en/blog/appscript-dasar-06-integrasi-google-docs-template-pdf-otomatis) | **Next part:** [Part 8 - Reading PDFs Automatically (Drive API v3 OCR) -> Auto-Fill Forms & Sheets](/en/blog/appscript-dasar-08-baca-pdf-ocr-autofill-form-sheets)

**Want to go deeper into productive AI-assisted engineering?** Check out our companion series: **[AI Engineering & Agent Skills for Developers in the Vibecoding Era](/en/blog/ai-dev-01-mindset-vibecoding-profesional-vs-slop)**!
