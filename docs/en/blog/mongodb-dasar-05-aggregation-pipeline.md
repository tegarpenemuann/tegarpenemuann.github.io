---
title: "Aggregation Pipeline: $match, $group, $lookup, $unwind, and $facet"
---

# Aggregation Pipeline: `$match`, `$group`, `$lookup`, `$unwind`, and `$facet`

The **Aggregation Pipeline** is MongoDB's built-in analytics and transformation engine, modeled like a *Unix pipe*: documents flow through sequential stages where each stage's output feeds the next. In this part we master the essential stages (`$match`, `$group`, `$unwind`, `$lookup`, `$facet`) using real e-commerce queries.

## 1. Performance Rule #1: Put `$match` First!

Place `$match` (and `$sort` when applicable) at the beginning of the pipeline so MongoDB uses **Indexes (`IXSCAN`)** and filters out irrelevant documents before expensive `$group` or `$lookup` stages:

```javascript
db.catalog_bench.aggregate([
  // 1. Filter early (uses index!)
  { $match: { is_active: true, price: { $gte: 100000 } } },
  // 2. Group by category and compute summary metrics
  {
    $group: {
      _id: "$category",
      total_products: { $sum: 1 },
      avg_price: { $avg: "$price" },
      min_price: { $min: "$price" },
      max_price: { $max: "$price" }
    }
  },
  // 3. Sort by highest average price
  { $sort: { avg_price: -1 } },
  // 4. Shape clean output with $project
  {
    $project: {
      _id: 0,
      category: "$_id",
      total_products: 1,
      avg_price: { $round: ["$avg_price", 0] },
      min_price: 1,
      max_price: 1
    }
  }
])
```

## 2. Flattening Arrays with `$unwind`

To count how many products belong to each tag (where `tags` is an array like `["electronics", "promo"]`), use **`$unwind`** to emit one document per array element and then `$group`:

```javascript
db.catalog_bench.aggregate([
  { $match: { is_active: true } },
  { $unwind: "$tags" },
  {
    $group: {
      _id: "$tags",
      product_count: { $sum: 1 }
    }
  },
  { $sort: { product_count: -1 } },
  { $limit: 10 }
])
```

## 3. Joining Collections Safely with `$lookup` (Left Outer Join)

Fetch a product along with its **latest 3 reviews** using a sub-pipeline inside `$lookup` so you never pull 50,000 reviews at once:

```javascript
db.products.aggregate([
  { $match: { sku: "LAPTOP-PRO-14" } },
  {
    $lookup: {
      from: "reviews",
      let: { pid: "$_id" },
      pipeline: [
        { $match: { $expr: { $eq: ["$product_id", "$$pid"] } } },
        { $sort: { created_at: -1 } },
        { $limit: 3 },
        { $project: { _id: 0, user_name: 1, rating: 1, comment: 1, created_at: 1 } }
      ],
      as: "latest_reviews"
    }
  }
])
```

> **Ensure `reviews` has an index on `{ product_id: 1, created_at: -1 }`** so `$lookup` completes in milliseconds!

## 4. E-Commerce Catalog Superpower: `$facet` (Pagination + Count + Sidebar Filters in 1 Query!)

On a real e-commerce search page, the frontend needs **3 outputs at once**:
1. The current page of 12 products (`items`).
2. The total matching document count for pagination controls (`total`).
3. Category counts for sidebar filter chips (`categories`).

With **`$facet`**, MongoDB computes all three in a **single database round-trip**!

```javascript
db.catalog_bench.aggregate([
  { $match: { is_active: true, price: { $lte: 2000000 } } },
  {
    $facet: {
      items: [
        { $sort: { rating_avg: -1, _id: 1 } },
        { $skip: 0 },
        { $limit: 12 },
        { $project: { sku: 1, name: 1, category: 1, price: 1, rating_avg: 1 } }
      ],
      meta: [
        { $count: "total" }
      ],
      categories: [
        { $group: { _id: "$category", count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]
    }
  }
])
```

## Official Documentation References

- [MongoDB Aggregation Pipeline](https://www.mongodb.com/docs/manual/core/aggregation-pipeline/)
- [Aggregation Stage: `$lookup`](https://www.mongodb.com/docs/manual/reference/operator/aggregation/lookup/)
- [Aggregation Stage: `$facet`](https://www.mongodb.com/docs/manual/reference/operator/aggregation/facet/)

## Challenges

### Challenge 1: Compute Star Rating Breakdown (1 to 5) for a Product

Write an aggregation pipeline on `reviews` for a given `product_id` that counts how many reviews exist for each star rating (`5`, `4`, `3`, `2`, `1`), sorted from 5 stars down to 1.

<details>
<summary>Show solution</summary>

```javascript
db.reviews.aggregate([
  { $match: { product_id: ObjectId("...") } },
  {
    $group: {
      _id: "$rating",
      count: { $sum: 1 }
    }
  },
  { $sort: { _id: -1 } },
  { $project: { _id: 0, rating: "$_id", count: 1 } }
])
```

</details>

### Challenge 2: Why Is a Sub-Pipeline `$lookup` with `$limit` Much Safer?

Explain what fails with a basic `$lookup` (`localField`/`foreignField`) without `$limit` when joining `products` to `reviews`.

<details>
<summary>Show solution</summary>

If a viral product has 50,000 reviews, an unbounded `$lookup` tries to embed all 50,000 review documents into one output array (`as: "reviews"`), burning RAM and failing with the **16 MB BSON document size limit**! Bounding the join inside a sub-pipeline with `$sort` + `$limit: 3` keeps payloads tiny and fast.

</details>

## Summary

- Always place **`$match`** at the start of your pipeline so MongoDB leverages indexes early.
- Use **`$unwind`** to aggregate arrays, **`$lookup` with a bounded sub-pipeline** for safe joins, and **`$facet`** to fetch paginated items, totals, and sidebar facets in one query.

Next: [Real-World Case Study (Part 1): E-Commerce Catalog Architecture & Go Integration (`mongo-driver`)](/en/blog/mongodb-dasar-06-studi-kasus-go-katalog-produk).
