---
title: "Complete CRUD and Query Operators in MongoDB ($eq, $in, $elemMatch, $set, $inc)"
---

# Complete CRUD and Query Operators in MongoDB (`$eq`, `$in`, `$elemMatch`, `$set`, `$inc`)

MongoDB's strength goes far beyond storing JSON documents: it filters deeply nested fields, queries array elements precisely, and applies **atomic partial updates** directly on the server without pulling full documents into application memory. In this part we practice all essential CRUD operations and operators in `mongosh`.

## 1. Create (`insertOne` & `insertMany`)

```javascript
db.products.insertMany([
  {
    sku: "KEY-MECH-75",
    name: "Mechanical Keyboard 75%",
    category: "electronics",
    price: 750000,
    stock: 25,
    tags: ["keyboard", "mechanical", "rgb"],
    variants: [
      { color: "black", switch: "brown", stock: 15 },
      { color: "white", switch: "red", stock: 10 }
    ]
  },
  {
    sku: "MOUSE-AIR-X",
    name: "Wireless Mouse Air X",
    category: "electronics",
    price: 450000,
    stock: 40,
    tags: ["mouse", "wireless"],
    variants: [
      { color: "black", dpi: 16000, stock: 40 }
    ]
  }
])
```

## 2. Read (`find`, Projection, Sort, Pagination, and Query Operators)

Common comparison and logical operators:

```javascript
// Find electronics priced 400k - 1M, returning only name, price, and sku
db.products.find(
  {
    category: "electronics",
    price: { $gte: 400000, $lte: 1000000 }
  },
  { name: 1, price: 1, sku: 1, _id: 0 } // Projection: 1 = include, 0 = exclude
).sort({ price: 1 }).skip(0).limit(10)

// $in and $or operators
db.products.find({
  $or: [
    { category: { $in: ["electronics", "accessories"] } },
    { tags: "workstation" }
  ]
})
```

### Querying Arrays of Objects with `$elemMatch`

Be careful when filtering arrays of objects like `variants`!
- `{ "variants.color": "white", "variants.stock": { $gte: 12 } }` is **WRONG** if both conditions must match the same element (it matches if element 1 is `white` and element 2 has `stock: 15`!).
- Always use **`$elemMatch`** to require all conditions on the **same array element**:

```javascript
db.products.find({
  variants: {
    $elemMatch: { color: "white", stock: { $gte: 5 } }
  }
})
```

## 3. Atomic Updates (`$set`, `$inc`, `$push`, `$addToSet`, `$pull`, `upsert`)

Never replace an entire document when changing a single field; use atomic update operators:

```javascript
// 1. $set (update field) + $inc (atomically increment/decrement numbers!)
db.products.updateOne(
  { sku: "KEY-MECH-75", stock: { $gte: 1 } },
  {
    $inc: { stock: -1 },
    $set: { updated_at: new Date() }
  }
)

// 2. $addToSet (append to array only if not already present -> deduplicated!)
db.products.updateOne(
  { sku: "KEY-MECH-75" },
  { $addToSet: { tags: "hot-deal" } }
)

// 3. $pull (remove matching elements from an array)
db.products.updateOne(
  { sku: "KEY-MECH-75" },
  { $pull: { tags: "rgb" } }
)

// 4. Upsert: update existing document or insert a new one if missing
db.daily_stats.updateOne(
  { date: "2026-12-09" },
  { $inc: { page_views: 1 } },
  { upsert: true }
)
```

### `findOneAndUpdate`: Atomically Modify and Return the Updated Document

```javascript
db.products.findOneAndUpdate(
  { sku: "MOUSE-AIR-X", stock: { $gte: 1 } },
  { $inc: { stock: -1 } },
  { returnDocument: "after" }
)
```

## 4. Delete (`deleteOne` / `deleteMany` vs Soft Delete)

```javascript
// Hard delete (use carefully!)
db.products.deleteOne({ sku: "OLD-ITEM" })

// Soft delete (safer for business/order records!)
db.products.updateOne(
  { sku: "MOUSE-AIR-X" },
  { $set: { deleted_at: new Date() } }
)
```

## Official Documentation References

- [MongoDB CRUD Operations](https://www.mongodb.com/docs/manual/crud/)
- [MongoDB Query and Projection Operators](https://www.mongodb.com/docs/manual/reference/operator/query/)
- [MongoDB Update Operators](https://www.mongodb.com/docs/manual/reference/operator/update/)

## Challenges

### Challenge 1: Atomically Decrement a Specific Variant's Stock

Write an `updateOne` query that decrements `stock` by `1` specifically for the `color: "black"` variant of `KEY-MECH-75` (only if that variant's stock is `>= 1`).

<details>
<summary>Show solution</summary>

```javascript
db.products.updateOne(
  {
    sku: "KEY-MECH-75",
    variants: { $elemMatch: { color: "black", stock: { $gte: 1 } } }
  },
  {
    $inc: { "variants.$.stock": -1, stock: -1 }
  }
)
```

The positional `$` operator automatically targets the exact `variants` array element matched by `$elemMatch`.

</details>

### Challenge 2: `$push` vs `$addToSet`

When should you choose `$addToSet` instead of `$push` when modifying `tags` or `favorite_product_ids`?

<details>
<summary>Show solution</summary>

Use **`$addToSet`** for unique sets (like `tags` or `favorite_product_ids`) so repeated calls stay idempotent without creating duplicate entries, and **`$push`** when duplicates or chronological history matter (such as an activity log).

</details>

## Summary

- Use projections (`{ field: 1 }`) to transfer only the fields your UI or service actually needs.
- Always use **`$elemMatch`** when applying multiple predicates to the same object inside an array.
- Atomic update operators (`$set`, `$inc`, `$addToSet`, `upsert`, `findOneAndUpdate`) prevent race conditions cleanly on the database server.

Next: [MongoDB Data Modeling: Embedding vs Referencing, Schema Validation, and Design Patterns](/en/blog/mongodb-dasar-03-schema-design-embedding-referencing).
