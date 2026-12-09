---
title: "Pengenalan MongoDB: Document Database, BSON, dan Setup Docker Compose"
---

# Pengenalan MongoDB: Document Database, BSON, dan Setup Docker Compose

Tidak semua data di dunia nyata cocok dipaksa ke dalam tabel kaku dengan puluhan `JOIN` dan kolom `NULL`. Katalog produk e-commerce multi-kategori (laptop punya RAM/CPU, sepatu punya ukuran/warna, buku punya ISBN/halaman), konten CMS, atau event log jauh lebih alami disimpan sebagai dokumen fleksibel. Di seri 8 bagian zero to hero ini, kita belajar **MongoDB 7 dijalankan di Docker Compose**, mulai dari CRUD, data modeling, ESR Indexing, Aggregation Pipeline, hingga membangun **studi kasus nyata Katalog E-Commerce & Sistem Review dengan ACID Multi-Document Transactions dan Change Streams** menggunakan Go (`mongo-driver`).

## Apa Itu MongoDB dan Kapan Memilihnya Dibanding PostgreSQL?

**MongoDB** adalah **NoSQL Document Database** yang menyimpan data dalam format **BSON (Binary JSON)** di dalam **Collection** (setara tabel) dan **Document** (setara baris). BSON memperkaya JSON biasa dengan tipe data penting seperti `ObjectId`, `Date`, `Decimal128`, `Int64`, dan biner.

Perbandingan cepat kapan memakai MongoDB vs PostgreSQL:

| Kebutuhan | MongoDB | PostgreSQL |
|---|---|---|
| Katalog produk multi-kategori dengan atribut dinamis, CMS, profil nested | Sangat alami & cepat dibaca dalam 1 query | Butuh banyak tabel EAV atau kolom JSONB |
| Transaksi keuangan kompleks dengan relasi ketat lintas banyak tabel | Mendukung ACID (Replica Set), tetapi bukan kekuatan utamanya | Ideal (Double-Entry Ledger, FK ketat) |
| Skema data sering berevolusi cepat | Fleksibel (bisa dijaga dengan `$jsonSchema`) | Memerlukan `ALTER TABLE` migration |
| Scaling baca/tulis horizontal (Sharding) | Bawaan native di MongoDB | Memerlukan ekstensi / arsitektur tambahan |

## Menjalankan MongoDB 7 dan Mongo Express dengan Docker Compose

Kita menggunakan image resmi **`mongo:7`** bersama **Mongo Express** (GUI web ringan di port `8082` untuk melihat database, collection, dan dokumen secara visual).

Buat file `docker-compose.yml`:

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

Jalankan container dan pastikan statusnya `healthy`:

```bash
docker compose up -d
docker compose ps
```

Buka **Mongo Express** di `http://localhost:8082` (login `admin` / `secret123`).

## Memulai dengan `mongosh` di Dalam Container

Masuk ke shell interaktif resmi **`mongosh`**:

```bash
docker exec -it learn_mongodb mongosh -u admin -p secret123 --authenticationDatabase admin
```

Uji perintah dasar pertama:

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

Perhatikan bagaimana MongoDB otomatis menambahkan field **`_id: ObjectId(...)`** yang unik secara global (berisi timestamp 4-byte di awalnya sehingga bisa diurutkan berdasarkan waktu pembuatan!).

## Referensi Dokumentasi Resmi

- [Dokumentasi Resmi MongoDB Manual](https://www.mongodb.com/docs/manual/)
- [MongoDB Shell (`mongosh`) Reference](https://www.mongodb.com/docs/mongodb-shell/)
- [Official `mongo` Docker Image](https://hub.docker.com/_/mongo)

## Challenge

### Challenge 1: Simpan 2 Produk Berbeda Kategori dengan Struktur `specs` Dinamis

Di `mongosh`, tambahkan 1 produk kategori `"fashion"` (`specs: { size: "42", color: "black", material: "leather" }`) ke collection `products` yang sama dengan produk laptop tadi, lalu tampilkan semua dokumen.

<details>
<summary>Lihat solusi</summary>

```javascript
use ecommerce
db.products.insertOne({
  sku: "SHOE-RUN-42",
  name: "Sepatu Lari Ultra",
  category: "fashion",
  price: 899000,
  specs: { size: "42", color: "black", material: "mesh" },
  tags: ["sepatu", "olahraga"],
  created_at: new Date()
})

db.products.find()
```

Kedua dokumen hidup harmonis di satu collection `products` tanpa perlu membuat kolom `ram_gb` bernilai `NULL` pada produk sepatu!

</details>

### Challenge 2: Ekstrak Timestamp dari `ObjectId`

Bagaimana cara melihat waktu pembuatan asli sebuah dokumen langsung dari field `_id` di `mongosh`?

<details>
<summary>Lihat solusi</summary>

```javascript
const doc = db.products.findOne({ sku: "LAPTOP-PRO-14" })
doc._id.getTimestamp()
```

Method `.getTimestamp()` membaca 4 byte pertama dari `ObjectId` dan mengembalikan waktu UTC pembuatannya.

</details>

## Ringkasan

- MongoDB menyimpan dokumen BSON fleksibel yang sangat cocok untuk data nested dan katalog multi-kategori.
- Docker Compose dengan `mongo:7` + `mongo-express` memberi lingkungan lokal siap pakai dengan autentikasi dan volume persisten.
- Setiap dokumen otomatis memiliki `_id` (`ObjectId`) unik yang sudah menyematkan timestamp pembuatan.

Lanjut ke [CRUD Lengkap dan Query Operators di MongoDB (`$eq`, `$in`, `$elemMatch`, `$set`, `$inc`)](/blog/mongodb-dasar-02-crud-query-operators).
