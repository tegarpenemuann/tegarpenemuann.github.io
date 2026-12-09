---
title: "Replica Set in Docker Compose, Backup (mongodump), Monitoring, and Production Best Practices"
---

# Replica Set in Docker Compose, Backup (`mongodump`), Monitoring, and Production Best Practices

In the final part of this **MongoDB Zero to Hero** series, we launch the entire case study (**MongoDB 7 Replica Set `--replSet rs0` + Mongo Express + Go Catalog & Review API**) via one `docker-compose.yml` so **ACID Transactions** and **Change Streams** work out of the box in Docker, cover **Backup & Restore (`mongodump` / `mongorestore`)**, inspect performance metrics, and summarize production best practices.

## 1. Full-Stack `docker-compose.yml` (MongoDB 7 Replica Set + Go API)

Running MongoDB with `--replSet rs0` and initializing `rs.initiate(...)` automatically inside the healthcheck enables ACID Multi-Document Transactions and Change Streams in local Docker:

```yaml
services:
  mongodb:
    image: mongo:7
    container_name: catalog_mongodb
    restart: unless-stopped
    command: ["mongod", "--replSet", "rs0", "--bind_ip_all"]
    ports:
      - "27017:27017"
    volumes:
      - mongo_rs_data:/data/db
    healthcheck:
      test: >
        mongosh --quiet --eval "
          try {
            rs.status().ok
          } catch (e) {
            rs.initiate({ _id: 'rs0', members: [{ _id: 0, host: 'mongodb:27017' }] }).ok
          }
        "
      interval: 10s
      timeout: 5s
      retries: 10

  mongo-express:
    image: mongo-express:1.0.2-20-alpine3.19
    container_name: catalog_mongo_express
    restart: unless-stopped
    ports:
      - "8082:8081"
    depends_on:
      mongodb:
        condition: service_healthy
    environment:
      ME_CONFIG_MONGODB_URL: mongodb://mongodb:27017/?replicaSet=rs0
      ME_CONFIG_BASICAUTH_USERNAME: ${ME_USER:-admin}
      ME_CONFIG_BASICAUTH_PASSWORD: ${ME_PASS:-secret123}

  catalog-api:
    build: .
    container_name: catalog_api
    restart: unless-stopped
    depends_on:
      mongodb:
        condition: service_healthy
    environment:
      MONGO_URI: mongodb://mongodb:27017/?replicaSet=rs0
      MONGO_DB: ecommerce
    ports:
      - "8080:8080"

volumes:
  mongo_rs_data:
```

> **Production security note**: in production always enable authentication (`--auth`) with a shared `--keyFile` across Replica Set members and never expose port `27017` to the public internet!

Start the stack and follow Change Stream logs:

```bash
docker compose up -d --build
docker compose logs -f catalog-api
```

Whenever you submit `POST /api/v1/products/:id/reviews`, `catalog-api` immediately logs `[ChangeStream] op=update ... rating_avg=...` in real time!

## 2. Backup and Restore with `mongodump` & `mongorestore`

Use `--gzip --archive` to create compact single-file backups:

```bash
mkdir -p backups

# Dump the ecommerce database into a compressed host archive
docker exec catalog_mongodb mongodump \
  --db=ecommerce \
  --gzip --archive > backups/ecommerce_$(date +%Y%m%d_%H%M).gz

# Verify restore into an isolated test database `ecommerce_restore_test`
docker exec -i catalog_mongodb mongorestore \
  --nsFrom="ecommerce.*" \
  --nsTo="ecommerce_restore_test.*" \
  --gzip --archive < backups/ecommerce_20261209_1400.gz
```

## 3. Performance Monitoring: Database Profiler, `$indexStats`, and `currentOp`

Run diagnostics directly in `mongosh`:

```javascript
use ecommerce

// 1. Enable slow query profiler (> 100ms)
db.setProfilingLevel(1, { slowms: 100 })

// 2. Inspect the 10 slowest recent queries
db.system.profile.find().sort({ millis: -1 }).limit(10)

// 3. Check index usage stats (spot unused indexes with ops == 0)
db.products.aggregate([{ $indexStats: {} }])

// 4. Inspect long-running active operations (> 5 seconds)
db.currentOp({ active: true, secs_running: { $gt: 5 } })

// 5. Inspect collection and total index size (in MB)
db.products.stats({ scale: 1024 * 1024 })
```

## 4. Production Best Practices for MongoDB

1. **Minimum 3-Node Replica Set for High Availability**: 1 Primary + 2 Secondaries guarantees automatic failover without losing quorum when 1 node fails.
2. **Use `writeConcern: "majority"` for Critical Writes**: ensures acknowledged writes survive primary failover without rollback.
3. **Fit Your Working Set Inside WiredTiger RAM**: MongoDB performs best when active indexes and hot documents fit comfortably inside the WiredTiger cache (defaults to ~50% of RAM minus 1 GB).
4. **Avoid Unbounded Arrays & Deep Skip Pagination**: cap embedded arrays and replace deep `.skip(100000)` queries with **Keyset/Cursor Pagination** (`{ _id: { $gt: lastID } }`)!
5. **Lock Down Security**: enforce RBAC (dedicated least-privilege `readWrite` users per database), TLS/SSL encryption, and private VPC networking.

## Official Documentation References

- [MongoDB Replica Set Deployment](https://www.mongodb.com/docs/manual/replication/)
- [MongoDB Database Tools (`mongodump` / `mongorestore`)](https://www.mongodb.com/docs/database-tools/)
- [MongoDB Production Notes & Checklist](https://www.mongodb.com/docs/manual/administration/production-notes/)

## Challenges

### Challenge 1: Verify Replica Set Status in `mongosh`

After running `docker compose up -d`, inspect the `rs0` Replica Set status via `mongosh` and confirm the node reports `stateStr: "PRIMARY"`.

<details>
<summary>Show solution</summary>

```bash
docker exec -it catalog_mongodb mongosh --eval "rs.status().members.map(m => ({ name: m.name, stateStr: m.stateStr }))"
```

The output prints `[{ name: 'mongodb:27017', stateStr: 'PRIMARY' }]`, confirming ACID Transactions and Change Streams are ready.

</details>

### Challenge 2: Replace `skip(50000)` with Keyset Pagination

Write a query to fetch the next 12 active products sorted by ascending `_id` without using slow `.skip(50000)`.

<details>
<summary>Show solution</summary>

Pass the last `_id` from the previous page (`lastId`) and filter with `$gt`:

```javascript
db.products.find({
  is_active: true,
  _id: { $gt: ObjectId("6756a1234567890abcdef123") }
}).sort({ _id: 1 }).limit(12)
```

Keyset pagination seeks straight into the B-Tree index in `O(log N)` time whether you are on page 1 or page 5,000!

</details>

## Summary

- Running MongoDB 7 as a **Replica Set (`--replSet rs0`)** in Docker Compose unlocks **ACID Multi-Document Transactions** and **Change Streams**.
- Use `mongodump --gzip --archive` and periodically test `mongorestore` into a separate database.
- Monitor slow queries via the Database Profiler & `$indexStats`, keep your working set in RAM, and deploy a 3-node Replica Set with `writeConcern: "majority"` and RBAC/TLS in production.
