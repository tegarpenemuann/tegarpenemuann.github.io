---
title: "Setup ELK Stack 8.x di Docker Compose: Elasticsearch, Logstash, Kibana, & Filebeat Siap Pakai"
---

# Setup ELK Stack 8.x di Docker Compose: Elasticsearch, Logstash, Kibana, & Filebeat Siap Pakai

Banyak pemula langsung menyerah belajar ELK Stack 8.x di jam pertama karena terhadang error `xpack.security` SSL/TLS, `vm.max_map_count`, atau RAM laptop habis dimakan JVM!

Di bagian ini kita menyiapkan **stack ELK 8.x lokal yang ringan, stabil, dan langsung jalan** di **Docker Compose** (total RAM terkontrol ~2 GB, tanpa ribet generate sertifikat SSL dulu untuk belajar lokal) lengkap dengan **Kibana Dev Tools (`:5601`)**!

## 1. Step 0: Cek Environment & Buat Struktur Folder Proyek

Pastikan Docker Compose v2+ sudah siap (minimal alokasikan **4 GB RAM** di Docker Desktop):

```bash
docker --version
docker compose version
```

Buat folder kerja `elk-go-lab/` beserta seluruh subfolder konfigurasinya sekaligus:

```bash
# macOS / Linux / Git Bash
mkdir -p elk-go-lab/{deploy/{logstash/pipeline,filebeat},logs}
cd elk-go-lab
```

```powershell
# Windows PowerShell
New-Item -ItemType Directory -Force -Path `
  elk-go-lab\deploy\logstash\pipeline, `
  elk-go-lab\deploy\filebeat, `
  elk-go-lab\logs
Set-Location elk-go-lab
```

Target struktur folder yang akan kita isi di bagian ini:

```text
elk-go-lab/
├── docker-compose.yml
├── logs/                                     # Folder log bersama aplikasi -> Filebeat
└── deploy/
    ├── logstash/
    │   └── pipeline/
    │       └── logstash.conf                 # Pipeline Input -> Filter -> Output
    └── filebeat/
        └── filebeat.yml                      # Config Filebeat membaca folder logs/
```

## 2. Step 1: Buat Pipeline Awal Logstash (`deploy/logstash/pipeline/logstash.conf`)

```ruby
input {
  beats {
    port => 5044
  }
}

filter {
  # Jika pesan log berformat JSON (dari Go slog), otomatis pecah jadi field terstruktur!
  if [message] =~ /^\{.*\}$/ {
    json {
      source => "message"
      target => "app"
      skip_on_invalid_json => true
    }
  }
}

output {
  elasticsearch {
    hosts => ["http://elasticsearch:9200"]
    index => "app-logs-%{+YYYY.MM.dd}"
  }
}
```

## 3. Step 2: Buat Konfigurasi Filebeat (`deploy/filebeat/filebeat.yml`)

```yaml
filebeat.inputs:
  - type: filestream
    id: app-json-logs
    enabled: true
    paths:
      - /var/log/apps/*.log

output.logstash:
  hosts: ["logstash:5044"]
```

## 4. Step 3: Buat `docker-compose.yml` (ELK 8.15 Ringan & Terkontrol!)

Perhatikan 3 setting penyelamat di bawah ini:
- `discovery.type=single-node`: menjalankan 1 node Elasticsearch tanpa menunggu quorum cluster.
- `xpack.security.enabled=false`: khusus **belajar lokal** agar kamu langsung bisa memanggil `http://localhost:9200` dan membuka Kibana tanpa token enrollment (di Bagian 8 kita bahas cara menyalakan TLS & RBAC untuk produksi!).
- `ES_JAVA_OPTS=-Xms512m -Xmx512m` & `LS_JAVA_OPTS=-Xms256m -Xmx256m`: membatasi memori JVM agar laptop tidak *hang*!

```yaml
services:
  elasticsearch:
    image: docker.elastic.co/elasticsearch/elasticsearch:8.15.3
    container_name: elk-elasticsearch
    environment:
      - discovery.type=single-node
      - xpack.security.enabled=false
      - ES_JAVA_OPTS=-Xms512m -Xmx512m
    ulimits:
      memlock:
        soft: -1
        hard: -1
    ports:
      - "9200:9200"
    healthcheck:
      test: ["CMD-SHELL", "curl -fsS http://localhost:9200/_cluster/health || exit 1"]
      interval: 10s
      timeout: 5s
      retries: 15
    volumes:
      - es_data:/usr/share/elasticsearch/data

  logstash:
    image: docker.elastic.co/logstash/logstash:8.15.3
    container_name: elk-logstash
    environment:
      - LS_JAVA_OPTS=-Xms256m -Xmx256m
      - XPACK_MONITORING_ENABLED=false
    volumes:
      - ./deploy/logstash/pipeline/logstash.conf:/usr/share/logstash/pipeline/logstash.conf:ro
    ports:
      - "5044:5044"
    depends_on:
      elasticsearch:
        condition: service_healthy

  kibana:
    image: docker.elastic.co/kibana/kibana:8.15.3
    container_name: elk-kibana
    environment:
      - ELASTICSEARCH_HOSTS=http://elasticsearch:9200
    ports:
      - "5601:5601"
    depends_on:
      elasticsearch:
        condition: service_healthy

  filebeat:
    image: docker.elastic.co/beats/filebeat:8.15.3
    container_name: elk-filebeat
    user: root
    volumes:
      - ./deploy/filebeat/filebeat.yml:/usr/share/filebeat/filebeat.yml:ro
      - ./logs:/var/log/apps:ro
    command: ["--strict.perms=false"]
    depends_on:
      - logstash

volumes:
  es_data:
```

## 5. Step 4: Jalankan Stack & Verifikasi Seluruh Layanan!

```bash
docker compose up -d
docker compose ps
```

Tunggu sekitar 30-45 detik hingga `elasticsearch` sehat, lalu verifikasi:

```bash
# 1. Cek Elasticsearch REST API (:9200)
curl http://localhost:9200

# 2. Cek kesehatan cluster (status "green" atau "yellow" di single-node itu normal!)
curl http://localhost:9200/_cluster/health?pretty
```

Sekarang uji pipeline **Filebeat -> Logstash -> Elasticsearch** secara langsung dengan menulis 1 baris JSON ke `logs/app.log`:

```bash
echo '{"level":"INFO","msg":"hello elk stack","service":"order-api","latency_ms":24}' >> logs/app.log
```

Tunggu 3 detik, lalu cek apakah dokumen sudah masuk ke Elasticsearch:

```bash
curl "http://localhost:9200/app-logs-*/_search?pretty"
```

Terakhir, buka **Kibana UI** di **`http://localhost:5601`** -> menu kiri bawah **Management -> Dev Tools**! Kamu sekarang punya *interactive console* untuk mempraktekkan seluruh perintah Elasticsearch di Bagian 3!

## 6. Referensi Dokumentasi Resmi

- [Elastic Official Docs - Install Elasticsearch with Docker](https://www.elastic.co/guide/en/elasticsearch/reference/current/docker.html)
- [Elastic Official Docs - Filebeat `filestream` Input](https://www.elastic.co/guide/en/beats/filebeat/current/filebeat-input-filestream.html)

---

## Tantangan Mini

### Tantangan 1: Kenapa Status Cluster Single-Node Sering Berwarna `yellow` (Bukan `green`) Setelah Index Dibuat?
Saat kamu mengecek `/_cluster/health` setelah mengirim log pertama, statusnya berubah menjadi `"status": "yellow"`. Apakah Elasticsearch kamu sedang error?

<details>
<summary>Lihat solusi</summary>

**Tidak error!** Secara default setiap index baru di Elasticsearch dibuat dengan **`1 primary shard` dan `1 replica shard`**. Karena Elasticsearch tidak pernah menaruh *replica shard* di node yang sama dengan *primary shard*-nya, pada setup lokal **1 node (single-node)** replica shard tidak punya node kedua untuk ditempati sehingga statusnya `yellow` (semua data aman & bisa dibaca/tulis penuh di primary shard!). Untuk mengubahnya jadi `green` di single-node, cukup set `number_of_replicas: 0`.

</details>

### Tantangan 2: Error Linux `max virtual memory areas vm.max_map_count [65530] is too low`
Jika kamu menjalankan Docker Compose ini di server Linux/WSL2 dan kontainer Elasticsearch langsung berhenti dengan pesan `vm.max_map_count is too low`, bagaimana cara memperbaikinya?

<details>
<summary>Lihat solusi</summary>

Elasticsearch memakai `mmap` untuk performa file index Lucene yang butuh minimal `262144`. Jalankan di host Linux/WSL2:

```bash
sudo sysctl -w vm.max_map_count=262144
```

Untuk permanen setelah reboot di Linux, tambahkan baris `vm.max_map_count=262144` ke file `/etc/sysctl.conf`.

</details>

---

**Bagian sebelumnya:** [Bagian 1 - Pengenalan ELK Stack & ELK vs Loki](/blog/elk-dasar-01-pengenalan-elk-stack-arsitektur-vs-loki) | **Bagian berikutnya:** [Bagian 3 - Fondasi Elasticsearch: Inverted Index, Mapping (`text` vs `keyword`), Analyzer, & Query DSL](/blog/elk-dasar-03-fondasi-elasticsearch-inverted-index-mapping-query-dsl)
