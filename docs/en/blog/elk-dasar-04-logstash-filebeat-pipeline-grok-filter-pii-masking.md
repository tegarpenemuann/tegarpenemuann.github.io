---
title: "Logstash & Filebeat Pipeline: Grok Parsing, JSON Filter, Mutate, & Sensitive Data (PII) Masking"
---

# Logstash & Filebeat Pipeline: Grok Parsing, JSON Filter, Mutate, & Sensitive Data (PII) Masking

Production logs are messy: Go microservices emit **JSON**, Nginx/Apache emit **raw text lines**, and occasionally someone accidentally logs a `password`, `Bearer` token, or customer `email`!

In this part we build a **production Logstash pipeline** featuring **Grok Parsing**, **Type Conversion**, **PII Masking**, and **Index Routing** per log source!

## 1. Anatomy of the 3-Stage Logstash Pipeline

```mermaid
flowchart LR
    IN["1. INPUT (Beats :5044 / TCP / Kafka)"] --> F1["2a. FILTER: Parse JSON / Grok Nginx"]
    F1 --> F2["2b. FILTER: Mutate Types (int, float) & Timestamp"]
    F2 --> F3["2c. FILTER: Mask PII (Password, Bearer Token, Email)"]
    F3 --> OUT["3. OUTPUT: Route to Elasticsearch Indexes"]
```

## 2. Step 1: Tag Log Types in Filebeat (`deploy/filebeat/filebeat.yml`)

Tag each `filestream` input with a `log_type` field so Logstash knows how to parse and route it:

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

## 3. Step 2: Production Logstash Pipeline (`deploy/logstash/pipeline/logstash.conf`)

Notice 4 high-impact filter capabilities below:
1. **`json` + `date` filters** for Go logs so Kibana's `@timestamp` reflects the exact event time (not the delayed ingestion time!).
2. **`grok` filter** parsing raw Nginx lines like `10.0.0.5 - GET /api/v1/orders 200 18ms` into typed fields (`client_ip`, `http_method`, `http_path`, `http_status`, `latency_ms`).
3. **`mutate.convert`** ensuring `status` and `latency_ms` are stored as **numbers (`integer`/`float`)** so Kibana can plot average and p95 latency charts!
4. **`mutate.gsub` (PII Masking)** redacting `Bearer <token>`, `password`, and email addresses before they ever touch Elasticsearch!

```ruby
input {
  beats {
    port => 5044
  }
}

filter {
  # 1. Parse JSON logs emitted by Go services
  if [log_type] == "go_json" {
    json {
      source => "message"
      skip_on_invalid_json => true
    }

    # Align Kibana @timestamp with the Go slog "time" field
    if [time] {
      date {
        match => ["time", "ISO8601"]
        target => "@timestamp"
      }
    }
  }

  # 2. Parse raw Nginx access logs via Grok
  if [log_type] == "nginx_access" {
    grok {
      match => {
        "message" => "%{IPORHOST:client_ip} - %{WORD:http_method} %{URIPATHPARAM:http_path} %{NUMBER:http_status:int} %{NUMBER:latency_ms:float}ms"
      }
    }
  }

  # 3. Enforce numeric types, redact PII/secrets, & drop noisy metadata
  mutate {
    convert => {
      "status"     => "integer"
      "latency_ms" => "float"
    }
    gsub => [
      "message", "(?i)(Bearer\s+)[A-Za-z0-9\-\._~\+\/]+=*", "\1[REDACTED]",
      "message", "(?i)(password[\"']?\s*[:=]\s*[\"']?)[^\"',\s\}]+", "\1[REDACTED]",
      "message", "([a-zA-Z0-9._%+-])[a-zA-Z0-9._%+-]*(@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})", "\1***\2"
    ]
    remove_field => ["agent", "ecs", "input", "log"]
  }
}

output {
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

## 4. Step 3: Live Test Grok & PII Masking Locally!

Restart Filebeat and Logstash to load the new config:

```bash
docker compose restart logstash filebeat
```

Write 2 sample lines (1 Nginx line + 1 Go JSON line containing a Bearer token and email):

```bash
echo '192.168.1.25 - POST /api/v1/orders 500 1420.5ms' >> logs/nginx-access.log
echo '{"time":"2026-12-17T09:00:00Z","level":"ERROR","service":"order-api","msg":"auth failed Bearer eyJhbGciOi.secret123 for alice@example.com","status":401,"latency_ms":12}' >> logs/go-order.log
```

Verify the sanitized documents inside Elasticsearch (confirming the token became `[REDACTED]` and email became `a***@example.com`!):

```bash
curl "http://localhost:9200/nginx-logs-*/_search?pretty"
curl "http://localhost:9200/go-app-logs-*/_search?pretty"
```

## 5. Official References

- [Logstash Official Docs - Filter Plugins (`grok`, `json`, `date`, `mutate`)](https://www.elastic.co/guide/en/logstash/current/filter-plugins.html)
- [Kibana Grok Debugger Tool](https://www.elastic.co/guide/en/kibana/current/xpack-grokdebugger.html)

---

## Mini Challenges

### Challenge 1: Why Does the `date` Filter Matter During Network Backlogs?
Suppose a 10-minute network blip causes Filebeat to buffer `09:00` logs until `09:10`. How does Kibana behave with vs without the `date` filter?

<details>
<summary>Show solution</summary>

Without the `date` filter, `@timestamp` records **`09:10`** (ingestion time!), shifting the entire `09:00` outage spike 10 minutes late in Kibana charts so it no longer aligns with server metrics! Using `date` preserves the true application event timestamp (`09:00`).

</details>

### Challenge 2: Testing Grok Patterns Without Restarting Logstash
Where can you debug and validate Grok expressions instantaneously before editing `logstash.conf`?

<details>
<summary>Show solution</summary>

Open **Kibana (`http://localhost:5601`) -> Management -> Dev Tools -> Grok Debugger**! Paste one sample raw log line and your Grok pattern, then click **Simulate** to inspect the parsed JSON output immediately without restarting Logstash!

</details>

---

**Previous part:** [Part 3 - Elasticsearch Fundamentals & Query DSL](/en/blog/elk-dasar-03-fondasi-elasticsearch-inverted-index-mapping-query-dsl) | **Next part:** [Part 5 - Kibana Mastery: Data Views, KQL, Lens Dashboards, & Saved Searches](/en/blog/elk-dasar-05-kibana-mastery-data-views-kql-lens-dashboard)
