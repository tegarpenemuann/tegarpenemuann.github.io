---
title: "Pengenalan ELK Stack Zero to Hero: Elasticsearch, Logstash, Kibana, Filebeat, & Perbandingan ELK vs Grafana Loki"
---

# Pengenalan ELK Stack Zero to Hero: Elasticsearch, Logstash, Kibana, Filebeat, & Perbandingan ELK vs Grafana Loki

Saat aplikasi masih 1 server, mencari error cukup lewat `docker logs` atau `grep` di SSH. Namun begitu sistem berkembang menjadi 10 microservice dengan 30 kontainer yang bisa mati dan lahir ulang kapan saja, log lokal langsung hilang bersama kontainer! Di sinilah **[Elastic Stack (ELK Stack)](https://www.elastic.co/elastic-stack)** menjadi standar industri di bank, fintech, e-commerce, hingga perusahaan enterprise.

Di seri **8 bagian step-by-step** ini, kita akan belajar **ELK Stack 8.x** dari dasar konsep, setup lengkap di **Docker Compose**, bedah **Elasticsearch (Inverted Index, Mapping, Query DSL)**, pipeline **Filebeat + Logstash (Grok & PII Masking)**, **Kibana KQL & Lens Dashboard**, 2 studi kasus nyata di **Go Clean Architecture** (**Centralized Logging** + **Search Engine E-Commerce**), hingga **ILM & tuning produksi**!

## 1. Mengenal 4 Komponen Utama ELK Stack (Elastic Stack)

| Komponen | Peran Utama | Analogi Sederhana |
|---|---|---|
| **Filebeat (Beats)** | Agen super ringan (~30 MB RAM) di tiap server/node untuk membaca file log / stdout Docker lalu mengirimnya secara aman (*backpressure-aware*). | Kurir penjemput log di tiap pintu |
| **Logstash** | Mesin pemroses pipeline data (**Input -> Filter -> Output**): mem-parsing teks mentah (*Grok*), mengubah format JSON, menghapus/menyamarkan data sensitif (PII), & memperkaya log (*GeoIP*). | Pabrik penyortir & pembersih log |
| **Elasticsearch** | Mesin pencari & analitik terdistribusi berbasis **Apache Lucene** (*Inverted Index*). Menyimpan jutaan dokumen JSON agar bisa dicari dalam hitungan milidetik! | Gudang indeks super cepat |
| **Kibana** | Antarmuka web visual untuk mencari log (**Discover / KQL**), membuat grafik (**Lens Dashboard**), menguji API (**Dev Tools**), dan memasang **Alerting**. | Ruang kendali & layar monitor |

## 2. Alur Arsitektur End-to-End ELK Stack

```mermaid
flowchart LR
    APP["Go / Java / Nginx Apps (JSON Logs)"] --> FB["1. Filebeat (Lightweight Shipper)"]
    FB -->|"TCP :5044 (Beats Protocol)"| LS["2. Logstash (Parse, Grok, PII Masking)"]
    LS -->|"HTTP :9200 (Bulk API)"| ES[("3. Elasticsearch (Inverted Index & Shards)")]
    ES <-->|"Query DSL & KQL"| KIB["4. Kibana UI (:5601 Discover & Lens)"]
```

> **Catatan Arsitektur Modern:** Di arsitektur tertentu, jika log aplikasimu sudah 100% berformat JSON bersih dan tidak butuh transformasi kompleks, Filebeat juga bisa mengirim langsung ke **Elasticsearch Ingest Pipeline** tanpa Logstash untuk menghemat RAM! Namun Logstash tetap unggul saat harus menggabungkan banyak sumber (Kafka, JDBC, Syslog, Beats) dengan filter kompleks.

## 3. Kapan Pilih ELK Stack vs Grafana Loki?

Karena kita juga sudah membahas **Grafana Loki** di seri OpenTelemetry, penting sekali memahami perbandingan objektif keduanya saat ditanya di *system design interview*:

| Aspek | **ELK Stack (Elasticsearch)** | **Grafana Loki** |
|---|---|---|
| **Cara Indexing** | Meng-index **seluruh teks isi log** (*full-text inverted index*) | Hanya meng-index **metadata/label** (`service_name`, `level`); isi log dikompresi sebagai chunk |
| **Kecepatan Cari Kata Acak** | **Sangat cepat (milidetik)** bahkan mencari substring bebas di miliaran baris | Lebih lambat jika harus *full-scan* kata acak di rentang waktu panjang |
| **Konsumsi RAM & Disk** | Lebih tinggi (JVM Heap + ukuran index ~1-1,5x data mentah) | **Sangat hemat** (storage objek S3/GCS murah, RAM kecil) |
| **Kegunaan Ganda** | **Logging + SIEM Security + Search Engine Produk E-Commerce!** | Fokus khusus Logging & korelasi di ekosistem Grafana |

## 4. Dua Peran Besar ELK Stack di Dunia Kerja

1. **Centralized Logging & Audit (Bagian 4-6):** Mengumpulkan log seluruh microservice ke satu tempat agar insiden `500 Internal Server Error` ditemukan dalam 10 detik lewat `request_id` / `trace_id`.
2. **Full-Text Search Engine Aplikasi (Bagian 7):** Memakai Elasticsearch langsung dari backend Go untuk fitur **pencarian produk dengan typo-tolerance (Fuzzy Search), Autocomplete cepat, dan filter harga/kategori (Aggregations)** yang jauh lebih gesit daripada `SELECT ... LIKE '%kata%'` di SQL!

## 5. Referensi Dokumentasi Resmi

- [Elastic Official Documentation - What Is the Elastic Stack?](https://www.elastic.co/guide/index.html)
- [Elasticsearch Architecture & Concepts Guide](https://www.elastic.co/guide/en/elasticsearch/reference/current/index.html)

---

## Tantangan Mini

### Tantangan 1: Kenapa Kita Memasang Filebeat di Server Aplikasi dan Bukan Logstash Langsung di Setiap Server?
Secara teknis Logstash bisa membaca file log lokal langsung. Mengapa di produksi kita tetap memasang **Filebeat** di tiap server aplikasi lalu meneruskannya ke 1-2 instance **Logstash** terpusat?

<details>
<summary>Lihat solusi</summary>

Logstash berjalan di atas **JVM** dan butuh RAM minimal **512 MB sampai 2 GB** per instance! Menaruh Logstash di 50 server aplikasi akan menghabiskan puluhan GB RAM hanya untuk baca log. Sebaliknya, **Filebeat** ditulis dengan **Go** (native binary super ringan ~20-50 MB RAM), sehingga sangat aman dipasang di setiap server/node Kubernetes sementara Logstash terpusat khusus menangani parsing berat!

</details>

### Tantangan 2: Kapan Kamu Sebaiknya Memilih ELK Stack Dibanding Loki?
Sebuah tim fintech perlu melakukan pencarian bebas (*ad-hoc full-text search*) terhadap nomor transaksi, pesan error vendor bank, dan audit keamanan selama 90 hari dalam waktu kurang dari 1 detik, sekaligus butuh search engine untuk katalog produk. Mana yang lebih tepat: ELK Stack atau Loki?

<details>
<summary>Lihat solusi</summary>

**ELK Stack (Elasticsearch)!** Karena kebutuhan pencarian teks bebas super cepat lintas 90 hari sangat diuntungkan oleh *full-text Inverted Index* milik Elasticsearch, ditambah Elasticsearch bisa sekaligus menjalankan peran **Search Engine produk** (Autocomplete & Fuzzy Search) yang memang tidak dimiliki oleh Loki.

</details>

---

**Bagian berikutnya:** [Bagian 2 - Setup ELK Stack 8.x di Docker Compose: Elasticsearch, Logstash, Kibana, & Filebeat](/blog/elk-dasar-02-setup-docker-compose-elasticsearch-logstash-kibana-filebeat)
