---
title: "Replica Set di Docker Compose, Backup (mongodump), Monitoring, dan Best Practices Produksi"
---

# Replica Set di Docker Compose, Backup (`mongodump`), Monitoring, dan Best Practices Produksi

Di bagian penutup seri **MongoDB Zero to Hero** ini, kita mengemas seluruh studi kasus (**MongoDB 7 Replica Set `--replSet rs0` + Mongo Express + Go Catalog & Review API**) dalam satu `docker-compose.yml` agar **ACID Transactions** dan **Change Streams** langsung berjalan di Docker, mempraktikkan **Backup & Restore (`mongodump` / `mongorestore`)**, memantau performa, serta merangkum best practices produksi.

## 1. Full-Stack `docker-compose.yml` (MongoDB 7 Replica Set + Go API)

Agar transaksi ACID dan Change Streams aktif di lingkungan Docker lokal, kita menjalankan MongoDB dengan flag `--replSet rs0` dan menginisialisasi `rs.initiate(...)` secara otomatis lewat healthcheck / init service:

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

> **Catatan keamanan produksi**: di produksi wajib aktifkan autentikasi (`--auth`) bersama file `--keyFile` untuk komunikasi antar-node Replica Set, serta jangan expose port `27017` ke publik!

Jalankan seluruh stack dan pantau log Change Stream:

```bash
docker compose up -d --build
docker compose logs -f catalog-api
```

Setiap kali kamu mengirim `POST /api/v1/products/:id/reviews`, log `catalog-api` langsung menampilkan output `[ChangeStream] op=update ... rating_avg=...` secara real-time!

## 2. Backup dan Restore dengan `mongodump` & `mongorestore`

Gunakan opsi `--gzip --archive` agar backup tersimpan ringkas dalam satu file terkompresi:

```bash
mkdir -p backups

# Backup database ecommerce ke satu file .gz di host
docker exec catalog_mongodb mongodump \
  --db=ecommerce \
  --gzip --archive > backups/ecommerce_$(date +%Y%m%d_%H%M).gz

# Uji restore ke database uji `ecommerce_restore_test`
docker exec -i catalog_mongodb mongorestore \
  --nsFrom="ecommerce.*" \
  --nsTo="ecommerce_restore_test.*" \
  --gzip --archive < backups/ecommerce_20261209_1400.gz
```

## 3. Monitoring Performa: Database Profiler, `$indexStats`, dan `currentOp`

Jalankan langsung lewat `mongosh`:

```javascript
use ecommerce

// 1. Aktifkan slow query profiler (> 100ms)
db.setProfilingLevel(1, { slowms: 100 })

// 2. Lihat 10 query paling lambat terakhir
db.system.profile.find().sort({ millis: -1 }).limit(10)

// 3. Cek statistik penggunaan index (cari index yang ops == 0 untuk dibuang)
db.products.aggregate([{ $indexStats: {} }])

// 4. Cek operasi aktif yang sedang berjalan terlalu lama (> 5 detik)
db.currentOp({ active: true, secs_running: { $gt: 5 } })

// 5. Cek ukuran collection dan total ukuran index
db.products.stats({ scale: 1024 * 1024 }) // dalam MB
```

## 4. Best Practices Produksi MongoDB

1. **Minimal 3-Node Replica Set untuk High Availability**: arsitektur 1 Primary + 2 Secondary menjamin failover otomatis bila 1 node mati tanpa kehilangan kuorum.
2. **Gunakan `writeConcern: "majority"` untuk Data Kritis**: memastikan penulisan telah direplikasi ke mayoritas node sebelum sukses dikembalikan ke aplikasi (mencegah rollback saat failover).
3. **Jaga Working Set Muat di RAM WiredTiger**: MongoDB paling cepat saat seluruh index aktif dan dokumen yang sering diakses muat di cache WiredTiger (secara default ~50% RAM minus 1 GB).
4. **Hindari Unbounded Arrays & Deep Skip Pagination**: jangan biarkan array di dalam dokumen tumbuh tak terbatas, dan untuk halaman sangat dalam (`skip(100000)`), ganti dengan **Cursor/Keyset Pagination** (`{ _id: { $gt: lastID } }`)!
5. **Keamanan Ketat**: aktifkan RBAC (user khusus per aplikasi dengan role `readWrite` hanya ke database miliknya), enkripsi TLS/SSL, dan private VPC network.

## Referensi Dokumentasi Resmi

- [MongoDB Replica Set Deployment](https://www.mongodb.com/docs/manual/replication/)
- [MongoDB Database Tools (`mongodump` / `mongorestore`)](https://www.mongodb.com/docs/database-tools/)
- [MongoDB Production Notes & Checklist](https://www.mongodb.com/docs/manual/administration/production-notes/)

## Challenge

### Challenge 1: Verifikasi Status Replica Set di `mongosh`

Setelah menjalankan `docker compose up -d`, cek status Replica Set `rs0` lewat `mongosh` dan pastikan `myState` bernilai `1` (`PRIMARY`).

<details>
<summary>Lihat solusi</summary>

```bash
docker exec -it catalog_mongodb mongosh --eval "rs.status().members.map(m => ({ name: m.name, stateStr: m.stateStr }))"
```

Output akan menampilkan `[{ name: 'mongodb:27017', stateStr: 'PRIMARY' }]`, menandakan Replica Set aktif dan siap untuk ACID Transactions & Change Streams.

</details>

### Challenge 2: Ganti `skip(50000)` dengan Keyset Pagination

Bagaimana menulis query halaman berikutnya pada collection `products` diurutkan berdasarkan `_id` naik tanpa menggunakan `.skip(50000)` yang lambat?

<details>
<summary>Lihat solusi</summary>

Kirim `_id` terakhir dari halaman sebelumnya (`lastId`), lalu filter memakai `$gt`:

```javascript
db.products.find({
  is_active: true,
  _id: { $gt: ObjectId("6756a1234567890abcdef123") }
}).sort({ _id: 1 }).limit(12)
```

Keyset pagination langsung melompat di B-Tree index dalam waktu konstan `O(log N)` untuk halaman ke-1 maupun halaman ke-5.000!

</details>

## Ringkasan

- Menjalankan MongoDB 7 dalam mode **Replica Set (`--replSet rs0`)** di Docker Compose mengaktifkan fitur kelas enterprise: **ACID Multi-Document Transactions** dan **Change Streams**.
- Gunakan `mongodump --gzip --archive` dan rutin uji `mongorestore` ke database terpisah.
- Pantau slow queries via Database Profiler & `$indexStats`, jaga working set muat di RAM, dan pakai 3-node Replica Set + `writeConcern: "majority"` + RBAC/TLS di produksi.
