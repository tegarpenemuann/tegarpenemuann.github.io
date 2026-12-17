---
title: "Elasticsearch Fundamentals: Inverted Index, Shards, Explicit Mapping (text vs keyword), Analyzers, & Query DSL"
---

# Elasticsearch Fundamentals: Inverted Index, Shards, Explicit Mapping (`text` vs `keyword`), Analyzers, & Query DSL

How does Elasticsearch search 50 million documents in **8 milliseconds**, while `SELECT * FROM logs WHERE message LIKE '%timeout%'` in PostgreSQL/MySQL takes tens of seconds?

The secret lies in the **Inverted Index**, **Analyzers**, and **Explicit Mapping**! Open **Kibana -> Dev Tools (`http://localhost:5601/app/dev_tools/console`)** and run every REST query below hands-on!

## 1. Elasticsearch vs SQL Terminology Map

| SQL (PostgreSQL) | **Elasticsearch** | Meaning |
|---|---|---|
| Table | **Index** (or Data Stream) | Collection of related documents (e.g., `products` or `app-logs-2026.12.17`) |
| Row | **Document** | One JSON object with a unique `_id` |
| Column & Schema | **Field & Mapping** | Field data types (`text`, `keyword`, `long`, `date`, `boolean`) |
| Partition | **Primary Shard** | Physical Lucene index slice enabling horizontal scale across nodes |
| Read Replica | **Replica Shard** | Copy of a shard for High Availability & parallel read throughput |

## 2. The Speed Secret: Inverted Index & Analyzers

Suppose we index 2 documents:
- Doc 1: `"Arabica Gayo Premium Coffee"`
- Doc 2: `"Robusta Lampung Coffee"`

At index time, an **Analyzer** splits sentences into lowercase tokens and strips punctuation, building an **Inverted Index** (just like the index at the back of a textbook!):

| Token | Appears In |
|---|---|
| `arabica` | `[Doc 1]` |
| `coffee` | `[Doc 1, Doc 2]` |
| `gayo` | `[Doc 1]` |
| `lampung` | `[Doc 2]` |
| `premium` | `[Doc 1]` |
| `robusta` | `[Doc 2]` |

When a user searches `"gayo coffee"`, Elasticsearch **never scans every row**! It jumps directly to `gayo` and `coffee` in $O(1)$ lookup and intersects their posting lists (`Doc 1`)!

## 3. Most Important Beginner Rule: `text` vs `keyword`!

The #1 mistake beginners make in Elasticsearch is confusing `text` and `keyword`:
- **`text`**: Analyzed (*tokenized* & *lowercased*) -> **Use for Full-Text Search** (product names, descriptions, error messages). **CANNOT** be used directly for sorting or aggregations (`GROUP BY`)!
- **`keyword`**: Stored verbatim as one exact string -> **Use for Exact Match Filters, Sorting, & Aggregations** (`status: "PAID"`, `service: "order-api"`, `sku: "SKU-001"`).

## 4. Hands-On in Kibana Dev Tools

### Step 1: Create the `products` Index with Explicit Mapping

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

### Step 2: Bulk-Insert Documents via `_bulk`

```http
POST /products/_bulk
{ "index": { "_id": "1" } }
{ "sku": "KOP-001", "name": "Arabica Gayo Coffee 250g", "category": "coffee", "price": 85000, "in_stock": true, "created_at": "2026-12-17T08:00:00Z" }
{ "index": { "_id": "2" } }
{ "sku": "KOP-002", "name": "Robusta Lampung Coffee 500g", "category": "coffee", "price": 62000, "in_stock": true, "created_at": "2026-12-17T08:10:00Z" }
{ "index": { "_id": "3" } }
{ "sku": "TEH-001", "name": "Matcha Green Tea Premium", "category": "tea", "price": 95000, "in_stock": false, "created_at": "2026-12-17T08:20:00Z" }
```

### Step 3: Master `bool` Queries (`must` vs `filter`!)

Know the golden split inside `bool` queries: **`must`** computes BM25 relevance `_score` (use for full-text `match`), while **`filter`** **skips scoring AND is automatically cached in RAM!** (use for `term`, `range`, and `boolean`!):

```http
GET /products/_search
{
  "query": {
    "bool": {
      "must": [
        { "match": { "name": "arabica coffee" } }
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

## 5. Official References

- [Elasticsearch Official Docs - Mapping & Field Data Types (`text` vs `keyword`)](https://www.elastic.co/guide/en/elasticsearch/reference/current/mapping-types.html)
- [Elasticsearch Official Docs - Query DSL (`bool`, `match`, `term`, `range`)](https://www.elastic.co/guide/en/elasticsearch/reference/current/query-dsl-bool-query.html)

---

## Mini Challenges

### Challenge 1: Why Does a `term` Query Fail to Match `"Arabica Coffee"` on a `text` Field?
You run `{ "term": { "name": "Arabica Coffee" } }` against the `text` field `name` and get 0 hits even though the document exists. Why?

<details>
<summary>Show solution</summary>

Because `name` is a `text` field, the standard analyzer tokenized and lowercased it into separate tokens (`"arabica"`, `"coffee"`), so the exact token `"Arabica Coffee"` does not exist in the Inverted Index! `term` queries do not analyze their input. Use **`match`** on `text` fields, or run **`term`** on the **`name.raw`** `keyword` sub-field!

</details>

### Challenge 2: `bool.filter` vs `bool.must` for Log Queries
When filtering logs by `service: "order-api"` over the last 24 hours, which clause is faster: `bool.must` or `bool.filter`?

<details>
<summary>Show solution</summary>

Put both inside **`bool.filter`**! Since you only want a binary Yes/No match without BM25 relevance scoring, `filter` skips score computation AND **automatically caches bitsets in Elasticsearch's Filter Cache** for ultra-fast repeated queries!

</details>

---

**Previous part:** [Part 2 - Setting Up ELK Stack 8.x in Docker Compose](/en/blog/elk-dasar-02-setup-docker-compose-elasticsearch-logstash-kibana-filebeat) | **Next part:** [Part 4 - Logstash & Filebeat Pipeline: Grok Parsing, JSON Filter, Mutate, & PII Masking](/en/blog/elk-dasar-04-logstash-filebeat-pipeline-grok-filter-pii-masking)
