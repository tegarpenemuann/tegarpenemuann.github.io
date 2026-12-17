---
title: "Setting Up ELK Stack 8.x in Docker Compose: Ready-to-Use Elasticsearch, Logstash, Kibana, & Filebeat"
---

# Setting Up ELK Stack 8.x in Docker Compose: Ready-to-Use Elasticsearch, Logstash, Kibana, & Filebeat

Many beginners give up on ELK Stack 8.x in the first hour after hitting `xpack.security` SSL/TLS errors, `vm.max_map_count` crashes, or laptops freezing from unbounded JVM heaps!

In this part we spin up a **lightweight, stable ELK 8.x local stack** in **Docker Compose** (~2 GB total RAM footprint, zero SSL certificate friction for local learning) complete with **Kibana Dev Tools (`:5601`)**!

## 1. Step 0: Check Environment & Create Project Folders

Confirm Docker Compose v2+ is ready (allocate at least **4 GB RAM** in Docker Desktop):

```bash
docker --version
docker compose version
```

Create the `elk-go-lab/` workspace and all configuration folders in one command:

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

Directory skeleton we will populate in this part:

```text
elk-go-lab/
├── docker-compose.yml
├── logs/                                     # Shared log folder: App -> Filebeat
└── deploy/
    ├── logstash/
    │   └── pipeline/
    │       └── logstash.conf                 # Input -> Filter -> Output pipeline
    └── filebeat/
        └── filebeat.yml                      # Filebeat shipper reading logs/
```

## 2. Step 1: Starter Logstash Pipeline (`deploy/logstash/pipeline/logstash.conf`)

```ruby
input {
  beats {
    port => 5044
  }
}

filter {
  # Automatically parse JSON messages (from Go slog) into structured fields!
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

## 3. Step 2: Filebeat Config (`deploy/filebeat/filebeat.yml`)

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

## 4. Step 3: Complete `docker-compose.yml` (Lightweight ELK 8.15!)

Three critical settings keep local development smooth:
- `discovery.type=single-node`: starts a single Elasticsearch node without waiting for cluster quorum.
- `xpack.security.enabled=false`: **local learning only** so you can query `http://localhost:9200` and open Kibana without enrollment tokens (Part 8 covers full TLS & RBAC for production!).
- `ES_JAVA_OPTS=-Xms512m -Xmx512m` & `LS_JAVA_OPTS=-Xms256m -Xmx256m`: caps JVM heaps cleanly!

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

## 5. Step 4: Boot the Stack & Verify Every Component!

```bash
docker compose up -d
docker compose ps
```

Wait 30-45 seconds for `elasticsearch` to report healthy, then verify:

```bash
# 1. Check Elasticsearch REST API (:9200)
curl http://localhost:9200

# 2. Check cluster health ("green" or "yellow" on single-node is normal!)
curl http://localhost:9200/_cluster/health?pretty
```

Test the live **Filebeat -> Logstash -> Elasticsearch** pipeline by appending 1 JSON line to `logs/app.log`:

```bash
echo '{"level":"INFO","msg":"hello elk stack","service":"order-api","latency_ms":24}' >> logs/app.log
```

Wait 3 seconds and verify the indexed document:

```bash
curl "http://localhost:9200/app-logs-*/_search?pretty"
```

Finally, open **Kibana UI** at **`http://localhost:5601`** -> **Management -> Dev Tools**! You now have an interactive console ready for Part 3!

## 6. Official References

- [Elastic Official Docs - Install Elasticsearch with Docker](https://www.elastic.co/guide/en/elasticsearch/reference/current/docker.html)
- [Elastic Official Docs - Filebeat `filestream` Input](https://www.elastic.co/guide/en/beats/filebeat/current/filebeat-input-filestream.html)

---

## Mini Challenges

### Challenge 1: Why Does a Single-Node Cluster Show `"status": "yellow"` After Indexing?
After writing your first log, `/_cluster/health` flips to `"status": "yellow"`. Is Elasticsearch broken?

<details>
<summary>Show solution</summary>

**Not broken!** By default every new index allocates **`1 primary shard` and `1 replica shard`**. Because Elasticsearch never places a replica shard on the same node as its primary shard, a **single-node** setup leaves the replica unassigned, resulting in `yellow` (all reads and writes work 100% fine on the primary shard!). Setting `number_of_replicas: 0` turns single-node indexes `green`.

</details>

### Challenge 2: Fixing Linux `max virtual memory areas vm.max_map_count [65530] is too low`
If Elasticsearch exits immediately on Linux/WSL2 complaining about `vm.max_map_count`, how do you fix it?

<details>
<summary>Show solution</summary>

Elasticsearch relies on `mmap` for Lucene index files and requires at least `262144`. Run on the Linux/WSL2 host:

```bash
sudo sysctl -w vm.max_map_count=262144
```

To persist across reboots on Linux, add `vm.max_map_count=262144` to `/etc/sysctl.conf`.

</details>

---

**Previous part:** [Part 1 - Introduction to ELK Stack & ELK vs Loki](/en/blog/elk-dasar-01-pengenalan-elk-stack-arsitektur-vs-loki) | **Next part:** [Part 3 - Elasticsearch Fundamentals: Inverted Index, Mapping (`text` vs `keyword`), Analyzers, & Query DSL](/en/blog/elk-dasar-03-fondasi-elasticsearch-inverted-index-mapping-query-dsl)
