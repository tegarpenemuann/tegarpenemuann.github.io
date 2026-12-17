---
title: "Logstash & Filebeat Pipeline: Grok Parsing, JSON Filter, Mutate, & Masking Data Sensitif (PII)"
---

# Logstash & Filebeat Pipeline: Grok Parsing, JSON Filter, Mutate, & Masking Data Sensitif (PII)

Di produksi, log yang masuk ke sistem tidak selalu bersih: ada log **JSON** dari microservice Go, ada log **teks mentah** dari Nginx/Apache, dan kadang ada developer yang tidak sengaja mencetak `email`, `authorization` token, atau `password` ke dalam log!

Di bagian ini kita membangun **Logstash Pipeline kelas produksi** lengkap dengan **Grok Parser**, **Konversi Tipe Data**, **Masking PII (Redaksi Data Sensitif)**, serta **Routing Index** per jenis log!

## 1. Anatomi 3 Tahap Logstash Pipeline

```mermaid
flowchart LR
    IN["1. INPUT (Beats :5044 / TCP / Kafka)"] --> F1["2a. FILTER: Parse JSON / Grok Nginx"]
    F1 --> F2["2b. FILTER: Mutate Tipe Data (int, float) & Timestamp"]
    F2 --> F3["2c. FILTER: Masking PII (Password, Bearer Token, Email)"]
    F3 --> OUT["3. OUTPUT: Routing ke Index Elasticsearch / Dead Letter"]
```

## 2. Step 1: Menambahkan Tag Jenis Log di Filebeat (`deploy/filebeat/filebeat.yml`)

Agar Logstash tahu mana log JSON dari Go dan mana log teks dari Nginx, beri field `log_type` pada masing-masing input `filestream` di `deploy/filebeat/filebeat.yml`:

```yaml
filebeat.inputs:
  - type: filestream
    id: go-app-logs
    enabled: true
    paths:
      - /var/log/apps/go-*.log
    fields:
      log_type: "go_json"
    fields_under_root: true

  - type: filestream
    id: nginx-access-logs
    enabled: true
    paths:
      - /var/log/apps/nginx-*.log
    fields:
      log_type: "nginx_access"
    fields_under_root: true

output.logstash:
  hosts: ["logstash:5044"]
```

## 3. Step 2: Pipeline Logstash Lengkap (`deploy/logstash/pipeline/logstash.conf`)

Perhatikan 4 kemampuan penting di dalam blok `filter {}` berikut:
1. **`json` filter** untuk log aplikasi Go + **`date` filter** agar `@timestamp` Kibana memakai waktu persis kejadian aplikasi (bukan waktu saat Logstash membacanya!).
2. **`grok` filter** untuk membedah log teks Nginx seperti `10.0.0.5 - GET /api/v1/orders 200 18ms` menjadi field terpisah (`client_ip`, `http_method`, `http_path`, `http_status`, `latency_ms`).
3. **`mutate.convert`** agar `http_status` dan `latency_ms` tersimpan sebagai **angka (`integer`/`float`)** sehingga di Kibana kamu bisa membuat grafik rata-rata & p95 latensi!
4. **`mutate.gsub` (PII Masking)** untuk otomatis menyamarkan `Bearer <token>`, `password`, dan alamat email sebelum pernah menyentuh disk Elasticsearch!

```ruby
input {
  beats {
    port => 5044
  }
}

filter {
  # 1. Parsing log JSON dari aplikasi Go
  if [log_type] == "go_json" {
    json {
      source => "message"
      skip_on_invalid_json => true
    }

    # Sinkronkan @timestamp Kibana dengan field "time" dari Go slog
    if [time] {
      date {
        match => ["time", "ISO8601"]
        target => "@timestamp"
      }
    }
  }

  # 2. Parsing log teks mentah Nginx memakai Grok
  if [log_type] == "nginx_access" {
    grok {
      match => {
        "message" => "%{IPORHOST:client_ip} - %{WORD:http_method} %{URIPATHPARAM:http_path} %{NUMBER:http_status:int} %{NUMBER:latency_ms:float}ms"
      }
    }
  }

  # 3. Pastikan tipe numerik konsisten & rapikan field sampah
  mutate {
    convert => {
      "status"     => "integer"
      "latency_ms" => "float"
    }
    # Masking PII / Secret sebelum masuk Elasticsearch!
    gsub => [
      "message", "(?i)(Bearer\s+)[A-Za-z0-9\-\._~\+\/]+=*", "\1[REDACTED]",
      "message", "(?i)(password[\"']?\s*[:=]\s*[\"']?)[^\"',\s\}]+", "\1[REDACTED]",
      "message", "([a-zA-Z0-9._%+-])[a-zA-Z0-9._%+-]*(@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})", "\1***\2"
    ]
    remove_field => ["agent", "ecs", "input", "log"]
  }
}

output {
  # Routing ke index terpisah berdasarkan log_type
  if [log_type] == "nginx_access" {
    elasticsearch {
      hosts => ["http://elasticsearch:9200"]
      index => "nginx-logs-%{+YYYY.MM.dd}"
    }
  } else {
    elasticsearch {
      hosts => ["http://elasticsearch:9200"]
      index => "go-app-logs-%{+YYYY.MM.dd}"
    }
  }
}
```

## 4. Step 3: Uji Langsung Grok & PII Masking di Lokal!

Restart Filebeat & Logstash agar konfigurasi baru aktif:

```bash
docker compose restart logstash filebeat
```

Kirim 2 baris uji (1 log Nginx + 1 log Go yang sengaja memuat Bearer token & email):

```bash
echo '192.168.1.25 - POST /api/v1/orders 500 1420.5ms' >> logs/nginx-access.log
echo '{"time":"2026-12-17T09:00:00Z","level":"ERROR","service":"order-api","msg":"auth failed Bearer eyJhbGciOi.secret123 for alice@example.com","status":401,"latency_ms":12}' >> logs/go-order.log
```

Cek hasil bersihnya di Elasticsearch (perhatikan token & email otomatis berubah jadi `[REDACTED]` dan `a***@example.com`!):

```bash
curl "http://localhost:9200/nginx-logs-*/_search?pretty"
curl "http://localhost:9200/go-app-logs-*/_search?pretty"
```

## 5. Referensi Dokumentasi Resmi

- [Logstash Official Docs - Filter Plugins (`grok`, `json`, `date`, `mutate`)](https://www.elastic.co/guide/en/logstash/current/filter-plugins.html)
- [Kibana Grok Debugger Tool](https://www.elastic.co/guide/en/kibana/current/xpack-grokdebugger.html)

---

## Tantangan Mini

### Tantangan 1: Kenapa Filter `date` Penting Saat Log Dikirim dari Buffer / Antrean?
Misal jaringan ke Logstash terputus selama 10 menit sehingga Filebeat menunda pengiriman log dari jam `09:00` baru masuk ke Logstash jam `09:10`. Apa bedanya di grafik Kibana jika kamu memakai filter `date` dibanding membiarkan `@timestamp` default Logstash?

<details>
<summary>Lihat solusi</summary>

Tanpa filter `date`, `@timestamp` akan mencatat jam **`09:10`** (waktu Logstash menerima log!), sehingga seluruh lonjakan error insiden jam `09:00` muncul di jam yang salah pada timeline Kibana dan tidak sinkron dengan grafik metrik server! Dengan filter `date`, `@timestamp` mencerminkan waktu asli kejadian aplikasi (`09:00`).

</details>

### Tantangan 2: Menguji Pola Grok Tanpa Restart Logstash Berkali-kali
Di mana kamu bisa menguji pola Grok secara instan sebelum memasukkannya ke `logstash.conf`?

<details>
<summary>Lihat solusi</summary>

Buka **Kibana (`http://localhost:5601`) -> Management -> Dev Tools -> tab Grok Debugger**! Cukup tempel 1 baris contoh log mentah dan pola Grok kamu, lalu klik **Simulate** untuk langsung melihat hasil JSON ter-parse tanpa perlu restart kontainer Logstash!

</details>

---

**Bagian sebelumnya:** [Bagian 3 - Fondasi Elasticsearch & Query DSL](/blog/elk-dasar-03-fondasi-elasticsearch-inverted-index-mapping-query-dsl) | **Bagian berikutnya:** [Bagian 5 - Kibana Mastery: Data Views, KQL, Lens Dashboard, & Alerting](/blog/elk-dasar-05-kibana-mastery-data-views-kql-lens-dashboard)
