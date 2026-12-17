---
title: "Production ELK Stack: ILM (Hot/Warm/Delete), Anti Mapping Explosion, JVM Heap Tuning, & TLS/RBAC Security"
---

# Production ELK Stack: ILM (Hot/Warm/Delete), Anti Mapping Explosion, JVM Heap Tuning, & TLS/RBAC Security

Spinning up ELK on a laptop takes 5 minutes; keeping it fast and preventing **100% full disks**, **OOM crashes**, and **Mapping Explosions** in production is what separates junior setups from senior engineering!

In this finale we cover the **5 mandatory production practices** that protect real Elasticsearch clusters.

## 1. ILM (Index Lifecycle Management): Automated Rollover & Retention!

Without **ILM**, daily `go-app-logs-*` indexes keep growing until disk usage crosses the **95% flood stage watermark** and Elasticsearch locks every index into **read-only mode (`429 / 403`)**!

With an **ILM Policy**, Elasticsearch automates the entire lifecycle:
1. **Hot Phase:** Active writes; rolls over automatically at **30 GB** primary shard size or **7 days** age.
2. **Warm Phase (optional):** After 7 days, compresses (`force_merge` & `shrink`) onto cheaper disks.
3. **Delete Phase:** After **30 days**, automatically deletes old indexes with zero manual effort!

Run in Kibana Dev Tools:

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

Attach the ILM policy via an **Index Template** so every new `go-app-logs-*` index inherits it automatically:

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

## 2. Preventing Mapping Explosion with the `flattened` Field Type!

By default Elasticsearch caps every index at **1,000 fields** (`index.mapping.total_fields.limit`). If a developer logs arbitrary dynamic map keys (`payload.user_98213`, `payload.user_98214`, ...), the index hits **Mapping Explosion** and starts rejecting all incoming logs!

**2 Production Defenses:**
1. Map dynamic JSON metadata fields as **`flattened`** (all nested sub-keys stay stored inside 1 single mapping field while remaining searchable!):
   ```json
   "extra_payload": { "type": "flattened" }
   ```
2. Or set `"dynamic": "strict"` / `"enabled": false` on raw opaque objects so arbitrary keys never spawn thousands of new fields!

## 3. Golden Rules for JVM Heap & Shard Sizing

- **JVM Heap (`-Xms` = `-Xmx`):** Set to **50% of host RAM**, and **NEVER exceed ~31 GB** (above ~32 GB the JVM loses *Compressed OOPs* optimization and performance degrades!). Leave the remaining 50% of RAM free for Apache Lucene's **OS Filesystem Page Cache**!
- **Target Shard Size:** Aim for **10 GB to 50 GB per shard**. Avoid creating 100 tiny 5 MB indexes per day with 5 shards each (*Oversharding* bloats cluster state RAM!).

## 4. Production Security (TLS + RBAC + Least-Privilege API Keys)

In Part 2 we set `xpack.security.enabled=false` strictly for local learning. In staging and production, **ALWAYS**:
1. Enable **`xpack.security.enabled=true`** + **TLS HTTPS** for both HTTP (`:9200`) and inter-node transport (`:9300`).
2. Issue **least-privilege API Keys** per shipper/service (e.g., Logstash gets `write` only on `go-app-logs-*`, never the `elastic` superuser password!).
3. Never expose ports `9200` or `5044` to the public internet: keep them inside a private VPC/subnet and protect Kibana (`:5601`) behind SSO/VPN!

## 5. Production ELK Stack Checklist

- **ILM Active:** Every log index enforces `max_primary_shard_size` rollover and automatic `delete` retention (`30d`/`90d`).
- **Explicit Index Templates:** Core fields (`service`, `level`, `request_id`, `status`, `latency_ms`) have explicit types; free-form payloads use `flattened`.
- **PII Redacted:** Logstash `mutate.gsub` masks `Bearer` tokens, passwords, and sensitive emails before indexing.
- **Right-Sized Infrastructure:** Heap `-Xms == -Xmx <= 50% RAM` (max 31 GB), `vm.max_map_count >= 262144`, and at least 3 nodes in production (preventing *split-brain*!).
- **Hardened & Backed Up:** `xpack.security.enabled=true`, TLS enabled, per-service API Keys, and scheduled S3/GCS snapshots for application search indexes (`catalog_products`).

## 6. Official References

- [Elasticsearch Official Docs - Index Lifecycle Management (ILM)](https://www.elastic.co/guide/en/elasticsearch/reference/current/index-lifecycle-management.html)
- [Elasticsearch Official Docs - `flattened` Field Type & Mapping Limits](https://www.elastic.co/guide/en/elasticsearch/reference/current/flattened.html)
- [Elasticsearch Official Docs - Setting JVM Heap Size & Security](https://www.elastic.co/guide/en/elasticsearch/reference/current/important-settings.html#heap-size-settings)

---

## Mini Challenges

### Challenge 1: Why Never Allocate 90% of Host RAM to Elasticsearch's JVM Heap?
On a 32 GB RAM server, an operator configures `ES_JAVA_OPTS=-Xms28g -Xmx28g` expecting faster search, yet query latencies get significantly worse! Why?

<details>
<summary>Show solution</summary>

Elasticsearch runs on **Apache Lucene**, which depends heavily on the **OS Filesystem Page Cache** (outside the JVM!) to hold Inverted Index segments in RAM. Locking 28 GB inside JVM Heap leaves only ~4 GB for the OS page cache, forcing constant disk reads while also causing longer JVM Garbage Collection pauses! Golden rule: max **50% of RAM** (16 GB on a 32 GB node) and never above ~31 GB.

</details>

### Challenge 2: Recovering from `read_only_allow_delete` at 95% Disk Usage
A cluster suddenly rejects all new logs with `FORBIDDEN/12/index read-only / allow delete (api)`. What caused it and how do you recover?

<details>
<summary>Show solution</summary>

Node disk usage crossed the **95% flood stage watermark**, prompting Elasticsearch to lock writes automatically to prevent corruption! Recovery steps:
1. Delete unused old log indexes (or expand disk volume) until free space exceeds 15%.
2. Clear the read-only block via Dev Tools:
   ```http
   PUT /_all/_settings
   { "index.blocks.read_only_allow_delete": null }
   ```
3. Configure an **ILM Policy** so disk exhaustion never happens again!

</details>

---

**Previous part:** [Part 7 - E-Commerce Search Engine Case Study in Go (`go-elasticsearch/v8`)](/en/blog/elk-dasar-07-studi-kasus-search-engine-ecommerce-go-elasticsearch-v8)

**Congratulations!** You now command **ELK Stack 8.x (Elasticsearch, Logstash, Kibana, & Filebeat)** from zero through **Go Centralized Logging + E-Commerce Search Engine** and production tuning!
