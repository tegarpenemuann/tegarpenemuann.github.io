---
title: "Kibana Mastery: Data Views, KQL (Kibana Query Language), Lens Dashboard, & Saved Searches"
---

# Kibana Mastery: Data Views, KQL (Kibana Query Language), Lens Dashboard, & Saved Searches

Sekarang log aplikasi Go dan Nginx sudah mengalir rapi ke Elasticsearch! Di bagian ini kita menguasai **[Kibana (`http://localhost:5601`)](https://www.elastic.co/kibana)** untuk melakukan investigasi insiden dalam hitungan detik memakai **KQL** dan membangun **Dashboard Monitoring** profesional dengan **Kibana Lens** tanpa menulis satu baris kode frontend pun!

## 1. Step 1: Membuat Data View (Dulu Bernama Index Pattern)

Kibana tidak membaca index Elasticsearch secara otomatis sampai kita membuat **Data View**:
1. Buka `http://localhost:5601` -> menu kiri **Stack Management -> Kibana -> Data Views**.
2. Klik **Create data view**:
   - **Name:** `Go Application Logs`
   - **Index pattern:** `go-app-logs-*` (tanda `*` otomatis mencakup index harian `2026.12.17`, `2026.12.18`, dst.!)
   - **Timestamp field:** `@timestamp`
3. Klik **Save data view to Kibana**.
4. Ulangi langkah yang sama untuk membuat Data View kedua: `nginx-logs-*`!

## 2. Step 2: Cheat Sheet KQL (Kibana Query Language) di Menu Discover

Buka menu kiri **Analytics -> Discover**, pilih Data View `go-app-logs-*`, lalu atur rentang waktu di pojok kanan atas (misal `Last 15 minutes` atau `Last 24 hours`).

Inilah **8 query KQL paling ampuh** saat sedang *on-call* memburu bug di produksi:

```text
# 1. Cari semua log ERROR pada service order-api
service: "order-api" and level: "ERROR"

# 2. Cari semua HTTP error 5xx (status >= 500)
status >= 500

# 3. Cari request lambat (latensi di atas 1 detik) pada endpoint tertentu
latency_ms > 1000 and path: "/api/v1/orders*"

# 4. Lacak 1 transaksi dari awal sampai akhir lewat request_id / trace_id!
request_id: "req-8a91c4f2"

# 5. Gabungkan kondisi OR dan NOT (cari semua error kecuali 404 Not Found)
status >= 400 and not status: 404

# 6. Cari pesan log yang mengandung frasa persis (full-text search)
msg: "payment gateway timeout"

# 7. Cari hanya dokumen yang memiliki field error tertentu
error: *

# 8. Filter multi-nilai sekaligus
level: ("WARN" or "ERROR") and service: "order-api"
```

> **Tips Cepat di Discover:** Klik tanda `+` (*Add column*) di sebelah field `level`, `service`, `status`, `latency_ms`, `request_id`, dan `msg` pada panel kiri agar tampilan log berubah menjadi **tabel rapi seperti spreadsheet**, lalu klik **Save** sebagai *Saved Search* bernama `Errors - Order API`!

## 3. Step 3: Membangun Dashboard Operasional dengan Kibana Lens (Drag-and-Drop!)

Buka **Analytics -> Dashboard -> Create dashboard -> Create visualization (Lens)** dan buat **4 panel wajib produksi** ini:

| Panel Dashboard | Tipe Chart Lens | Konfigurasi Sumbu |
|---|---|---|
| **1. Traffic & Error Timeline** | *Bar stacked / Area* | X-axis: `@timestamp` (Date Histogram), Y-axis: `Count of records`, Breakdown by: `level.keyword` (`INFO` hijau, `WARN` kuning, `ERROR` merah!) |
| **2. HTTP Status Breakdown** | *Donut / Pie* | Slice by: `status` (Top values), Size by: `Count` |
| **3. Latency p95 per Endpoint** | *Line chart* | X-axis: `@timestamp`, Y-axis: `Percentile(latency_ms, 95)`, Breakdown by: `path.keyword` |
| **4. Top 10 Slowest / Failing Endpoints** | *Data Table* | Rows: `path.keyword`, Metrics: `Count`, `Average(latency_ms)`, `Percentile(latency_ms, 95)` |

Klik **Save and return** lalu susun keempat panel tersebut bersama **Saved Search `Errors - Order API`** di bagian bawah dashboard. Nyalakan **Auto-refresh every 10 seconds** di pojok kanan atas!

## 4. Alur Investigasi Insiden 30 Detik di Kibana

```mermaid
flowchart LR
    DASH["1. Dashboard Lens: Terlihat Spike Merah (ERROR) Jam 14:12"] --> ZOOM["2. Drag-Select Rentang Jam 14:10-14:15"]
    ZOOM --> DISC["3. Klik Panel Saved Search -> Dapat request_id: req-7f2a"]
    DISC --> KQL["4. Filter KQL: request_id: req-7f2a -> Lihat Urutan Lengkap Root Cause!"]
```

## 5. Referensi Dokumentasi Resmi

- [Kibana Official Docs - Kibana Query Language (KQL) Syntax](https://www.elastic.co/guide/en/kibana/current/kuery-query.html)
- [Kibana Official Docs - Creating Visualizations with Lens](https://www.elastic.co/guide/en/kibana/current/lens.html)

---

## Tantangan Mini

### Tantangan 1: Kenapa di Kibana Lens Kita Memilih `path.keyword` dan Bukan `path` Saat Membuat Breakdown?
Saat memilih field Breakdown di Lens, kamu melihat dua pilihan: `path` dan `path.keyword`. Apa bedanya dan mengapa `path.keyword` yang wajib dipilih untuk grafik Top Endpoints?

<details>
<summary>Lihat solusi</summary>

`path` bertipe **`text`** yang dipecah menjadi token terpisah (`"api"`, `"v1"`, `"orders"`), sehingga tidak bisa diagregasi sebagai URL utuh! Sedangkan **`path.keyword`** adalah sub-field otomatis bertipe **`keyword`** yang menyimpan string utuh `"/api/v1/orders"`, sehingga Lens dapat mengelompokkan (*group by*) jumlah request dan p95 latensi per endpoint dengan akurat!

</details>

### Tantangan 2: KQL vs Lucene Query Syntax di Discover
Apa perbedaan utama antara **KQL** (default modern Kibana) dan **Lucene** di kotak pencarian Discover?

<details>
<summary>Lihat solusi</summary>

**KQL** dirancang lebih aman, mendukung *autocomplete* field & nilai secara real-time, mendukung *nested field* dengan sintaks bersih, serta tidak punya risiko query Regex berat yang bisa membebani node Elasticsearch (sementara Lucene mendukung sintaks regex `/.../` dan fuzzy `~` tingkat lanjut tetapi lebih rentan salah ketik atau query lambat).

</details>

---

**Bagian sebelumnya:** [Bagian 4 - Logstash & Filebeat Pipeline (Grok & PII Masking)](/blog/elk-dasar-04-logstash-filebeat-pipeline-grok-filter-pii-masking) | **Bagian berikutnya:** [Bagian 6 - Studi Kasus 1: Centralized Logging dari Go Clean Architecture (Gin + `log/slog` JSON -> Filebeat -> ELK)](/blog/elk-dasar-06-studi-kasus-centralized-logging-go-gin-slog-filebeat)
