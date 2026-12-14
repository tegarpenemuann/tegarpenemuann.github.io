---
title: "Login & Keamanan di Apps Script: Google SSO, Custom Auth (SHA-256 + Salt), CacheService Session, & PropertiesService"
---

# Login & Keamanan di Apps Script: Google SSO, Custom Auth (`SHA-256 + Salt`), `CacheService` Session, & `PropertiesService`

Banyak tutorial Apps Script pemula yang sangat berbahaya: mereka menyimpan password sebagai **teks polos (`"123456"`)** di Google Sheets, atau hanya mengecek login di JavaScript browser (`if (loggedIn)`), padahal siapa pun bisa langsung memanggil fungsi backend lewat `google.script.run`!

Di bagian ini kita membangun **2 pola Login Aman di Google Apps Script**:
1. **Pola A (Google Workspace SSO dengan `Session.getActiveUser()`):** Opsional jika kantormu memang sudah memakai Google Workspace berdomain sama (`@perusahaan.com`).
2. **Pola B (Custom Login Aman - 100% Gratis untuk Akun `@gmail.com` Biasa!):** Password di-hash **Iterated `SHA-256` + Random Salt + Pepper (`PropertiesService`)**, Session Token acak disimpan di **`CacheService`** berumur 1 jam (bukan di sheet!), dan **WAJIB diverifikasi di server pada setiap fungsi API**!

## 1. Perbandingan Pola A (Google SSO) vs Pola B (Custom Auth)

| Aspek | Pola A: Google Workspace SSO | Pola B: Custom Login (`CacheService` Session) |
|---|---|---|
| Cocok untuk | Internal kantor (Google Workspace domain sama) | User umum, klien, siswa, atau akun Gmail bebas |
| Setting Deploy | *Execute as: Me*, *Who has access: Anyone within [Org]* | *Execute as: Me*, *Who has access: Anyone* |
| Cara kenal user | `Session.getActiveUser().getEmail()` otomatis terverifikasi Google | User login email + password -> backend terbitkan random Session Token |
| Database user | Cukup whitelist email & role di tab `users` | Tab `users` berisi `email`, `salt`, `password_hash`, `role`, `active` |

> **Catatan Arsitektur Penting:** Karena Web App Apps Script berjalan di dalam iframe sandbox `googleusercontent.com`, Apps Script **tidak memungkinkan** kita memasang `Set-Cookie: HttpOnly` kustom seperti di server Golang/Spring Boot. Karena itu, pada Apps Script kita menyimpan **random session token berumur pendek** di server (`CacheService`), menyimpannya hanya di **`sessionStorage`** (hilang saat tab ditutup) atau memori JS, dan **WAJIB men-cek validitas token + role di server pada setiap panggilan API**!

## 2. Step 1: Siapkan Tab `users` & Secret Pepper di `PropertiesService`

1. Di Google Sheet `DB_Aplikasi_GAS`, buat tab **`users`** dengan header:
   `email` | `name` | `role` | `salt` | `password_hash` | `active`
2. Di **Project Settings -> Script Properties**, tambahkan:
   - `AUTH_PEPPER`: isi string acak panjang minimal 32 karakter (misal hasil random generator, **jangan pernah ditulis di kode `.gs`**!).

## 3. Step 2: Implementasi Hashing Aman & Session Token (`Auth.gs`)

Buat file `Auth.gs`:

```javascript
const SESSION_TTL_SECONDS_ = 3600; // Session berlaku 1 jam (otomatis hangus di CacheService)

/**
 * Hash password menggunakan Iterated SHA-256 + Random Salt + Server Pepper.
 * (Catatan: Apps Script tidak punya bcrypt native, jadi kita lakukan key stretching 5.000 iterasi!)
 */
function hashPassword_(password, salt) {
  const pepper = PropertiesService.getScriptProperties().getProperty("AUTH_PEPPER") || "";
  if (pepper.length < 16) {
    throw new Error("Script Property AUTH_PEPPER wajib diisi minimal 16 karakter!");
  }

  let input = salt + ":" + password + ":" + pepper;
  let digestBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input, Utilities.Charset.UTF_8);

  // Key stretching untuk memperlambat brute-force offline jika sheet bocor
  for (let i = 0; i < 5000; i++) {
    digestBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, digestBytes);
  }

  return Utilities.base64Encode(digestBytes);
}

/**
 * Perbandingan constant-time sederhana untuk mencegah timing attack.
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
 * REGISTER: Membuat akun baru dengan random salt dan password ter-hash.
 */
function apiRegister(email, name, password) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail || !password || password.length < 8) {
    throw new Error("Email valid dan password minimal 8 karakter wajib diisi");
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const sheet = getSheet_("users");
    const rows = sheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]).toLowerCase() === cleanEmail) {
        throw new Error("Email sudah terdaftar");
      }
    }

    const salt = Utilities.getUuid() + Utilities.getUuid();
    const hash = hashPassword_(password, salt);

    sheet.appendRow([cleanEmail, String(name || "").trim(), "member", salt, hash, true]);
    SpreadsheetApp.flush();
    return { message: "Registrasi berhasil" };
  } finally {
    lock.releaseLock();
  }
}

/**
 * LOGIN: Verifikasi hash password -> buat session token acak di CacheService.
 */
function apiLogin(email, password) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const sheet = getSheet_("users");
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    const [rowEmail, rowName, rowRole, rowSalt, rowHash, rowActive] = rows[i];
    if (String(rowEmail).toLowerCase() === cleanEmail) {
      if (rowActive !== true && String(rowActive).toUpperCase() !== "TRUE") {
        throw new Error("Akun dinonaktifkan");
      }

      const candidateHash = hashPassword_(String(password || ""), String(rowSalt));
      if (!safeEqual_(candidateHash, String(rowHash))) {
        throw new Error("Email atau password salah");
      }

      // Buat random session token & simpan profil user di CacheService (TTL 1 jam)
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

  // Pesan error generik (jangan bocorkan apakah email terdaftar atau tidak!)
  throw new Error("Email atau password salah");
}

/**
 * LOGOUT: Hapus session token dari CacheService seketika!
 */
function apiLogout(token) {
  if (token) {
    CacheService.getScriptCache().remove("sess:" + token);
  }
  return { message: "Logout berhasil" };
}

/**
 * GUARD SERVER-SIDE: WAJIB dipanggil di baris pertama setiap fungsi API!
 */
function requireSession_(token, requiredRole) {
  if (!token) {
    throw new Error("401: Silakan login terlebih dahulu");
  }
  const raw = CacheService.getScriptCache().get("sess:" + token);
  if (!raw) {
    throw new Error("401: Sesi telah berakhir, silakan login ulang");
  }
  const user = JSON.parse(raw);
  if (requiredRole && user.role !== requiredRole) {
    throw new Error("403: Akses ditolak, butuh role " + requiredRole);
  }
  return user;
}
```

## 4. Step 3: Melindungi Semua Endpoint API dengan `requireSession_()`

Di `Code.gs`, setiap fungsi publik yang dipanggil frontend via `google.script.run` wajib diawali `requireSession_(token)`:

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
  requireSession_(token, "admin"); // Hanya role "admin" yang lolos!
  return listTasksByOwner(null);
}
```

## 5. Step 4: Membatasi OAuth Scopes di `appsscript.json` (Least Privilege!)

Aktifkan tampilan file manifest di **Project Settings -> Show "appsscript.json" manifest file in editor**, lalu deklarasikan **hanya scope yang benar-benar kamu pakai** (jangan minta akses seluruh Google Drive jika tidak perlu!):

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

## 6. Referensi Dokumentasi Resmi

- [Google Apps Script - `PropertiesService` Reference](https://developers.google.com/apps-script/reference/properties/properties-service)
- [Google Apps Script - `CacheService` Reference](https://developers.google.com/apps-script/reference/cache/cache-service)
- [Google Apps Script - `Utilities.computeDigest()` Reference](https://developers.google.com/apps-script/reference/utilities/utilities#computedigestalgorithm,-value)
- [Apps Script Manifest (`appsscript.json`) & Scopes](https://developers.google.com/apps-script/concepts/scopes)

---

## Tantangan Mini

### Tantangan 1: Kenapa Helper Internal Diberi Akhiran `_`?
Di `Auth.gs` kita menulis `requireSession_()` dan `hashPassword_()`, bukan `requireSession()` dan `hashPassword()`. Apa risikonya jika fungsi helper sensitif tidak diberi akhiran `_`?

<details>
<summary>Lihat solusi</summary>

Semua fungsi global di file `.gs` yang **tidak** diakhiri garis bawah `_` bisa dipanggil langsung dari konsol browser oleh pengunjung lewat `google.script.run.namaFungsi(...)`! Memberi akhiran `_` membuat fungsi tersebut privat di server sehingga tidak bisa dipanggil langsung dari sisi client.

</details>

### Tantangan 2: Kapan Memakai Google SSO (`Session.getActiveUser()`) Saja?
Sebuah perusahaan memakai Google Workspace (`@ptmaju.co.id`) untuk semua 150 karyawannya dan ingin membuat Web App cuti internal. Mengapa `Session.getActiveUser().getEmail()` jauh lebih praktis dan aman dibanding membuat form password sendiri?

<details>
<summary>Lihat solusi</summary>

Karyawan otomatis masuk memakai akun Google kantornya yang sudah dilindungi **2FA / Passkey Google** tanpa harus menghafal password baru, tidak ada risiko kebocoran password di Sheet, dan begitu karyawan resign lalu akun Google Workspace-nya dimatikan oleh IT, aksesnya ke Web App otomatis ikut tertutup!

</details>

---

**Bagian sebelumnya:** [Bagian 3 - Web App Interaktif dengan `HtmlService` & `google.script.run`](/blog/appscript-dasar-03-web-app-htmlservice-google-script-run) | **Bagian berikutnya:** [Bagian 5 - Integrasi Google Drive (`DriveApp`): Folder Otomatis, Upload File Base64 -> Blob, Izin Berbagi, & Simpan Link ke Sheets](/blog/appscript-dasar-05-integrasi-google-drive-upload-folder)
