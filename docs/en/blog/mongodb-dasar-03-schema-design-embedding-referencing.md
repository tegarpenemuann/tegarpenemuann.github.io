---
title: "MongoDB Data Modeling: Embedding vs Referencing, Schema Validation, and Design Patterns"
---

# MongoDB Data Modeling: Embedding vs Referencing, Schema Validation, and Design Patterns

The biggest mistake SQL developers make when adopting MongoDB is either blindly copying 3NF (splitting data across 15 collections and running heavy `$lookup` joins) or swinging to the opposite extreme by embedding **everything** into one document until it hits the **16 MB BSON document limit**! In this part we cover core MongoDB data modeling principles and production patterns.

## The Golden Rule: "Data That Is Accessed Together Should Be Stored Together"

In MongoDB, document structure is driven by your **application's query access patterns**, not purely academic normalization.

### When to Embed (Nested Documents)

Choose **Embedding** for **1-to-1** and **1-to-Few** relationships (small, bounded arrays such as < 100 items):
- Shipping address snapshotted inside an order.
- Product `specs` and color/size `variants`.
- **Pros**: single read retrieves everything; single-document writes are **100% atomic** without multi-document transactions!

### When to Reference (Separate Collection + `ObjectId`)

Choose **Referencing** for **1-to-Many (unbounded) / 1-to-Squillions** or **Many-to-Many** relationships:
- **Product reviews** (one viral product can accumulate 50,000 reviews -> **NEVER embed a `reviews` array inside `products`** or the document will bloat past 16 MB!).
- **Activity logs / financial transaction history**.

## Production Schema Design Patterns

### 1. Computed Pattern (Precompute Expensive Aggregations)

Instead of computing `AVG(rating)` across 50,000 reviews every time a shopper views a product page, store the precomputed summary directly on the `products` document:

```javascript
// Collection: products
{
  _id: ObjectId("..."),
  sku: "LAPTOP-PRO-14",
  name: "Laptop Pro 14",
  price: 18500000,
  rating_sum: 475,       // Computed Pattern!
  review_count: 100,
  rating_avg: 4.75,      // O(1) read without scanning reviews!
  specs: { cpu: "M3 Pro", ram_gb: 16 },
  variants: [
    { sku_variant: "LP14-SLV", color: "silver", stock: 12 }
  ]
}

// Collection: reviews (Referencing product_id)
{
  _id: ObjectId("..."),
  product_id: ObjectId("..."),
  user_name: "Andi Pratama", // Extended Reference Pattern (avoids $lookup to users!)
  rating: 5,
  comment: "Blazing fast for Go and Docker workloads!",
  created_at: ISODate("2026-12-09T07:00:00Z")
}
```

### 2. Extended Reference Pattern

Copy the 1-2 frequently displayed fields (like `user_name` inside `reviews`) so listing the latest 20 reviews needs zero `$lookup` joins to `users`.

## Enforcing Data Integrity with `$jsonSchema` Validation

"Flexible schema" does not mean messy data! MongoDB enforces **JSON Schema Validation** natively at the collection level:

```javascript
db.createCollection("reviews", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["product_id", "user_id", "user_name", "rating", "created_at"],
      properties: {
        product_id: { bsonType: "objectId" },
        user_id: { bsonType: "string", minLength: 1 },
        user_name: { bsonType: "string", minLength: 2 },
        rating: { bsonType: "int", minimum: 1, maximum: 5 },
        comment: { bsonType: "string", maxLength: 1000 },
        created_at: { bsonType: "date" }
      }
    }
  },
  validationAction: "error" // reject any write violating the schema!
})
```

If an app mistakenly sends `rating: 9`, MongoDB rejects it immediately with `Document failed validation`!

## Official Documentation References

- [MongoDB Data Modeling Guide](https://www.mongodb.com/docs/manual/data-modeling/)
- [MongoDB Schema Validation (`$jsonSchema`)](https://www.mongodb.com/docs/manual/core/schema-validation/)
- [Building with Patterns: A Summary (MongoDB Official Blog)](https://www.mongodb.com/blog/post/building-with-patterns-a-summary)

## Challenges

### Challenge 1: Choose Embed vs Reference for 3 Real-World Cases

Decide whether each relationship should be **Embedded** or **Referenced**:
1. Shipping address inside `orders`.
2. Comments on a viral social media post (could reach 100,000 comments).
3. 3 to 6 color variants on a `products` document.

<details>
<summary>Show solution</summary>

1. **Shipping address in `orders` -> Embed**: 1-to-1 and must remain an immutable historical snapshot (editing a user's profile address later must never alter past orders!).
2. **Comments on a viral post -> Reference**: unbounded array that would eventually exceed 16 MB; store in a separate `comments` collection indexed by `post_id`.
3. **3-6 product variants -> Embed**: bounded 1-to-Few relationship always rendered together on the product detail page.

</details>

### Challenge 2: Test the `$jsonSchema` Validator in `mongosh`

After creating `reviews` with the validator above, attempt an `insertOne` with `rating: NumberInt(6)` and observe MongoDB's response.

<details>
<summary>Show solution</summary>

```javascript
db.reviews.insertOne({
  product_id: new ObjectId(),
  user_id: "usr-1",
  user_name: "Tegar",
  rating: NumberInt(6),
  comment: "Should be rejected",
  created_at: new Date()
})
```

MongoDB throws `MongoServerError: Document failed validation` because `rating` exceeds `maximum: 5`.

</details>

## Summary

- **Embed** bounded 1-to-1 / 1-to-Few data read together, and **Reference** unbounded relationships (avoid unbounded arrays!).
- Combine the **Computed Pattern** (`rating_avg`, `review_count`) and **Extended Reference Pattern** to eliminate expensive `$lookup` calls on high-traffic pages.
- Apply **`$jsonSchema` validators** to enforce strict types and boundaries directly in MongoDB.

Next: [Indexing and Query Optimization: Compound Indexes (ESR Rule), Multikey, TTL, Text Indexes, and `explain()`](/en/blog/mongodb-dasar-04-indexing-explain-ttl-text).
