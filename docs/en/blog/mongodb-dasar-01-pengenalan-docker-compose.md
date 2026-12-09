---
title: "Getting Started with MongoDB: Document Database, BSON, and Docker Compose Setup"
---

# Getting Started with MongoDB: Document Database, BSON, and Docker Compose Setup

Not every real-world dataset fits neatly into rigid tables filled with dozens of `JOIN`s and `NULL` columns. Multi-category e-commerce catalogs (laptops need RAM/CPU, shoes need size/color, books need ISBN/pages), CMS content, and nested event payloads map far more naturally to flexible documents. In this 8-part zero to hero series, we learn **MongoDB 7 running in Docker Compose**, going from CRUD, data modeling, ESR Indexing, and Aggregation Pipelines to building a **real-world E-Commerce Catalog & Review System with ACID Multi-Document Transactions and Change Streams** in Go (`mongo-driver`).

## What Is MongoDB and When Should You Pick It Over PostgreSQL?

**MongoDB** is a **NoSQL Document Database** storing records in **BSON (Binary JSON)** inside **Collections** (analogous to tables) and **Documents** (analogous to rows). BSON extends JSON with rich native types like `ObjectId`, `Date`, `Decimal128`, `Int64`, and binary data.

Quick guide on MongoDB vs PostgreSQL:

| Use Case | MongoDB | PostgreSQL |
|---|---|---|
| Multi-category catalogs with dynamic attributes, CMS, nested profiles | Natural fit & single-query reads | Needs EAV tables or JSONB columns |
| Complex financial transactions with strict cross-table foreign keys | Supports ACID (Replica Set), not its primary sweet spot | Ideal (Double-Entry Ledger, strict FKs) |
| Rapidly evolving schemas | Flexible (enforceable via `$jsonSchema`) | Requires `ALTER TABLE` migrations |
| Horizontal write/read sharding | Built-in native sharding | Requires extensions or custom sharding |

## Running MongoDB 7 and Mongo Express with Docker Compose

Use the official **`mongo:7`** image paired with **Mongo Express** (a lightweight web GUI on port `8082` to browse databases, collections, and documents visually).

Create `docker-compose.yml`:

```yaml
services:
  mongodb:
    image: mongo:7
    container_name: learn_mongodb
    restart: unless-stopped
    environment:
      MONGO_INITDB_ROOT_USERNAME: ${MONGO_USER:-admin}
      MONGO_INITDB_ROOT_PASSWORD: ${MONGO_PASS:-secret123}
      MONGO_INITDB_DATABASE: ${MONGO_DB:-ecommerce}
    ports:
      - "27017:27017"
    volumes:
      - mongo_data:/data/db
    healthcheck:
      test: ["CMD", "mongosh", "-u", "${MONGO_USER:-admin}", "-p", "${MONGO_PASS:-secret123}", "--authenticationDatabase", "admin", "--eval", "db.adminCommand('ping')"]
      interval: 10s
      timeout: 5s
      retries: 10

  mongo-express:
    image: mongo-express:1.0.2-20-alpine3.19
    container_name: learn_mongo_express
    restart: unless-stopped
    ports:
      - "8082:8081"
    depends_on:
      mongodb:
        condition: service_healthy
    environment:
      ME_CONFIG_MONGODB_ADMINUSERNAME: ${MONGO_USER:-admin}
      ME_CONFIG_MONGODB_ADMINPASSWORD: ${MONGO_PASS:-secret123}
      ME_CONFIG_MONGODB_URL: mongodb://${MONGO_USER:-admin}:${MONGO_PASS:-secret123}@mongodb:27017/
      ME_CONFIG_BASICAUTH_USERNAME: ${ME_USER:-admin}
      ME_CONFIG_BASICAUTH_PASSWORD: ${ME_PASS:-secret123}

volumes:
  mongo_data:
```

Start the stack and verify health:

```bash
docker compose up -d
docker compose ps
```

Open **Mongo Express** at `http://localhost:8082` (sign in with `admin` / `secret123`).

## Getting Started with `mongosh` Inside the Container

Connect to the official interactive shell **`mongosh`**:

```bash
docker exec -it learn_mongodb mongosh -u admin -p secret123 --authenticationDatabase admin
```

Run your first commands:

```javascript
show dbs
use ecommerce

db.products.insertOne({
  sku: "LAPTOP-PRO-14",
  name: "Laptop Pro 14",
  category: "electronics",
  price: 18500000,
  specs: { cpu: "M3 Pro", ram_gb: 16, storage_gb: 512 },
  tags: ["laptop", "workstation", "portable"],
  created_at: new Date()
})

db.products.find().pretty()
```

Notice how MongoDB automatically injects a globally unique **`_id: ObjectId(...)`** (whose leading 4 bytes encode the creation timestamp!).

## Official Documentation References

- [MongoDB Official Manual](https://www.mongodb.com/docs/manual/)
- [MongoDB Shell (`mongosh`) Reference](https://www.mongodb.com/docs/mongodb-shell/)
- [Official `mongo` Docker Image](https://hub.docker.com/_/mongo)

## Challenges

### Challenge 1: Store Two Products from Different Categories with Dynamic `specs`

In `mongosh`, insert a `"fashion"` product (`specs: { size: "42", color: "black", material: "mesh" }`) into the same `products` collection alongside the laptop, then display all documents.

<details>
<summary>Show solution</summary>

```javascript
use ecommerce
db.products.insertOne({
  sku: "SHOE-RUN-42",
  name: "Ultra Running Shoes",
  category: "fashion",
  price: 899000,
  specs: { size: "42", color: "black", material: "mesh" },
  tags: ["shoes", "sports"],
  created_at: new Date()
})

db.products.find()
```

Both documents coexist cleanly in one `products` collection without needing unused `ram_gb: null` columns on shoes!

</details>

### Challenge 2: Extract Creation Timestamp from `ObjectId`

How do you inspect the exact creation timestamp embedded inside a document's `_id` in `mongosh`?

<details>
<summary>Show solution</summary>

```javascript
const doc = db.products.findOne({ sku: "LAPTOP-PRO-14" })
doc._id.getTimestamp()
```

`.getTimestamp()` decodes the first 4 bytes of the `ObjectId` into its UTC creation `Date`.

</details>

## Summary

- MongoDB stores flexible BSON documents tailored for nested data and multi-category catalogs.
- Docker Compose with `mongo:7` + `mongo-express` gives you an authenticated local stack with persistent volumes.
- Every document gets a unique `_id` (`ObjectId`) containing a built-in creation timestamp.

Next: [Complete CRUD and Query Operators in MongoDB (`$eq`, `$in`, `$elemMatch`, `$set`, `$inc`)](/en/blog/mongodb-dasar-02-crud-query-operators).
