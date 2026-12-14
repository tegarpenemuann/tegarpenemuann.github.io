---
title: "Secure Login in Apps Script: Google SSO, Custom Auth (SHA-256 + Salt), CacheService Sessions, & PropertiesService"
---

# Secure Login in Apps Script: Google SSO, Custom Auth (`SHA-256 + Salt`), `CacheService` Sessions, & `PropertiesService`

Many beginner Apps Script tutorials commit dangerous security mistakes: storing plaintext passwords (`"123456"`) in Google Sheets, or checking `if (loggedIn)` only in browser JavaScript while leaving backend `google.script.run` functions wide open!

In this part, we build **2 secure authentication patterns for Google Apps Script**:
1. **Pattern A (Google Workspace SSO via `Session.getActiveUser()`):** Optional if your organization already uses a Google Workspace domain (`@company.com`).
2. **Pattern B (Secure Custom Login - 100% Free with Standard `@gmail.com` Accounts!):** Passwords hashed with **Iterated `SHA-256` + Random Salt + Server Pepper (`PropertiesService`)**, short-lived random Session Tokens stored in **`CacheService`** (1 hour TTL), and **mandatory server-side session checks on every API call**!

## 1. Pattern A (Google SSO) vs Pattern B (Custom Auth)

| Aspect | Pattern A: Google Workspace SSO | Pattern B: Custom Login (`CacheService` Session) |
|---|---|---|
| Best for | Internal company staff (same Google Workspace domain) | External users, clients, students, or mixed Gmail accounts |
| Deploy settings | *Execute as: Me*, *Who has access: Anyone within [Org]* | *Execute as: Me*, *Who has access: Anyone* |
| Identity source | `Session.getActiveUser().getEmail()` verified by Google | Email + password login -> backend issues random Session Token |
| User table | Email & role whitelist in `users` tab | `users` tab with `email`, `salt`, `password_hash`, `role`, `active` |

> **Platform Architecture Note:** Because Apps Script Web Apps execute inside a `googleusercontent.com` sandboxed iframe, Apps Script cannot set custom `Set-Cookie: HttpOnly` headers like a standalone Golang/Spring Boot server. Therefore, we store **short-lived opaque session tokens** on the server in **`CacheService`**, keep the token only in **`sessionStorage`** (cleared when the tab closes) or JS memory, and **verify token + role server-side on every single API function**!

## 2. Step 1: Set Up the `users` Sheet & `AUTH_PEPPER` Property

1. Inside `GAS_App_DB`, create a tab named **`users`** with headers:
   `email` | `name` | `role` | `salt` | `password_hash` | `active`
2. Open **Project Settings -> Script Properties** and add:
   - `AUTH_PEPPER`: a random 32+ character secret string (**never hardcode it in `.gs` files!**).

## 3. Step 2: Secure Hashing & Session Management (`Auth.gs`)

Create `Auth.gs`:

```javascript
const SESSION_TTL_SECONDS_ = 3600; // 1-hour TTL (auto-expires inside CacheService)

/**
 * Hashes passwords using Iterated SHA-256 + Random Salt + Server Pepper.
 * (Apps Script has no native bcrypt, so we apply 5,000 rounds of key stretching!)
 */
function hashPassword_(password, salt) {
  const pepper = PropertiesService.getScriptProperties().getProperty("AUTH_PEPPER") || "";
  if (pepper.length < 16) {
    throw new Error("Script Property AUTH_PEPPER must be at least 16 characters!");
  }

  let input = salt + ":" + password + ":" + pepper;
  let digestBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input, Utilities.Charset.UTF_8);

  // Key stretching slows down offline brute-force if the spreadsheet ever leaks
  for (let i = 0; i < 5000; i++) {
    digestBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, digestBytes);
  }

  return Utilities.base64Encode(digestBytes);
}

/**
 * Constant-time string comparison to mitigate timing attacks.
 */
function safeEqual_(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * REGISTER: Creates a new user with a unique random salt and hashed password.
 */
function apiRegister(email, name, password) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail || !password || password.length < 8) {
    throw new Error("Valid email and password (min 8 chars) required");
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const sheet = getSheet_("users");
    const rows = sheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]).toLowerCase() === cleanEmail) {
        throw new Error("Email already registered");
      }
    }

    const salt = Utilities.getUuid() + Utilities.getUuid();
    const hash = hashPassword_(password, salt);

    sheet.appendRow([cleanEmail, String(name || "").trim(), "member", salt, hash, true]);
    SpreadsheetApp.flush();
    return { message: "Registration successful" };
  } finally {
    lock.releaseLock();
  }
}

/**
 * LOGIN: Verifies password hash -> mints opaque session token in CacheService.
 */
function apiLogin(email, password) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const sheet = getSheet_("users");
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    const [rowEmail, rowName, rowRole, rowSalt, rowHash, rowActive] = rows[i];
    if (String(rowEmail).toLowerCase() === cleanEmail) {
      if (rowActive !== true && String(rowActive).toUpperCase() !== "TRUE") {
        throw new Error("Account is disabled");
      }

      const candidateHash = hashPassword_(String(password || ""), String(rowSalt));
      if (!safeEqual_(candidateHash, String(rowHash))) {
        throw new Error("Invalid email or password");
      }

      // Mint opaque session token & store profile in CacheService (1h TTL)
      const token = Utilities.getUuid() + "-" + Utilities.getUuid();
      const sessionData = {
        email: cleanEmail,
        name: String(rowName),
        role: String(rowRole)
      };

      CacheService.getScriptCache().put("sess:" + token, JSON.stringify(sessionData), SESSION_TTL_SECONDS_);
      return { token: token, user: sessionData };
    }
  }

  // Generic error prevents email enumeration
  throw new Error("Invalid email or password");
}

/**
 * LOGOUT: Immediately revokes the session token in CacheService!
 */
function apiLogout(token) {
  if (token) {
    CacheService.getScriptCache().remove("sess:" + token);
  }
  return { message: "Logged out" };
}

/**
 * SERVER-SIDE GUARD: MUST be called on line 1 of every protected API function!
 */
function requireSession_(token, requiredRole) {
  if (!token) {
    throw new Error("401: Please log in first");
  }
  const raw = CacheService.getScriptCache().get("sess:" + token);
  if (!raw) {
    throw new Error("401: Session expired, please log in again");
  }
  const user = JSON.parse(raw);
  if (requiredRole && user.role !== requiredRole) {
    throw new Error("403: Forbidden, requires role " + requiredRole);
  }
  return user;
}
```

## 4. Step 3: Guarding Every Public API Endpoint with `requireSession_()`

In `Code.gs`, every function callable via `google.script.run` starts with `requireSession_(token)`:

```javascript
function apiListTasks(token) {
  const user = requireSession_(token);
  return listTasksByOwner(user.email);
}

function apiCreateTask(token, payload) {
  const user = requireSession_(token);
  return createTask(payload, user.email);
}

function apiAdminGetAllTasks(token) {
  requireSession_(token, "admin"); // Strictly allows "admin" role only!
  return listTasksByOwner(null);
}
```

## 5. Step 4: Least-Privilege OAuth Scopes in `appsscript.json`

Enable manifest editing via **Project Settings -> Show "appsscript.json" manifest file in editor**, and declare **only the scopes you actually use**:

```json
{
  "timeZone": "Asia/Jakarta",
  "runtimeVersion": "V8",
  "webapp": {
    "executeAs": "USER_DEPLOYING",
    "access": "ANYONE_ANONYMOUS"
  },
  "oauthScopes": [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive",
    "https://www.googleapis.com/auth/documents",
    "https://www.googleapis.com/auth/script.send_mail"
  ]
}
```

## 6. Official References

- [Google Apps Script - `PropertiesService` Reference](https://developers.google.com/apps-script/reference/properties/properties-service)
- [Google Apps Script - `CacheService` Reference](https://developers.google.com/apps-script/reference/cache/cache-service)
- [Google Apps Script - `Utilities.computeDigest()` Reference](https://developers.google.com/apps-script/reference/utilities/utilities#computedigestalgorithm,-value)
- [Apps Script Manifest (`appsscript.json`) & Scopes](https://developers.google.com/apps-script/concepts/scopes)

---

## Mini Challenges

### Challenge 1: Why Suffix Internal Helpers with `_`?
In `Auth.gs` we named helpers `requireSession_()` and `hashPassword_()` with a trailing underscore. What happens if a sensitive helper omits `_`?

<details>
<summary>Show solution</summary>

Any global `.gs` function **without** a trailing underscore `_` can be called directly from the browser DevTools console via `google.script.run.functionName(...)`! Appending `_` marks the function private to the server so clients cannot invoke it directly.

</details>

### Challenge 2: When Is Google Workspace SSO (`Session.getActiveUser()`) Better Than Custom Passwords?
A 150-person company uses Google Workspace (`@company.com`) and needs an internal leave-request Web App. Why is `Session.getActiveUser().getEmail()` superior to a custom password form?

<details>
<summary>Show solution</summary>

Employees sign in seamlessly with their corporate Google accounts protected by **Google 2FA / Passkeys**, zero passwords live in spreadsheets, and the moment IT suspends a departing employee's Google Workspace account, their Web App access is automatically revoked!

</details>

---

**Previous part:** [Part 3 - Web Apps with `HtmlService` & `google.script.run`](/en/blog/appscript-dasar-03-web-app-htmlservice-google-script-run) | **Next part:** [Part 5 - Google Drive Integration (`DriveApp`): Auto Folders, Base64-to-Blob Uploads, Sharing Permissions, & Saving Links to Sheets](/en/blog/appscript-dasar-05-integrasi-google-drive-upload-folder)
