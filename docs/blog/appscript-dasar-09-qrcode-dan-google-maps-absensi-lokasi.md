---
title: "QR Code (Generate Tiket/PDF & Scan Kamera HP) + Integrasi Google Maps (Maps Geocoding, Geofencing, & Static Map)"
---

# QR Code (Generate Tiket/PDF & Scan Kamera HP) + Integrasi Google Maps (`Maps` Geocoding, Geofencing, & Static Map)

Dua fitur lapangan yang membuat aplikasi Apps Script terasa seperti aplikasi enterprise sungguhan adalah **QR Code** (untuk absensi acara, inventaris aset kantor, atau verifikasi dokumen PDF) dan **Google Maps** (untuk absensi lokasi GPS, validasi radius kantor/*geofencing*, konversi koordinat ke alamat otomatis, dan peta statis di laporan PDF!).

## Bagian A: QR Code di Google Apps Script (Generate & Scan!)

```mermaid
flowchart LR
    GEN["1. Generate QR (Task / Tiket ID)"] -->|"Sisipkan ke Google Docs -> PDF / Tampilkan di Web App"| TICKET["Tiket / Label Aset Ber-QR"]
    TICKET -->|"2. Scan via Kamera HP (html5-qrcode)"| SCAN["Web App Scanner (/exec)"]
    SCAN -->|"google.script.run.apiCheckInByQr(token, code)"| SHEET[("3. Validasi & Catat Check-in di Sheets")]
```

### 1. Generate QR Code di Server (Untuk Google Docs PDF & Google Drive)

Di backend `.gs`, kita bisa membuat gambar PNG QR Code **100% gratis tanpa API key & tanpa kartu kredit** memakai layanan open-source `quickchart.io/qr` lewat `UrlFetchApp.fetch()` (sedangkan scanner kamera di browser memakai library open-source gratis `html5-qrcode`), lalu langsung menyisipkannya ke **Google Docs -> PDF** atau menyimpannya di Drive:

```javascript
/**
 * Membuat Blob gambar PNG QR Code dari teks apa pun (ID tugas, kode aset, atau URL verifikasi).
 */
function createQrCodeBlob_(contentText, sizePx) {
  const size = sizePx || 240;
  const qrUrl =
    "https://quickchart.io/qr?size=" + size +
    "&margin=2&text=" + encodeURIComponent(String(contentText));

  const resp = UrlFetchApp.fetch(qrUrl, { muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) {
    throw new Error("Gagal membuat gambar QR Code");
  }
  return resp.getBlob().setName("qr_" + Date.now() + ".png");
}

/**
 * Contoh menyisipkan QR Code langsung ke Google Docs sebelum diekspor ke PDF!
 */
function appendQrToDoc_(docId, codeText) {
  const doc = DocumentApp.openById(docId);
  const qrBlob = createQrCodeBlob_(codeText, 220);
  const img = doc.getBody().appendImage(qrBlob);
  img.setWidth(110).setHeight(110);
  doc.saveAndClose();
}
```

> **Bonus di Google Sheets Tanpa Kode:** Kamu juga bisa menampilkan QR Code langsung di dalam sel Google Sheets dengan formula bawaan `=IMAGE("https://quickchart.io/qr?size=180&text=" & ENCODEURL(A2))`!

### 2. Scan QR Code dengan Kamera HP di Web App (`html5-qrcode`)

Tambahkan library `html5-qrcode` di `index.html`, lalu arahkan hasil scan ke endpoint backend `apiCheckInByQr(token, code)`:

```html
<div id="qrReader" style="max-width: 340px;"></div>
<p id="scanResult"></p>

<script src="https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js"></script>
<script>
  let isScanningBusy = false;

  function startQrScanner() {
    const scanner = new Html5QrcodeScanner("qrReader", { fps: 10, qrbox: 220 });
    scanner.render(async (decodedText) => {
      if (isScanningBusy) return;
      isScanningBusy = true;

      const statusEl = document.getElementById("scanResult");
      statusEl.textContent = "Memverifikasi kode: " + decodedText + "...";

      try {
        const token = sessionStorage.getItem("gas_token") || "";
        const res = await callServer("apiCheckInByQr", token, decodedText);
        statusEl.textContent = "Berhasil! " + res.message;
      } catch (err) {
        statusEl.textContent = "Ditolak: " + err.message;
      } finally {
        setTimeout(() => { isScanningBusy = false; }, 2000);
      }
    });
  }
</script>
```

Backend validasi QR di `QrService.gs` (dengan `LockService` agar scan ganda dalam 1 detik tidak dobel!):

```javascript
function apiCheckInByQr(token, qrCode) {
  const user = requireSession_(token);
  const cleanCode = String(qrCode || "").trim();
  if (!cleanCode) throw new Error("Kode QR kosong");

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const sheet = getSheet_("tasks");
    const rows = sheet.getDataRange().getValues();

    for (let i = 1; i < rows.length; i++) {
      if (rows[i][0] === cleanCode) {
        if (rows[i][3] === "CHECKED_IN") {
          throw new Error("Kode " + cleanCode + " sudah pernah di-scan!");
        }
        sheet.getRange(i + 1, 4).setValue("CHECKED_IN");
        SpreadsheetApp.flush();
        return { message: "Check-in sukses untuk " + cleanCode + " oleh " + user.name };
      }
    }
    throw new Error("Kode QR tidak terdaftar: " + cleanCode);
  } finally {
    lock.releaseLock();
  }
}
```

---

## Bagian B: Integrasi Google Maps (`Maps` Built-In Service + GPS Browser!)

Google Apps Script punya service bawaan **`Maps`** (gratis dengan kuota harian, **tanpa perlu kartu kredit atau API key terpisah** untuk kebutuhan standar!) dengan 3 fitur utama:

| Fungsi Bawaan `Maps` | Kegunaan Nyata |
|---|---|
| **`Maps.newGeocoder()`** | Ubah Alamat -> Koordinat (`geocode`) & Koordinat GPS -> Alamat lengkap (`reverseGeocode`) |
| **`Maps.newDirectionFinder()`** | Hitung jarak tempuh jalan raya & estimasi waktu (driving/walking) antara 2 titik |
| **`Maps.newStaticMap()`** | Buat gambar PNG peta ber-marker pin lokasi untuk disimpan ke Drive atau laporan PDF Docs! |

### 1. Frontend: Ambil Koordinat GPS User dari Browser (`scripts.html`)

```html
<script>
  function getCurrentGps() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Browser tidak mendukung GPS Geolocation"));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy)
        }),
        (err) => reject(new Error("Izin lokasi ditolak: " + err.message)),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }

  async function submitAttendanceWithLocation() {
    const gps = await getCurrentGps();
    const token = sessionStorage.getItem("gas_token") || "";
    const res = await callServer("apiCheckInLocation", token, gps.lat, gps.lng);
    alert("Absen berhasil!\nAlamat: " + res.address + "\nJarak dari kantor: " + res.distanceMeters + " m");
  }
</script>
```

### 2. Backend: Reverse Geocoding, Geofencing (Validasi Radius), & Static Map (`MapsService.gs`)

Buat file `MapsService.gs` (simpan koordinat kantor di Script Properties `OFFICE_LAT`, `OFFICE_LNG`, dan `OFFICE_RADIUS_M`):

```javascript
/**
 * Rumus Haversine: hitung jarak garis lurus (meter) antara 2 koordinat GPS tanpa memakai kuota Maps!
 */
function haversineMeters_(lat1, lng1, lat2, lng2) {
  const R = 6371000; // Radius bumi (meter)
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * Reverse Geocoding: ubah (lat, lng) menjadi alamat teks lengkap Bahasa Indonesia.
 */
function reverseGeocodeAddress_(lat, lng) {
  const resp = Maps.newGeocoder()
    .setLanguage("id")
    .reverseGeocode(lat, lng);

  if (resp.status === "OK" && resp.results && resp.results.length > 0) {
    return resp.results[0].formatted_address;
  }
  return lat + ", " + lng;
}

/**
 * API Absensi / Kunjungan Lapangan dengan Validasi Geofencing + Maps Link + Simpan ke Sheets.
 */
function apiCheckInLocation(token, lat, lng) {
  const user = requireSession_(token);

  const props = PropertiesService.getScriptProperties();
  const officeLat = Number(props.getProperty("OFFICE_LAT") || "-6.2088");
  const officeLng = Number(props.getProperty("OFFICE_LNG") || "106.8456");
  const maxRadius = Number(props.getProperty("OFFICE_RADIUS_M") || "500");

  // 1. Cek jarak dari kantor (Geofencing)
  const distanceMeters = haversineMeters_(lat, lng, officeLat, officeLng);
  if (distanceMeters > maxRadius) {
    throw new Error(
      "Di luar radius kantor! Jarakmu " + distanceMeters + " m (maksimal " + maxRadius + " m)."
    );
  }

  // 2. Dapatkan alamat lengkap via Google Maps Service
  const address = reverseGeocodeAddress_(lat, lng);
  const mapsUrl = "https://www.google.com/maps?q=" + lat + "," + lng;

  // 3. Simpan ke tab `attendance` di Google Sheets
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSheet_("attendance");
    sheet.appendRow([
      Utilities.getUuid().slice(0, 8),
      user.email,
      lat,
      lng,
      distanceMeters,
      address,
      mapsUrl,
      new Date().toISOString()
    ]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  return { address: address, distanceMeters: distanceMeters, mapsUrl: mapsUrl };
}

/**
 * Bonus: Hitung jarak jalan & waktu tempuh antara 2 alamat memakai DirectionFinder!
 */
function getDrivingDistanceKm(originAddress, destAddress) {
  const directions = Maps.newDirectionFinder()
    .setOrigin(originAddress)
    .setDestination(destAddress)
    .setMode(Maps.DirectionFinder.Mode.DRIVING)
    .getDirections();

  if (directions.status !== "OK") {
    throw new Error("Rute tidak ditemukan: " + directions.status);
  }
  const leg = directions.routes[0].legs[0];
  return {
    distanceText: leg.distance.text,
    distanceKm: Number((leg.distance.value / 1000).toFixed(2)),
    durationText: leg.duration.text
  };
}

/**
 * Bonus: Buat gambar PNG Static Map dengan pin lokasi (siap masuk Drive atau Google Docs PDF!).
 */
function createStaticMapBlob_(lat, lng) {
  return Maps.newStaticMap()
    .setSize(600, 320)
    .setZoom(16)
    .setMarkerStyle(Maps.StaticMap.MarkerSize.MID, Maps.StaticMap.Color.RED, "A")
    .addMarker(lat, lng)
    .getBlob()
    .setName("map_" + Date.now() + ".png");
}
```

## Referensi Dokumentasi Resmi

- [Google Apps Script - `Maps` Service Reference](https://developers.google.com/apps-script/reference/maps/maps)
- [Google Apps Script - `UrlFetchApp` Reference](https://developers.google.com/apps-script/reference/url-fetch/url-fetch-app)
- [MDN Web Docs - Browser Geolocation API](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API)

---

## Tantangan Mini

### Tantangan 1: Menghemat Kuota `Maps.newGeocoder()` Saat Ribuan User Absen
Kuota `Maps` bawaan Apps Script terbatas per hari. Jika 100 karyawan absen di gedung kantor yang sama (koordinat `lat, lng` mirip sampai 4 angka di belakang koma), bagaimana cara menghemat 95% panggilan `reverseGeocode()`?

<details>
<summary>Lihat solusi</summary>

Gunakan **`CacheService`**! Bulatkan koordinat ke 4 angka desimal (`const key = "geo:" + lat.toFixed(4) + "," + lng.toFixed(4)`, presisi ~11 meter), cek di `CacheService.getScriptCache().get(key)` terlebih dahulu, dan hanya panggil `Maps.newGeocoder().reverseGeocode(lat, lng)` jika belum ada di cache, lalu simpan hasilnya dengan TTL 6 jam (`21600` detik)!

</details>

### Tantangan 2: Kenapa Kamera QR & GPS Harus Dibuka di URL HTTPS `/exec` Langsung?
Seorang teman meng-embed Web App Apps Script ke dalam `<iframe>` biasa di blog lain lalu kamera `html5-qrcode` dan `navigator.geolocation` gagal diakses. Apa penyebabnya?

<details>
<summary>Lihat solusi</summary>

Browser modern mewajibkan **HTTPS** dan **Permissions Policy** (`allow="camera; geolocation"`) untuk mengakses kamera dan GPS. Jika dibuka langsung lewat URL Web App resmi Google (`https://script.google.com/macros/s/.../exec`), kamera dan GPS langsung bisa meminta izin user dengan normal; jika di-embed ke iframe eksternal, atribut `allow="camera; geolocation"` sering diblokir oleh kebijakan cross-origin iframe.

</details>

---

**Bagian sebelumnya:** [Bagian 8 - Membaca PDF Otomatis (OCR Drive API v3) -> Form & Sheets](/blog/appscript-dasar-08-baca-pdf-ocr-autofill-form-sheets)

**Semua fitur lengkap sudah di tanganmu!** Gabungkan seluruh bagian 1 sampai 9 menggunakan workflow **Google Stitch + Google Antigravity + `clasp`** di [Bagian 7](/blog/appscript-dasar-07-workflow-modern-google-stitch-antigravity-clasp) untuk membangun aplikasi Google Workspace siap produksi!
