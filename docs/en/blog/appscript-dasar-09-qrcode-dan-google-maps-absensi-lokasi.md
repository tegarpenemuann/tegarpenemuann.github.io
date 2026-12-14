---
title: "QR Codes (PDF/Ticket Generation & Mobile Camera Scanning) + Google Maps (Maps Geocoding, Geofencing, & Static Maps)"
---

# QR Codes (PDF/Ticket Generation & Mobile Camera Scanning) + Google Maps (`Maps` Geocoding, Geofencing, & Static Maps)

Two field-ready features turn a basic Apps Script tool into a real operational platform: **QR Codes** (for event check-in, asset tagging, and document verification) and **Google Maps** (for GPS attendance, office-radius *geofencing*, automatic address lookup, and static map images inside PDF reports!).

## Part A: QR Codes in Google Apps Script (Generate & Scan!)

```mermaid
flowchart LR
    GEN["1. Generate QR (Task / Ticket ID)"] -->|"Embed in Google Docs -> PDF / Show in Web App"| TICKET["QR Ticket / Asset Label"]
    TICKET -->|"2. Scan with Phone Camera (html5-qrcode)"| SCAN["Web App Scanner (/exec)"]
    SCAN -->|"google.script.run.apiCheckInByQr(token, code)"| SHEET[("3. Validate & Record Check-in in Sheets")]
```

### 1. Server-Side QR Code Generation (For Google Docs PDF & Drive)

In your `.gs` backend, generate a crisp PNG QR Blob **100% free with no API key or credit card** using the open-source `quickchart.io/qr` endpoint via `UrlFetchApp.fetch()` (while browser camera scanning uses the free open-source `html5-qrcode` library), then embed it directly into **Google Docs -> PDF** or save it to Drive:

```javascript
/**
 * Generates a PNG QR Code Blob for any string (task ID, asset code, or verification URL).
 */
function createQrCodeBlob_(contentText, sizePx) {
  const size = sizePx || 240;
  const qrUrl =
    "https://quickchart.io/qr?size=" + size +
    "&margin=2&text=" + encodeURIComponent(String(contentText));

  const resp = UrlFetchApp.fetch(qrUrl, { muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) {
    throw new Error("Failed to generate QR Code image");
  }
  return resp.getBlob().setName("qr_" + Date.now() + ".png");
}

/**
 * Example: embed a QR Code straight into a Google Doc before exporting to PDF!
 */
function appendQrToDoc_(docId, codeText) {
  const doc = DocumentApp.openById(docId);
  const qrBlob = createQrCodeBlob_(codeText, 220);
  const img = doc.getBody().appendImage(qrBlob);
  img.setWidth(110).setHeight(110);
  doc.saveAndClose();
}
```

> **No-Code Google Sheets Bonus:** Render a QR code directly inside any Sheets cell with `=IMAGE("https://quickchart.io/qr?size=180&text=" & ENCODEURL(A2))`!

### 2. Mobile Camera QR Scanner Inside Your Web App (`html5-qrcode`)

Load `html5-qrcode` in `index.html` and forward scanned values straight to `apiCheckInByQr(token, code)`:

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
      statusEl.textContent = "Verifying code: " + decodedText + "...";

      try {
        const token = sessionStorage.getItem("gas_token") || "";
        const res = await callServer("apiCheckInByQr", token, decodedText);
        statusEl.textContent = "Success! " + res.message;
      } catch (err) {
        statusEl.textContent = "Rejected: " + err.message;
      } finally {
        setTimeout(() => { isScanningBusy = false; }, 2000);
      }
    });
  }
</script>
```

Race-safe backend validation in `QrService.gs` (using `LockService` to block duplicate scans!):

```javascript
function apiCheckInByQr(token, qrCode) {
  const user = requireSession_(token);
  const cleanCode = String(qrCode || "").trim();
  if (!cleanCode) throw new Error("Empty QR code");

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const sheet = getSheet_("tasks");
    const rows = sheet.getDataRange().getValues();

    for (let i = 1; i < rows.length; i++) {
      if (rows[i][0] === cleanCode) {
        if (rows[i][3] === "CHECKED_IN") {
          throw new Error("Code " + cleanCode + " was already scanned!");
        }
        sheet.getRange(i + 1, 4).setValue("CHECKED_IN");
        SpreadsheetApp.flush();
        return { message: "Check-in recorded for " + cleanCode + " by " + user.name };
      }
    }
    throw new Error("Unknown QR code: " + cleanCode);
  } finally {
    lock.releaseLock();
  }
}
```

---

## Part B: Google Maps Integration (`Maps` Built-In Service + Browser GPS!)

Google Apps Script ships with a built-in **`Maps`** service (free daily quota, **no separate credit card or Maps API key needed** for standard usage!) offering 3 powerful capabilities:

| Built-In `Maps` API | Real-World Use Case |
|---|---|
| **`Maps.newGeocoder()`** | Convert Address -> Coordinates (`geocode`) & GPS Coordinates -> Street Address (`reverseGeocode`) |
| **`Maps.newDirectionFinder()`** | Calculate driving/walking road distance & ETA between two addresses |
| **`Maps.newStaticMap()`** | Generate a PNG static map with pins to store in Drive or embed in PDF reports! |

### 1. Frontend: Capture Browser GPS Coordinates (`scripts.html`)

```html
<script>
  function getCurrentGps() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Browser does not support Geolocation"));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy)
        }),
        (err) => reject(new Error("Location permission denied: " + err.message)),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }

  async function submitAttendanceWithLocation() {
    const gps = await getCurrentGps();
    const token = sessionStorage.getItem("gas_token") || "";
    const res = await callServer("apiCheckInLocation", token, gps.lat, gps.lng);
    alert("Checked in!\nAddress: " + res.address + "\nDistance from office: " + res.distanceMeters + " m");
  }
</script>
```

### 2. Backend: Reverse Geocoding, Geofencing, & Static Maps (`MapsService.gs`)

Create `MapsService.gs` (store `OFFICE_LAT`, `OFFICE_LNG`, and `OFFICE_RADIUS_M` in Script Properties):

```javascript
/**
 * Haversine formula: computes straight-line distance (meters) locally without spending Maps quota!
 */
function haversineMeters_(lat1, lng1, lat2, lng2) {
  const R = 6371000;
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
 * Reverse Geocoding: turns (lat, lng) into a readable street address.
 */
function reverseGeocodeAddress_(lat, lng) {
  const resp = Maps.newGeocoder()
    .setLanguage("en")
    .reverseGeocode(lat, lng);

  if (resp.status === "OK" && resp.results && resp.results.length > 0) {
    return resp.results[0].formatted_address;
  }
  return lat + ", " + lng;
}

/**
 * Geofenced Attendance / Field Check-In API -> Google Sheets + clickable Maps link.
 */
function apiCheckInLocation(token, lat, lng) {
  const user = requireSession_(token);

  const props = PropertiesService.getScriptProperties();
  const officeLat = Number(props.getProperty("OFFICE_LAT") || "-6.2088");
  const officeLng = Number(props.getProperty("OFFICE_LNG") || "106.8456");
  const maxRadius = Number(props.getProperty("OFFICE_RADIUS_M") || "500");

  // 1. Verify Geofence radius
  const distanceMeters = haversineMeters_(lat, lng, officeLat, officeLng);
  if (distanceMeters > maxRadius) {
    throw new Error(
      "Outside allowed radius! Your distance is " + distanceMeters + " m (max " + maxRadius + " m)."
    );
  }

  // 2. Resolve street address via Google Maps Service
  const address = reverseGeocodeAddress_(lat, lng);
  const mapsUrl = "https://www.google.com/maps?q=" + lat + "," + lng;

  // 3. Persist attendance row to Google Sheets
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
 * Bonus: Compute driving distance & ETA between two addresses!
 */
function getDrivingDistanceKm(originAddress, destAddress) {
  const directions = Maps.newDirectionFinder()
    .setOrigin(originAddress)
    .setDestination(destAddress)
    .setMode(Maps.DirectionFinder.Mode.DRIVING)
    .getDirections();

  if (directions.status !== "OK") {
    throw new Error("Route not found: " + directions.status);
  }
  const leg = directions.routes[0].legs[0];
  return {
    distanceText: leg.distance.text,
    distanceKm: Number((leg.distance.value / 1000).toFixed(2)),
    durationText: leg.duration.text
  };
}

/**
 * Bonus: Generate a pinned PNG Static Map (ready for Drive or Google Docs PDFs!).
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

## Official References

- [Google Apps Script - `Maps` Service Reference](https://developers.google.com/apps-script/reference/maps/maps)
- [Google Apps Script - `UrlFetchApp` Reference](https://developers.google.com/apps-script/reference/url-fetch/url-fetch-app)
- [MDN Web Docs - Browser Geolocation API](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API)

---

## Mini Challenges

### Challenge 1: Saving `Maps.newGeocoder()` Daily Quota
Apps Script's built-in `Maps` service has a daily call quota. If 100 employees check in from the exact same office building (identical coordinates to 4 decimal places), how do you cut `reverseGeocode()` calls by 95%?

<details>
<summary>Show solution</summary>

Use **`CacheService`**! Round coordinates to 4 decimal places (`const key = "geo:" + lat.toFixed(4) + "," + lng.toFixed(4)`, ~11-meter accuracy), check `CacheService.getScriptCache().get(key)` first, and only call `Maps.newGeocoder().reverseGeocode(lat, lng)` on a cache miss before storing the address for 6 hours (`21600` seconds)!

</details>

### Challenge 2: Why Open Camera QR & GPS Directly at the HTTPS `/exec` URL?
A teammate embeds your Apps Script Web App inside a plain `<iframe>` on another website, and both `html5-qrcode` camera access and `navigator.geolocation` fail. Why?

<details>
<summary>Show solution</summary>

Modern browsers enforce **HTTPS** and strict cross-origin **Permissions Policy** (`allow="camera; geolocation"`) for camera and GPS APIs. Opening the official Google Web App URL (`https://script.google.com/macros/s/.../exec`) directly allows normal browser permission prompts, whereas third-party iframes often block camera/GPS permissions.

</details>

---

**Previous part:** [Part 8 - Reading PDFs Automatically (Drive API v3 OCR) -> Forms & Sheets](/en/blog/appscript-dasar-08-baca-pdf-ocr-autofill-form-sheets)

**You now have the complete toolkit!** Bring Parts 1 through 9 together with the **Google Stitch + Google Antigravity + `clasp`** workflow in [Part 7](/en/blog/appscript-dasar-07-workflow-modern-google-stitch-antigravity-clasp) to ship production-ready Google Workspace apps!
