---
title: "Fondasi Elasticsearch: Inverted Index, Shards, Explicit Mapping (text vs keyword), Analyzer, & Query DSL"
---

# Fondasi Elasticsearch: Inverted Index, Shards, Explicit Mapping (`text` vs `keyword`), Analyzer, & Query DSL

Kenapa mencari 1 kata di 50 juta dokumen pada Elasticsearch hanya butuh **8 milidetik**, sedangkan `SELECT * FROM logs WHERE message LIKE '%timeout%'` di PostgreSQL/MySQL bisa memakan waktu puluhan detik?

Jawabannya ada pada **Inverted Index**, **Analyzer**, dan **Mapping**! Buka **Kibana -> Dev Tools (`http://localhost:5601/app/dev_tools/console`)** dan praktekkan seluruh perintah REST API di bawah ini secara langsung!

## 1. Kamus Istilah Elasticsearch vs SQL

| Konsep SQL (PostgreSQL) | Konsep **Elasticsearch** | Penjelasan |
|---|---|---|
| Table | **Index** (atau Data Stream) | Kumpulan dokumen sejenis (misal `products` atau `app-logs-2026.12.17`) |
| Row | **Document** | 1 objek JSON lengkap dengan `_id` unik |
| Column & Schema | **Field & Mapping** | Tipe data tiap field (`text`, `keyword`, `long`, `date`, `boolean`) |
| Partition | **Primary Shard** | Pecahan fisik index Lucene agar bisa diskalakan paralel ke banyak node |
| Read Replica | **Replica Shard** | Salinan shard untuk High Availability & mempercepat read paralel |

## 2. Rahasia Kecepatan: Cara Kerja Inverted Index & Analyzer

Bayangkan kita menyimpan 2 dokumen:
- Doc 1: `"Kopi Arabika Gayo Premium"`
- Doc 2: `"Kopi Robusta Lampung"`

Saat dokumen masuk, **Analyzer** memecah kalimat menjadi token kecil (*lowercase* + buang tanda baca), lalu menyimpannya ke **Inverted Index** (persis seperti halaman indeks di belakang buku teks!):

| Token (Kata) | Muncul di Dokumen |
|---|---|
| `arabika` | `[Doc 1]` |
| `gayo` | `[Doc 1]` |
| `kopi` | `[Doc 1, Doc 2]` |
| `lampung` | `[Doc 2]` |
| `premium` | `[Doc 1]` |
| `robusta` | `[Doc 2]` |

Saat user mencari `"kopi gayo"`, Elasticsearch **tidak memindai semua baris**! Ia langsung melompat ke kunci `kopi` dan `gayo` dalam $O(1)$ lookup lalu mengambil irisannya (`Doc 1`)!

## 3. Perbedaan Paling Penting untuk Pemula: `text` vs `keyword`!

Kesalahan #1 pemula Elasticsearch adalah menyamakan tipe `text` dan `keyword`:
- **`text`**: Dianalisis (*tokenized* & *lowercased*) -> **WAJIB untuk Full-Text Search** (judul produk, deskripsi, pesan log error). **TIDAK BISA** dipakai langsung untuk sorting atau agregasi (`GROUP BY`)!
- **`keyword`**: Disimpan utuh persis apa adanya tanpa dipecah -> **WAJIB untuk Exact Match Filter, Sorting, & Aggregations** (`status: "PAID"`, `service: "order-api"`, `sku: "SKU-001"`).

## 4. Step-by-Step Praktek di Kibana Dev Tools

### Step 1: Buat Index `products` dengan Explicit Mapping

```http
PUT /products
{
  "settings": {
    "number_of_shards": 1,
    "number_of_replicas": 0
  },
  "mappings": {
    "properties": {
      "sku":         { "type": "keyword" },
      "name":        {
        "type": "text",
        "fields": { "raw": { "type": "keyword" } }
      },
      "category":    { "type": "keyword" },
      "price":       { "type": "long" },
      "in_stock":    { "type": "boolean" },
      "created_at":  { "type": "date" }
    }
  }
}
```

### Step 2: Masukkan Data Sekaligus via Bulk API (`_bulk`)

```http
POST /products/_bulk
{ "index": { "_id": "1" } }
{ "sku": "KOP-001", "name": "Kopi Arabika Gayo 250g", "category": "coffee", "price": 85000, "in_stock": true, "created_at": "2026-12-17T08:00:00Z" }
{ "index": { "_id": "2" } }
{ "sku": "KOP-002", "name": "Kopi Robusta Lampung 500g", "category": "coffee", "price": 62000, "in_stock": true, "created_at": "2026-12-17T08:10:00Z" }
{ "index": { "_id": "3" } }
{ "sku": "TEH-001", "name": "Teh Hijau Matcha Premium", "category": "tea", "price": 95000, "in_stock": false, "created_at": "2026-12-17T08:20:00Z" }
```

### Step 3: Kuasai `bool` Query (`must` vs `filter`!)

Di Query DSL Elasticsearch, pahami perbedaan emas antara **`must`** (menghitung skor relevansi `_score`, cocok untuk `match` full-text) dan **`filter`** (**TIDAK menghitung skor & otomatis di-cache di RAM!**, wajib untuk `term`, `range`, dan `boolean`!):

```http
GET /products/_search
{
  "query": {
    "bool": {
      "must": [
        { "match": { "name": "kopi arabika" } }
      ],
      "filter": [
        { "term":  { "category": "coffee" } },
        { "term":  { "in_stock": true } },
        { "range": { "price": { "gte": 50000, "lte": 100000 } } }
      ]
    }
  },
  "sort": [
    { "_score": "desc" },
    { "price": "asc" }
  ]
}
```

## 5. Referensi Dokumentasi Resmi

- [Elasticsearch Official Docs - Mapping & Field Data Types (`text` vs `keyword`)](https://www.elastic.co/guide/en/elasticsearch/reference/current/mapping-types.html)
- [Elasticsearch Official Docs - Query DSL (`bool`, `match`, `term`, `range`)](https://www.elastic.co/guide/en/elasticsearch/reference/current/query-dsl-bool-query.html)

---

## Tantangan Mini

### Tantangan 1: Kenapa `term` Query Gagal Menemukan `"Kopi Arabika"` pada Field Bertipe `text`?
Kamu menjalankan `{ "term": { "name": "Kopi Arabika" } }` pada field `name` bertipe `text`, dan hasilnya 0 dokumen padahal dokumennya jelas ada! Mengapa?

<details>
<summary>Lihat solusi</summary>

Field `name` bertipe `text` telah dipecah oleh standard analyzer menjadi token lowercase terpisah (`"kopi"` dan `"arabika"`), sehingga tidak ada token utuh `"Kopi Arabika"` di Inverted Index! Sedangkan query `term` mencari kecocokan persis tanpa analisis. Gunakan **`match`** untuk field `text`, atau gunakan **`term`** pada sub-field **`name.raw`** yang bertipe `keyword`!

</details>

### Tantangan 2: Kapan Harus Menaruh Klausa di `filter` Alih-alih `must`?
Jika kamu mencari log error dengan `service: "order-api"` dan rentang waktu 24 jam terakhir, mana yang jauh lebih cepat: menaruh keduanya di `bool.must` atau `bool.filter`?

<details>
<summary>Lihat solusi</summary>

Taruh di **`bool.filter`**! Karena kita hanya butuh jawaban Ya/Tidak (*cocok atau tidak*) tanpa perlu menghitung skor relevansi BM25 (`_score`), klausa di dalam `filter` melewati perhitungan skor DAN hasilnya **otomatis disimpan di Elasticsearch Filter Cache** sehingga query berulang menjadi jauh lebih cepat!

</details>

---

**Bagian sebelumnya:** [Bagian 2 - Setup ELK Stack 8.x di Docker Compose](/blog/elk-dasar-02-setup-docker-compose-elasticsearch-logstash-kibana-filebeat) | **Bagian berikutnya:** [Bagian 4 - Logstash & Filebeat Pipeline: Grok Parsing, JSON Filter, Mutate, & Masking PII](/blog/elk-dasar-04-logstash-filebeat-pipeline-grok-filter-pii-masking)
