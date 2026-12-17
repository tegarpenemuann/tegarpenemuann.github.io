---
title: "ELK Stack di Produksi: ILM (Hot/Warm/Delete), Anti Mapping Explosion, JVM Heap Tuning, & Security TLS/RBAC"
---

# ELK Stack di Produksi: ILM (Hot/Warm/Delete), Anti Mapping Explosion, JVM Heap Tuning, & Security TLS/RBAC

Menjalankan ELK di laptop itu mudah; menjaganya tetap cepat dan tidak mati karena **disk penuh 100%**, **OutOfMemory**, atau **Mapping Explosion** di produksi adalah keterampilan yang membedakan developer junior dan senior!

Di bagian penutup ini kita membahas **5 praktik wajib produksi ELK Stack** yang paling sering menyelamatkan cluster nyata.

## 1. ILM (Index Lifecycle Management): Otomatis Rotasi & Hapus Log Lama!

Tanpa **ILM**, index harian `go-app-logs-*` akan terus bertumbuh hingga disk penuh (`flood_stage` 95%) dan Elasticsearch otomatis mengunci seluruh index menjadi **read-only (`429 / 403`)**!

Dengan **ILM Policy** + **Data Stream**, Elasticsearch otomatis mengelola siklus hidup log:
1. **Hot Phase:** Menerima penulisan aktif; otomatis *rollover* membuat index baru saat ukuran mencapai **30 GB** atau umur **7 hari**.
2. **Warm Phase (opsional):** Setelah 7 hari, index dikompresi (`force_merge` & `shrink`) ke disk lebih murah.
3. **Delete Phase:** Setelah **30 hari**, index otomatis dihapus tanpa campur tangan manusia!

Jalankan di Kibana Dev Tools:

```http
PUT /_ilm/policy/app-logs-30d-policy
{
  "policy": {
    "phases": {
      "hot": {
        "actions": {
          "rollover": {
            "max_primary_shard_size": "30gb",
            "max_age": "7d"
          }
        }
      },
      "delete": {
        "min_age": "30d",
        "actions": {
          "delete": {}
        }
      }
    }
  }
}
```

Lalu tautkan ILM policy tersebut lewat **Index Template** agar setiap index baru `go-app-logs-*` otomatis memakainya:

```http
PUT /_index_template/go-app-logs-template
{
  "index_patterns": ["go-app-logs-*"],
  "template": {
    "settings": {
      "number_of_shards": 1,
      "number_of_replicas": 1,
      "index.lifecycle.name": "app-logs-30d-policy"
    },
    "mappings": {
      "properties": {
        "service":    { "type": "keyword" },
        "level":      { "type": "keyword" },
        "request_id": { "type": "keyword" },
        "path":       { "type": "keyword" },
        "status":     { "type": "integer" },
        "latency_ms": { "type": "float" },
        "msg":        { "type": "text" }
      }
    }
  }
}
```

## 2. Bahaya Mapping Explosion & Tipe `flattened`!

Secara default, Elasticsearch membatasi **maksimal 1.000 field** per index (`index.mapping.total_fields.limit`). Jika ada developer yang mencatat map dinamis dengan kunci acak seperti `payload.user_98213`, `payload.user_98214`, ..., index langsung meledak (**Mapping Explosion**) dan menolak semua log baru!

**2 Solusi Produksi:**
1. Set tipe field **`flattened`** untuk kolom metadata/payload JSON bebas (seluruh sub-key disimpan sebagai 1 field tunggal saja, tetap bisa dicari!):
   ```json
   "extra_payload": { "type": "flattened" }
   ```
2. Atau set `"dynamic": "strict"` / `"enabled": false` pada objek mentah agar tidak pernah menciptakan ribuan field baru tak terkontrol!

## 3. Aturan Emas JVM Heap & Sizing Shard

- **JVM Heap (`-Xms` = `-Xmx`):** Atur tepat **50% dari RAM server**, dan **JANGAN PERNAH melebihi 31 GB** (di atas ~32 GB JVM kehilangan optimasi *Compressed OOPs* sehingga performa justru anjlok!). Sisa 50% RAM wajib dibiarkan bebas untuk **OS Filesystem Cache** milik Apache Lucene!
- **Ukuran Ideal per Shard:** Targetkan **10 GB sampai 50 GB per shard**. Jangan membuat 100 index kecil berisi 5 MB per hari dengan 5 shard masing-masing (*Oversharding* menghabiskan RAM cluster state!).

## 4. Menyalakan Keamanan Produksi (TLS + RBAC + API Keys)

Di Bagian 2 kita memakai `xpack.security.enabled=false` khusus laptop. Di staging & produksi, **WAJIB**:
1. Aktifkan **`xpack.security.enabled=true`** + enkripsi **TLS HTTPS** untuk HTTP (`:9200`) maupun komunikasi antar-node (`:9300`).
2. Gunakan **API Key ber-izin minimal (*least privilege*)** untuk Logstash/Filebeat/Go API (hanya boleh `write` ke `go-app-logs-*`, bukan akun superuser `elastic`!).
3. Jangan pernah ekspos port `9200` atau `5044` langsung ke internet publik: taruh di private VPC/subnet dan lindungi Kibana (`:5601`) di balik SSO/VPN!

## 5. Checklist Produksi ELK Stack

- **ILM Policy Aktif:** Semua index log memiliki `max_primary_shard_size` + retensi `delete` otomatis (`30d`/`90d`).
- **Explicit Index Template:** Field kritis (`service`, `level`, `request_id`, `status`, `latency_ms`) punya tipe data eksplisit; payload bebas memakai `flattened`.
- **PII Redacted:** Logstash `mutate.gsub` menyamarkan `Bearer` token, password, & email sensitif sebelum masuk Elasticsearch.
- **Resource Terukur:** Heap `-Xms == -Xmx <= 50% RAM` (maks 31 GB), `vm.max_map_count >= 262144`, dan minimal 3 node di produksi (mencegah *split-brain*!).
- **Security Ketat:** `xpack.security.enabled=true`, TLS aktif, autentikasi API Key per service, dan snapshot backup otomatis ke S3/GCS untuk index search engine (`catalog_products`).

## 6. Referensi Dokumentasi Resmi

- [Elasticsearch Official Docs - Index Lifecycle Management (ILM)](https://www.elastic.co/guide/en/elasticsearch/reference/current/index-lifecycle-management.html)
- [Elasticsearch Official Docs - `flattened` Field Type & Mapping Limits](https://www.elastic.co/guide/en/elasticsearch/reference/current/flattened.html)
- [Elasticsearch Official Docs - Setting JVM Heap Size & Security](https://www.elastic.co/guide/en/elasticsearch/reference/current/important-settings.html#heap-size-settings)

---

## Tantangan Mini

### Tantangan 1: Kenapa Tidak Boleh Memberi 90% RAM Server ke JVM Heap Elasticsearch?
Server punya 32 GB RAM. Seorang admin mengatur `ES_JAVA_OPTS=-Xms28g -Xmx28g` berharap Elasticsearch makin kencang, tetapi query pencarian malah melambat drastis! Mengapa?

<details>
<summary>Lihat solusi</summary>

Elasticsearch bertumpu pada **Apache Lucene**, yang mengandalkan **OS Filesystem Page Cache** (di luar JVM!) untuk menyimpan segmen file Inverted Index di RAM. Jika 28 GB dari 32 GB RAM dikunci oleh JVM Heap, OS hanya menyisakan ~4 GB untuk filesystem cache sehingga Lucene terpaksa membaca disk SSD/HDD berulang kali dan *Garbage Collection pause* JVM menjadi jauh lebih lama! Aturan emasnya: maksimal **50% RAM** (16 GB untuk server 32 GB) dan tidak melebihi ~31 GB.

</details>

### Tantangan 2: Mengapa `read_only_allow_delete` Muncul Saat Disk Mencapai 95%?
Cluster tiba-tiba menolak semua penulisan log baru dengan error `FORBIDDEN/12/index read-only / allow delete (api)`. Apa penyebabnya dan langkah pemulihannya?

<details>
<summary>Lihat solusi</summary>

Disk node mencapai ambang **flood stage watermark (95%)** sehingga Elasticsearch otomatis memblokir penulisan agar disk tidak korup 100%! Langkah pemulihan:
1. Hapus index log lama yang tidak terpakai (atau perbesar disk) hingga ruang kosong > 15%.
2. Lepas kunci read-only via Dev Tools:
   ```http
   PUT /_all/_settings
   { "index.blocks.read_only_allow_delete": null }
   ```
3. Pasang **ILM Policy** agar kejadian ini tidak pernah terulang lagi!

</details>

---

**Bagian sebelumnya:** [Bagian 7 - Studi Kasus Search Engine E-Commerce di Go (`go-elasticsearch/v8`)](/blog/elk-dasar-07-studi-kasus-search-engine-ecommerce-go-elasticsearch-v8)

**Selamat!** Kamu sekarang sudah menguasai **ELK Stack 8.x (Elasticsearch, Logstash, Kibana, & Filebeat)** dari dasar sampai studi kasus **Centralized Logging + Search Engine di Go** dan siap produksi!
