---
title: "Kibana Mastery: Data Views, KQL (Kibana Query Language), Lens Dashboards, & Saved Searches"
---

# Kibana Mastery: Data Views, KQL (Kibana Query Language), Lens Dashboards, & Saved Searches

With structured Go and Nginx logs flowing cleanly into Elasticsearch, let us master **[Kibana (`http://localhost:5601`)](https://www.elastic.co/kibana)** to investigate production incidents in seconds with **KQL** and build live **Monitoring Dashboards** via **Kibana Lens** with zero frontend coding!

## 1. Step 1: Create Data Views (Formerly Index Patterns)

Kibana requires a **Data View** before Discover or Lens can read an Elasticsearch index:
1. Open `http://localhost:5601` -> **Stack Management -> Kibana -> Data Views**.
2. Click **Create data view**:
   - **Name:** `Go Application Logs`
   - **Index pattern:** `go-app-logs-*` (the wildcard `*` automatically spans daily indexes `2026.12.17`, `2026.12.18`, etc.!)
   - **Timestamp field:** `@timestamp`
3. Click **Save data view to Kibana**.
4. Repeat to create a second Data View for `nginx-logs-*`!

## 2. Step 2: KQL (Kibana Query Language) Cheat Sheet in Discover

Open **Analytics -> Discover**, select `go-app-logs-*`, and pick a time range in the top-right corner (e.g., `Last 15 minutes` or `Last 24 hours`).

Keep these **8 essential KQL queries** handy during on-call triage:

```text
# 1. Find all ERROR logs from order-api
service: "order-api" and level: "ERROR"

# 2. Find all HTTP 5xx failures
status >= 500

# 3. Find slow requests (> 1 second) on a specific endpoint prefix
latency_ms > 1000 and path: "/api/v1/orders*"

# 4. Trace 1 single request end to end by request_id / trace_id!
request_id: "req-8a91c4f2"

# 5. Combine OR and NOT (all errors except 404 Not Found)
status >= 400 and not status: 404

# 6. Full-text phrase match in log messages
msg: "payment gateway timeout"

# 7. Filter documents where an error field exists
error: *

# 8. Multi-value filter
level: ("WARN" or "ERROR") and service: "order-api"
```

> **Discover Pro Tip:** Click `+` (*Add column*) next to `level`, `service`, `status`, `latency_ms`, `request_id`, and `msg` in the left field sidebar to turn raw JSON rows into a **clean spreadsheet-like log table**, then click **Save** as a *Saved Search* named `Errors - Order API`!

## 3. Step 3: Building an Operational Dashboard with Kibana Lens (Drag-and-Drop!)

Open **Analytics -> Dashboard -> Create dashboard -> Create visualization (Lens)** and assemble these **4 production panels**:

| Dashboard Panel | Lens Chart Type | Axis Configuration |
|---|---|---|
| **1. Traffic & Error Timeline** | *Stacked Bar / Area* | X-axis: `@timestamp` (Date Histogram), Y-axis: `Count of records`, Breakdown by: `level.keyword` (`INFO` green, `WARN` yellow, `ERROR` red!) |
| **2. HTTP Status Breakdown** | *Donut / Pie* | Slice by: `status` (Top values), Size by: `Count` |
| **3. Latency p95 by Endpoint** | *Line chart* | X-axis: `@timestamp`, Y-axis: `Percentile(latency_ms, 95)`, Breakdown by: `path.keyword` |
| **4. Top 10 Slowest / Failing Endpoints** | *Data Table* | Rows: `path.keyword`, Metrics: `Count`, `Average(latency_ms)`, `Percentile(latency_ms, 95)` |

Click **Save and return**, place your **Saved Search `Errors - Order API`** underneath the charts, and enable **Auto-refresh every 10 seconds**!

## 4. 30-Second Incident Triage Flow in Kibana

```mermaid
flowchart LR
    DASH["1. Lens Dashboard: Spot Red ERROR Spike at 14:12"] --> ZOOM["2. Drag-Zoom Time Window 14:10-14:15"]
    ZOOM --> DISC["3. Inspect Saved Search -> Grab request_id: req-7f2a"]
    DISC --> KQL["4. Filter KQL: request_id: req-7f2a -> Read Exact Root Cause!"]
```

## 5. Official References

- [Kibana Official Docs - Kibana Query Language (KQL) Syntax](https://www.elastic.co/guide/en/kibana/current/kuery-query.html)
- [Kibana Official Docs - Creating Visualizations with Lens](https://www.elastic.co/guide/en/kibana/current/lens.html)

---

## Mini Challenges

### Challenge 1: Why Select `path.keyword` Instead of `path` in Kibana Lens Breakdowns?
When choosing a Breakdown field in Lens, both `path` and `path.keyword` appear. Why must you pick `path.keyword` for Top Endpoints charts?

<details>
<summary>Show solution</summary>

`path` is an analyzed **`text`** field split into tokens (`"api"`, `"v1"`, `"orders"`), which cannot be aggregated as a full route! **`path.keyword`** is the exact **`keyword`** sub-field holding the intact string `"/api/v1/orders"`, allowing Lens to group counts and p95 latencies per endpoint cleanly!

</details>

### Challenge 2: KQL vs Lucene Query Syntax in Discover
What is the main difference between **KQL** (modern Kibana default) and **Lucene** inside the Discover search bar?

<details>
<summary>Show solution</summary>

**KQL** is safer and friendlier: it offers live field/value autocomplete, clean nested field syntax, and avoids expensive arbitrary regex queries that can overload Elasticsearch nodes (whereas Lucene supports advanced `/regex/` and fuzzy `~` syntax at the cost of easier mistakes and heavier queries).

</details>

---

**Previous part:** [Part 4 - Logstash & Filebeat Pipeline (Grok & PII Masking)](/en/blog/elk-dasar-04-logstash-filebeat-pipeline-grok-filter-pii-masking) | **Next part:** [Part 6 - Case Study 1: Centralized Logging from Go Clean Architecture (Gin + `log/slog` JSON -> Filebeat -> ELK)](/en/blog/elk-dasar-06-studi-kasus-centralized-logging-go-gin-slog-filebeat)
