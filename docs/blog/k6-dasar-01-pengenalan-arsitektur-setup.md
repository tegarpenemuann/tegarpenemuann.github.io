---
title: "Pengenalan Grafana k6: Arsitektur, Instalasi (Native & Docker), Test Lifecycle, dan Script Pertama"
---

# Pengenalan Grafana k6: Arsitektur, Instalasi (Native & Docker), Test Lifecycle, dan Script Pertama

Aplikasi yang lolos unit test dan berjalan mulus saat diuji sendirian di laptop bisa langsung tumbang begitu 500 pengguna masuk bersamaan saat promo atau jam sibuk. Di sinilah **Performance & Load Testing** berperan, dan **Grafana k6** adalah standar industri modern untuk menguji performa API, WebSocket, gRPC, hingga browser nyata lewat kode (**Testing as Code**).

Dalam seri **10 bagian lengkap** ini, kita akan belajar Grafana k6 dari nol hingga praktek asli skala produksi: mulai dari arsitektur & lifecycle, HTTP/Checks/Thresholds, manajemen data ribuan user (`SharedArray`), Scenarios & Executors (Open vs Closed Model), Custom Metrics, Auth JWT/WebSocket/gRPC, Browser & Hybrid Testing, Observability real-time (Web Dashboard + Prometheus + Grafana), studi kasus nyata pengujian REST API lengkap dengan analisis bottleneck, hingga integrasi CI/CD GitHub Actions & Kubernetes k6 Operator.

## 1. Apa Itu Grafana k6 dan Kenapa Cepat Sekali?

Banyak pemula mengira k6 berjalan di atas Node.js karena script-nya ditulis dengan **JavaScript / TypeScript**. Faktanya:

- **Core engine k6 ditulis dengan bahasa Go (Golang)** untuk performa concurrency super efisien (goroutine ringan, konsumsi RAM rendah).
- Di dalam binary Go tersebut tertanam **Sobek** (JavaScript ES6+ runtime berbahasa Go), sehingga setiap Virtual User (VU) dijalankan pada goroutine ringan tanpa overhead berat JVM (seperti JMeter) atau GIL Python.
- **Konsekuensi penting**: modul built-in Node.js seperti `fs`, `path`, atau `http` Node **tidak ada** di k6. Sebagai gantinya, k6 menyediakan API bawaan berkecepatan native seperti `k6/http`, `k6/ws`, `k6/net/grpc`, `k6/browser`, `k6/crypto`, dan `k6/data`.

| Aspek | Grafana k6 | Apache JMeter | Locust |
|---|---|---|---|
| Bahasa Script | JavaScript / TypeScript | XML + GUI Swing | Python |
| Engine Runtime | Go + Sobek (sangat ringan) | Java / JVM (berat RAM) | Python (gevent) |
| Ramah Git & Code Review | Sangat ramah (plain code) | Sulit diff file `.jmx` | Ramah |
| Threshold Pass/Fail CI/CD | Bawaan (`thresholds`, exit code 99) | Butuh plugin tambahan | Perlu script kustom |
| Browser & Hybrid Testing | Bawaan (`k6/browser`) | Terbatas / eksternal | Eksternal |

## 2. Instalasi Grafana k6 (Windows, macOS, Linux, & Docker)

Pilih metode instalasi sesuai sistem operasi kamu:

```bash
# Windows (winget)
winget install GrafanaLabs.k6

# Windows (Chocolatey)
choco install k6

# macOS (Homebrew)
brew install k6

# Ubuntu / Debian
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update && sudo apt-get install k6
```

Verifikasi instalasi:

```bash
k6 version
```

### Alternatif Tanpa Install: Jalankan via Docker

Jika kamu tidak ingin menginstal binary di host, gunakan image resmi `grafana/k6`:

```bash
docker run --rm -i grafana/k6 run - < script.js
```

> **Catatan jaringan Docker**: saat menguji API yang berjalan di `localhost:8080` host dari dalam container Docker, gunakan `http://host.docker.internal:8080` (Windows/macOS) atau `--network host` (Linux).

## 3. Memahami 4 Fase Test Lifecycle k6

Kesalahan paling umum pemula adalah meletakkan pembacaan file atau login di tempat yang salah. Pahami 4 fase eksekusi k6 ini agar script-mu selalu hemat memori dan akurat:

1. **Init Context** (kode di luar fungsi, paling atas file):
   - Dijalankan **sekali per VU** sebelum test dimulai.
   - Digunakan untuk `import`, deklarasi `export const options`, membuka file (`open()`), dan inisialisasi `SharedArray`.
   - **Dilarang** melakukan `http.get()` di init context!
2. **`setup()`** (opsional):
   - Dijalankan **hanya 1 kali** sebelum semua VU mulai menembak traffic.
   - Cocok untuk membuat akun test, mengambil token admin, atau melakukan seeding data, lalu mengembalikan object `data` yang dikirim ke setiap VU.
3. **`default function (data)` (VU Code)**:
   - Dijalankan **berulang-ulang (iterasi)** oleh setiap Virtual User selama durasi test.
   - Di sinilah seluruh skenario request HTTP, `check()`, dan `sleep()` (think time) ditulis.
4. **`teardown(data)`** (opsional):
   - Dijalankan **hanya 1 kali** setelah seluruh VU selesai (termasuk jika test dihentikan lebih awal).
   - Cocok untuk membersihkan data uji dari server staging.

## 4. Menulis dan Menjalankan Script k6 Pertama

Buat file `01-first-test.js`:

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

// 1. Init context: konfigurasi beban uji
export const options = {
  vus: 10,          // 10 Virtual Users berjalan paralel
  duration: '15s',  // selama 15 detik
};

// 2. Setup: jalan 1x di awal test
export function setup() {
  const res = http.get('https://quickpizza.grafana.com/api/status');
  return {
    baseUrl: 'https://quickpizza.grafana.com',
    serverReady: res.status === 200,
  };
}

// 3. VU code: dijalankan berulang oleh 10 VU
export default function (data) {
  const res = http.get(`${data.baseUrl}/api/pizza`, {
    headers: { 'Content-Type': 'application/json' },
  });

  check(res, {
    'status adalah 200 atau 401': (r) => r.status === 200 || r.status === 401,
    'waktu respon di bawah 500ms': (r) => r.timings.duration < 500,
  });

  // Think time: simulasi jeda manusia membaca halaman (1 detik)
  sleep(1);
}

// 4. Teardown: jalan 1x di akhir test
export function teardown(data) {
  console.log(`Test selesai terhadap ${data.baseUrl} (serverReady=${data.serverReady})`);
}
```

Jalankan dari terminal:

```bash
k6 run 01-first-test.js
```

Kamu juga bisa menimpa jumlah VU dan durasi langsung dari CLI tanpa mengedit file:

```bash
k6 run --vus 25 --duration 30s 01-first-test.js
```

## 5. Cara Membaca Output Ringkasan Metrik k6 (Jangan Salah Baca `avg`!)

Setelah selesai, k6 mencetak tabel metrik penting seperti ini:

```text
     checks.........................: 100.00% ✓ 280   ✗ 0
     data_received..................: 412 kB  26 kB/s
     data_sent......................: 38 kB   2.4 kB/s
     http_req_blocked...............: avg=12.3ms  min=0s      med=0s      max=215ms  p(90)=0s      p(95)=0s
     http_req_connecting............: avg=4.1ms   min=0s      med=0s      max=78ms   p(90)=0s      p(95)=0s
     http_req_duration..............: avg=142ms   min=98ms    med=131ms   max=489ms  p(90)=178ms   p(95)=210ms
       { expected_response:true }...: avg=142ms   min=98ms    med=131ms   max=489ms  p(90)=178ms   p(95)=210ms
     http_req_failed................: 0.00%   ✓ 0     ✗ 140
     http_req_waiting...............: avg=139ms   min=95ms    med=128ms   max=480ms  p(90)=174ms   p(95)=204ms
     http_reqs......................: 140     8.9/s
     iteration_duration.............: avg=1.15s   min=1.10s   med=1.13s   max=1.62s  p(90)=1.18s   p(95)=1.23s
     iterations.....................: 140     8.9/s
     vus............................: 10      min=10  max=10
```

Arti metrik paling vital yang wajib kamu pahami:

- **`http_req_duration`**: total waktu HTTP request (`sending + waiting + receiving`). Fokus pada **`p(95)`** dan **`p(99)`**, **bukan `avg`**! Nilai rata-rata (`avg`) mudah menipu karena 5% user terburuk bisa mengalami latency 5 detik sementara `avg` tetap terlihat cantik di 150ms.
- **`http_req_waiting` (TTFB)**: waktu tunggu hingga byte pertama respon tiba dari server. Jika `waiting` tinggi, bottleneck ada di backend/database; jika `receiving` tinggi, payload JSON/gambar terlalu besar atau jaringan sempit.
- **`http_req_blocked` & `http_req_connecting`**: waktu antre DNS, TCP handshake, dan TLS handshake. Jika tiba-tiba melompat saat beban naik, kemungkinan connection pool / ephemeral port penuh.
- **`http_req_failed`**: persentase request dengan status HTTP di luar 2xx/3xx (atau network timeout).
- **`http_reqs`**: total jumlah request & **throughput (RPS / Requests per Second)**.
- **`iterations`**: berapa kali fungsi `default` selesai dijalankan dari awal sampai akhir.

> **Tips Think Time (`sleep`)**: selalu tambahkan `sleep()` realistis pada uji beban pengguna (misal `sleep(Math.random() * 2 + 1)` untuk 1 sampai 3 detik). Tanpa `sleep()`, 10 VU bisa menghasilkan ribuan RPS seperti serangan DDoS yang tidak mencerminkan perilaku user asli!

## Referensi Dokumentasi Resmi

- [Grafana k6 Official Documentation](https://grafana.com/docs/k6/latest/)
- [Installation Guide (Windows, macOS, Linux, Docker)](https://grafana.com/docs/k6/latest/set-up/install-k6/)
- [Test Lifecycle (`init`, `setup`, VU, `teardown`)](https://grafana.com/docs/k6/latest/using-k6/test-lifecycle/)
- [Built-in HTTP Metrics Reference](https://grafana.com/docs/k6/latest/using-k6/metrics/reference/)

## Challenge

### Challenge 1: Pahami Risiko `avg` vs `p(95)` dan `p(99)`

Sebuah endpoint menghasilkan 95 request berdurasi `100ms` dan 5 request berdurasi `4000ms`. Berapa nilai `avg` dan apakah angka `avg` menggambarkan pengalaman 5% pengguna terburuk?

<details>
<summary>Lihat solusi</summary>

- `avg = ((95 * 100) + (5 * 4000)) / 100 = (9500 + 20000) / 100 = 295ms`.
- Secara rata-rata `295ms` terlihat cukup cepat, padahal **1 dari 20 pengguna (`p(95)` / `p(99)`) menunggu 4 detik penuh**! Inilah sebabnya dalam performance engineering kita selalu memakai persentil **`p(95)`** dan **`p(99)`** (atau `p(99.9)` untuk sistem pembayaran).

</details>

### Challenge 2: Kenapa `http.get()` Tidak Boleh Ditaruh di Init Context?

Apa yang terjadi jika kamu memanggil `http.get('https://example.com')` di level atas file (di luar `setup()` dan `export default function`)?

<details>
<summary>Lihat solusi</summary>

k6 akan langsung berhenti dengan runtime error (`Making http requests in the init context is not supported`). Init context dieksekusi untuk inisialisasi memori setiap VU sebelum engine load testing dan metrik dimulai. Semua panggilan HTTP awal yang hanya perlu jalan 1x harus ditaruh di dalam `export function setup()`.

</details>

## Ringkasan

- Grafana k6 dijalankan oleh engine Go + Sobek JS sehingga ringan, cepat, dan ramah version control (Testing as Code).
- Kuasai 4 fase lifecycle: **Init** (import & file load), **`setup()`** (1x persiapan HTTP/token), **`default()`** (iterasi VU), dan **`teardown()`** (1x bersih-bersih).
- Evaluasi performa selalu melihat **`p(95)` / `p(99)`**, **`http_req_failed`**, **`http_reqs` (RPS)**, dan **`http_req_waiting` (TTFB)**, bukan sekadar `avg`.

Lanjut ke [HTTP Requests Lengkap (GET, POST, PUT, DELETE, Multipart Upload), Checks, dan Thresholds (SLO/SLA)](/blog/k6-dasar-02-http-requests-checks-thresholds).
