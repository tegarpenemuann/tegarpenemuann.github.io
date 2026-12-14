---
title: "Membangun Web App Interaktif dengan HtmlService, doGet(), & Komunikasi google.script.run"
---

# Membangun Web App Interaktif dengan `HtmlService`, `doGet()`, & Komunikasi `google.script.run`

Selain otomatisasi di belakang layar, Google Apps Script bisa langsung di-deploy sebagai **Web App dengan URL HTTPS resmi (`https://script.google.com/macros/s/.../exec`)**! Di bagian ini kamu akan belajar cara kerja `doGet()`, memisahkan file HTML/CSS/JS secara modular (`include()`), dan menghubungkan tombol frontend ke fungsi backend Google Sheets memakai **`google.script.run`**.

## 1. Alur Kerja Apps Script Web App

```mermaid
flowchart LR
    B["Browser buka URL Web App (/exec)"] -->|"HTTP GET"| DOGET["doGet(e) di Code.gs"]
    DOGET -->|"HtmlService.createTemplateFromFile('index').evaluate()"| HTML["Halaman HTML + CSS + JS"]
    HTML -->|"google.script.run.withSuccessHandler(...).apiListTasks(token)"| GAS["Fungsi Backend di .gs"]
    GAS -->|"Return JSON/Object"| HTML
```

## 2. Step 1: Entry Point `doGet()` & Helper Modular `include()` (`Code.gs`)

Jangan menumpuk 1.000 baris HTML, CSS, dan JavaScript di satu file! Pisahkan menjadi 3 file HTML di editor Apps Script (`index.html`, `styles.html`, `scripts.html`) lalu gabungkan dengan fungsi `include(filename)`:

```javascript
/**
 * Dipanggil otomatis oleh Google saat user membuka URL Web App.
 */
function doGet(e) {
  const template = HtmlService.createTemplateFromFile("index");
  return template
    .evaluate()
    .setTitle("Aplikasi Tugas Workspace")
    .addMetaTag("viewport", "width=device-width, initial-scale=1")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/**
 * Helper untuk menyisipkan file CSS / JS terpisah ke dalam index.html.
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}
```

## 3. Step 2: Struktur `index.html` & `scripts.html` (Memakai `google.script.run`)

Di file `index.html`, kita menyisipkan `styles.html` dan `scripts.html` memakai scriptlet `<?!= include(...) ?>`:

```html
<!DOCTYPE html>
<html lang="id">
<head>
  <base target="_top">
  <?!= include('styles'); ?>
</head>
<body>
  <main class="container">
    <h1>Daftar Tugas</h1>
    <form id="taskForm">
      <input id="titleInput" type="text" placeholder="Tulis judul tugas..." required />
      <button type="submit" id="submitBtn">Tambah</button>
    </form>
    <p id="statusMsg"></p>
    <ul id="taskList"></ul>
  </main>
  <?!= include('scripts'); ?>
</body>
</html>
```

Sekarang lihat trik pro di **`scripts.html`**: daripada menulis callback `google.script.run.withSuccessHandler(...).withFailureHandler(...)` berulang-ulang yang mudah jadi *callback hell*, kita bungkus menjadi **1 helper `async/await` (`callServer`)** yang bersih!

```html
<script>
  /**
   * Pembungkus Promise agar google.script.run bisa dipanggil dengan async/await modern!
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
    listEl.innerHTML = "<li>Memuat data...</li>";

    try {
      const tasks = await callServer("apiListTasks", token);
      listEl.innerHTML = "";
      tasks.forEach((t) => {
        const li = document.createElement("li");
        // PENTING: gunakan textContent (BUKAN innerHTML) agar 100% aman dari XSS!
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
      await callServer("apiCreateTask", token, { title: title, category: "Kerja" });
      document.getElementById("titleInput").value = "";
      await loadTasks();
    } catch (err) {
      alert("Gagal menyimpan: " + err.message);
    }
  });
</script>
```

> **Perhatian Serialisasi `google.script.run`:**
> Jangan pernah me-return objek `Date` mentah dari fungsi backend ke `google.script.run`! Apps Script akan diam-diam mengubah return value menjadi **`null`** jika ada `Date` di dalamnya! Selalu konversi tanggal menjadi string ISO (`new Date().toISOString()`) sebelum di-return ke frontend.

## 4. Step 3: Deploy Web App (Pahami Opsi "Execute as" & "Who has access"!)

Klik **Deploy -> New deployment -> Select type: Web app**:

| Pengaturan Deploy | Pilihan Umum | Artinya |
|---|---|---|
| **Execute as** | **Me (Pemilik Script)** | Script memakai izin kamu untuk akses Google Sheets, Drive, & Docs, sehingga **user tidak perlu diberi akses edit ke file Spreadsheet aslimu!** (Paling aman untuk aplikasi dengan custom login!) |
| **Execute as** | **User accessing the web app** | Script jalan memakai akun Google si pengunjung (cocok untuk internal Google Workspace SSO jika tiap user mengakses Drive miliknya sendiri). |
| **Who has access** | **Anyone** / **Anyone within [Organisasi]** | Siapa yang bisa membuka URL Web App. |

> **Tips Penting Saat Develop:** Gunakan **Deploy -> Test deployments** (URL berakhiran `/dev`) selama coding agar setiap kali kamu klik *Save*, perubahan langsung terlihat saat refresh browser tanpa harus membuat *New deployment* terus-menerus!

## 5. Referensi Dokumentasi Resmi

- [Google Apps Script - HTML Service: Create and Serve HTML](https://developers.google.com/apps-script/guides/html)
- [Google Apps Script - Client-to-Server Communication (`google.script.run`)](https://developers.google.com/apps-script/guides/html/communication)
- [Google Apps Script - Web Apps Deployment Guide](https://developers.google.com/apps-script/guides/web)

---

## Tantangan Mini

### Tantangan 1: Kenapa `google.script.run` Mengembalikan `null` Saat Membaca Sheets?
Kamu membaca tabel Google Sheets yang punya kolom tanggal (`created_at` berformat Date di cell Sheets) lalu langsung me-return array hasilnya ke frontend. Di frontend, `withSuccessHandler(data)` menerima **`data === null`** tanpa error apa pun! Kenapa itu terjadi dan bagaimana memperbaikinya?

<details>
<summary>Lihat solusi</summary>

`getValues()` mengembalikan cell berformat tanggal sebagai objek JavaScript **`Date`**, yang **tidak didukung** oleh serializer `google.script.run` sehingga seluruh respon gagal di-serialize dan berubah menjadi `null`! Perbaikannya: konversi setiap nilai `instanceof Date` menjadi string ISO (`val instanceof Date ? val.toISOString() : val`) atau kembalikan `JSON.stringify(results)` lalu `JSON.parse()` di frontend.

</details>

### Tantangan 2: Mencegah XSS di Frontend `HtmlService`
Mengapa pada `scripts.html` di atas kita menggunakan `li.textContent = ...` daripada `li.innerHTML = ...` saat menampilkan `t.title` dari Google Sheets?

<details>
<summary>Lihat solusi</summary>

Jika ada user memasukkan judul tugas berisi skrip berbahaya seperti `<img src=x onerror=alert(1)>`, memakai `innerHTML` akan mengeksekusi JavaScript tersebut di browser admin (**XSS**)! Memakai `textContent` membuat browser memperlakukan semua karakter sebagai teks biasa sehingga 100% aman dari injeksi HTML/JS.

</details>

---

**Bagian sebelumnya:** [Bagian 2 - Google Sheets CRUD & `LockService`](/blog/appscript-dasar-02-google-sheets-crud-batch-lockservice) | **Bagian berikutnya:** [Bagian 4 - Login & Keamanan di Apps Script: Google SSO, Custom Auth (`SHA-256 + Salt`), `CacheService` Session, & `PropertiesService`](/blog/appscript-dasar-04-login-aman-session-hashing-properties)
