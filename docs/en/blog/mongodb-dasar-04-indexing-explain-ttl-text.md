---
title: "Indexing and Query Optimization: Compound Indexes (ESR Rule), Multikey, TTL, Text Indexes, and explain()"
---

# Indexing and Query Optimization: Compound Indexes (ESR Rule), Multikey, TTL, Text Indexes, and `explain()`

Without proper indexes, MongoDB must scan every document from start to finish (**`COLLSCAN`**), wrecking latency as collections grow to hundreds of thousands of documents. In this part we seed **100,000 product documents** directly in `mongosh`, inspect **`explain("executionStats")`**, and master the **ESR Rule**, **Multikey Indexes**, **TTL Indexes**, and **Text Indexes**.

## 1. Seeding 100,000 Benchmark Products in `mongosh`

```javascript
use ecommerce
const categories = ["electronics", "fashion", "books", "home", "sports"]
const batch = []

for (let i = 1; i <= 100000; i++) {
  batch.push({
    sku: `SKU-${i}`,
    name: `Product Item ${i}`,
    category: categories[i % categories.length],
    price: (i % 500) * 10000 + 50000,
    rating_avg: Number(((i % 50) / 10).toFixed(1)),
    tags: [categories[i % categories.length], i % 2 === 0 ? "promo" : "regular"],
    is_active: i % 10 !== 0,
    created_at: new Date(Date.now() - i * 60000)
  })
  if (batch.length === 5000) {
    db.catalog_bench.insertMany(batch)
    batch.length = 0
  }
}
```

## 2. Reading `explain("executionStats")` and the ESR Rule

Run a typical catalog query: find `category = "electronics"` priced between `500000` and `2000000`, sorted by highest **`rating_avg`**:

```javascript
db.catalog_bench.find({
  category: "electronics",
  price: { $gte: 500000, $lte: 2000000 }
}).sort({ rating_avg: -1 }).limit(20).explain("executionStats")
```

Before indexing, check the key `executionStats` metrics:
- `stage: "COLLSCAN"` plus an in-memory `SORT`!
- `totalDocsExamined: 100000` (scanning all 100k documents just to return 20!).

### The Golden Compound Index Rule: **ESR (Equality -> Sort -> Range)**

Order Compound Index fields as:
1. **E (Equality)**: exact-match fields (`category: 1`).
2. **S (Sort)**: `.sort(...)` fields (`rating_avg: -1`) so MongoDB avoids expensive in-memory sorting!
3. **R (Range)**: range predicates like `$gte`/`$lte`/`$gt` (`price: 1`).

Create the ESR-ordered index:

```javascript
db.catalog_bench.createIndex({ category: 1, rating_avg: -1, price: 1 })
```

Re-run `.explain("executionStats")`! The plan flips to **`IXSCAN`** with zero in-memory `SORT`, dropping `executionTimeMillis` from tens/hundreds of milliseconds down to **~1 ms**!

## 3. Specialized MongoDB Indexes You Should Know

### A. Multikey Index (Automatic for Arrays!)

Indexing an array field like `tags` automatically creates a **Multikey Index** indexing every element:

```javascript
db.catalog_bench.createIndex({ tags: 1 })
db.catalog_bench.find({ tags: "promo" }).limit(10)
```

### B. Partial Index (Index Only Active Documents)

```javascript
db.catalog_bench.createIndex(
  { category: 1, price: 1 },
  { partialFilterExpression: { is_active: true } }
)
```

### C. TTL Index (Auto-Expire Documents!)

Ideal for OTP codes, temporary sessions, or short-lived logs so MongoDB's background thread (~every 60s) automatically purges expired documents:

```javascript
db.otp_codes.createIndex(
  { created_at: 1 },
  { expireAfterSeconds: 300 } // automatically deleted after 5 minutes!
)
```

### D. Text Index for Keyword Search

```javascript
db.products.createIndex({ name: "text", category: "text", tags: "text" })

db.products.find(
  { $text: { $search: "laptop pro" } },
  { score: { $meta: "textScore" } }
).sort({ score: { $meta: "textScore" } })
```

## Official Documentation References

- [MongoDB Indexes Overview](https://www.mongodb.com/docs/manual/indexes/)
- [The ESR (Equality, Sort, Range) Guideline](https://www.mongodb.com/docs/manual/tutorial/equality-sort-range-guideline/)
- [MongoDB TTL Indexes](https://www.mongodb.com/docs/manual/core/index-ttl/)

## Challenges

### Challenge 1: Order a Compound Index Using the ESR Rule

Design the optimal Compound Index for this query:

```javascript
db.orders.find({
  user_id: "usr-42",
  status: "PAID",
  total: { $gte: 100000 }
}).sort({ created_at: -1 })
```

<details>
<summary>Show solution</summary>

Following **E (Equality) -> S (Sort) -> R (Range)**:
- Equality: `user_id`, `status`
- Sort: `created_at: -1`
- Range: `total`

```javascript
db.orders.createIndex({ user_id: 1, status: 1, created_at: -1, total: 1 })
```

</details>

### Challenge 2: Why Must TTL Index Fields Store BSON `Date` Values?

What happens if you attach `expireAfterSeconds: 300` onto `created_at` when documents store ISO strings like `"2026-12-09T07:00:00Z"` instead of `Date` objects?

<details>
<summary>Show solution</summary>

MongoDB's TTL monitor **ignores** documents whose indexed field is not a BSON `Date` (or array of `Date`), so those documents never expire! Always store timestamps as `new Date()` in `mongosh` or `time.Now().UTC()` in Go.

</details>

## Summary

- Always inspect query plans with **`explain("executionStats")`** and verify `winningPlan` uses `IXSCAN` instead of `COLLSCAN`.
- Follow the **ESR Rule (Equality -> Sort -> Range)** for Compound Indexes to eliminate in-memory sorts.
- Leverage **Multikey Indexes** for arrays, **Partial Indexes** to conserve RAM, **TTL Indexes** for auto-expiration, and **Text Indexes** for search.

Next: [Aggregation Pipeline: `$match`, `$group`, `$lookup`, `$unwind`, and `$facet`](/en/blog/mongodb-dasar-05-aggregation-pipeline).
