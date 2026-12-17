---
title: "Introduction to ELK Stack Zero to Hero: Elasticsearch, Logstash, Kibana, Filebeat, & ELK vs Grafana Loki"
---

# Introduction to ELK Stack Zero to Hero: Elasticsearch, Logstash, Kibana, Filebeat, & ELK vs Grafana Loki

When your app lives on a single server, `docker logs` or SSH `grep` gets the job done. The moment your platform scales to 10 microservices and 30 ephemeral containers, local logs vanish whenever pods restart! That is where the **[Elastic Stack (ELK Stack)](https://www.elastic.co/elastic-stack)** shines across banks, fintechs, e-commerce platforms, and enterprises.

In this **8-part step-by-step series**, you will master **ELK Stack 8.x** from first principles: spinning up the full stack in **Docker Compose**, mastering **Elasticsearch (Inverted Index, Mapping, Query DSL)**, building **Filebeat + Logstash pipelines (Grok & PII Masking)**, **Kibana KQL & Lens Dashboards**, 2 real-world **Go Clean Architecture** case studies (**Centralized Logging** + **E-Commerce Search Engine**), and **production ILM & tuning**!

## 1. The 4 Core Components of the ELK Stack (Elastic Stack)

| Component | Primary Role | Simple Analogy |
|---|---|---|
| **Filebeat (Beats)** | Lightweight native shipper (~30 MB RAM) running on every server/node to tail logs and forward them reliably (*backpressure-aware*). | Courier collecting logs from every door |
| **Logstash** | Data pipeline engine (**Input -> Filter -> Output**): parses raw text (*Grok*), structures JSON, masks sensitive PII, & enriches records (*GeoIP*). | Sorting & cleaning factory |
| **Elasticsearch** | Distributed search & analytics engine built on **Apache Lucene** (*Inverted Index*). Indexes millions of JSON documents for millisecond queries! | Ultra-fast indexed warehouse |
| **Kibana** | Visual web UI for log search (**Discover / KQL**), charts (**Lens Dashboards**), interactive API console (**Dev Tools**), and **Alerting**. | Control room & monitor wall |

## 2. End-to-End ELK Stack Architecture

```mermaid
flowchart LR
    APP["Go / Java / Nginx Apps (JSON Logs)"] --> FB["1. Filebeat (Lightweight Shipper)"]
    FB -->|"TCP :5044 (Beats Protocol)"| LS["2. Logstash (Parse, Grok, PII Masking)"]
    LS -->|"HTTP :9200 (Bulk API)"| ES[("3. Elasticsearch (Inverted Index & Shards)")]
    ES <-->|"Query DSL & KQL"| KIB["4. Kibana UI (:5601 Discover & Lens)"]
```

> **Modern Architecture Note:** If your apps already emit 100% clean JSON and do not need heavy multi-source transforms, Filebeat can also ship straight to an **Elasticsearch Ingest Pipeline** without Logstash to save RAM! Logstash still wins when aggregating diverse inputs (Kafka, JDBC, Syslog, Beats) with complex filters.

## 3. ELK Stack vs Grafana Loki: When to Choose Which?

Since we also covered **Grafana Loki** in our OpenTelemetry series, understanding the real trade-offs is gold for system design interviews:

| Aspect | **ELK Stack (Elasticsearch)** | **Grafana Loki** |
|---|---|---|
| **Indexing Model** | Indexes **full log text** (*full-text inverted index*) | Indexes **labels/metadata only** (`service_name`, `level`); log bodies stay compressed in chunks |
| **Free-Text Search Speed** | **Blazing fast (milliseconds)** even across arbitrary substrings over billions of rows | Slower when scanning arbitrary words over long time windows |
| **RAM & Disk Cost** | Higher (JVM Heap + index size ~1-1.5x raw data) | **Very economical** (cheap S3/GCS object storage, low RAM) |
| **Dual Purpose** | **Logging + SIEM Security + E-Commerce Product Search Engine!** | Focused on logging & Grafana ecosystem correlation |

## 4. Two Major Production Roles of ELK Stack

1. **Centralized Logging & Audit (Parts 4-6):** Stream every microservice's logs into one searchable hub to diagnose `500 Internal Server Error` incidents in 10 seconds via `request_id` / `trace_id`.
2. **Application Full-Text Search Engine (Part 7):** Query Elasticsearch directly from Go for **typo-tolerant Fuzzy Search, instant Autocomplete, and faceted price/category filters (Aggregations)** orders of magnitude faster than SQL `LIKE '%term%'`!

## 5. Official References

- [Elastic Official Documentation - What Is the Elastic Stack?](https://www.elastic.co/guide/index.html)
- [Elasticsearch Architecture & Concepts Guide](https://www.elastic.co/guide/en/elasticsearch/reference/current/index.html)

---

## Mini Challenges

### Challenge 1: Why Run Filebeat on App Servers Instead of Installing Logstash Everywhere?
Logstash can read local log files directly. Why do production teams still run **Filebeat** on every app server forwarding to 1-2 centralized **Logstash** instances?

<details>
<summary>Show solution</summary>

Logstash runs on the **JVM** and needs **512 MB to 2 GB RAM** per instance! Running Logstash on 50 app servers burns tens of gigabytes of RAM just to ship logs. **Filebeat** is a native **Go** binary consuming ~20-50 MB RAM, making it ideal on every host/Kubernetes node while centralized Logstash handles heavy parsing!

</details>

### Challenge 2: Choosing Between ELK Stack and Loki
A fintech team needs sub-second *ad-hoc full-text search* across transaction IDs, bank gateway errors, and 90-day security audit logs, plus a product catalog search engine. Which fits better: ELK Stack or Loki?

<details>
<summary>Show solution</summary>

**ELK Stack (Elasticsearch)!** Sub-second arbitrary full-text search over 90 days benefits directly from Elasticsearch's *Inverted Index*, and Elasticsearch can power the **product search engine** (Autocomplete & Fuzzy Search) which Loki is not designed for.

</details>

---

**Next part:** [Part 2 - Setting Up ELK Stack 8.x in Docker Compose: Elasticsearch, Logstash, Kibana, & Filebeat](/en/blog/elk-dasar-02-setup-docker-compose-elasticsearch-logstash-kibana-filebeat)
