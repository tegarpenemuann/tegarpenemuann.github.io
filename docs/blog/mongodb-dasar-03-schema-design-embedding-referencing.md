---
title: "Data Modeling MongoDB: Embedding vs Referencing, Schema Validation, dan Pola Desain"
---

# Data Modeling MongoDB: Embedding vs Referencing, Schema Validation, dan Pola Desain

Kesalahan terbesar developer SQL yang baru pindah ke MongoDB adalah langsung meniru 3NF (memecah semuanya ke 15 collection lalu melakukan banyak `$lookup`), atau sebaliknya menyatukan **semuanya** ke dalam satu dokumen sampai menyentuh batas ukuran **16 MB per dokumen**! Di bagian ini kita mempelajari prinsip utama Data Modeling MongoDB agar aplikasi cepat sekaligus skalabel.

## Aturan Utama: "Data yang Dibaca Bersama, Disimpan Bersama"

Di MongoDB, kita mendesain struktur dokumen berdasarkan **pola akses query aplikasi (access patterns)**, bukan sekadar normalisasi akademis.

### Kapan Memilih Embedding (Dokumen Bersarang)?

Pilih **Embedding** untuk relasi **1-to-1** dan **1-to-Few** (jumlah elemen kecil dan terbatas, misal < 100 item):
- Alamat pengiriman di dalam order (sebagai snapshot historis).
- Spesifikasi produk (`specs`) dan daftar varian warna/ukuran (`variants`).
- **Kelebihan**: 1 kali baca langsung dapat semua data; update dalam 1 dokumen otomatis **100% atomik** tanpa transaksi multi-dokumen!

### Kapan Memilih Referencing (Simpan `ObjectId` Terpisah)?

Pilih **Referencing** untuk relasi **1-to-Many besar / 1-to-Squillions** (tumbuh tanpa batas) atau **Many-to-Many**:
- **Review produk** (satu produk viral bisa punya 50.000 review -> **JANGAN pernah embed array `reviews` di dalam dokumen `product`**! Dokumen akan membengkak dan melampaui batas 16 MB!).
- **Log aktivitas / histori transaksi user**.

## Pola Desain Produksi MongoDB (Schema Design Patterns)

### 1. Computed Pattern (Hitung Agregasi di Muka)

Daripada menghitung `AVG(rating)` dari 50.000 review setiap kali user membuka halaman produk, simpan hasil ringkasnya langsung di dokumen `products`:

```javascript
// Collection: products
{
  _id: ObjectId("..."),
  sku: "LAPTOP-PRO-14",
  name: "Laptop Pro 14",
  price: 18500000,
  rating_sum: 475,       // Computed Pattern!
  review_count: 100,
  rating_avg: 4.75,      // langsung terbaca O(1) tanpa scan collection reviews!
  specs: { cpu: "M3 Pro", ram_gb: 16 },
  variants: [
    { sku_variant: "LP14-SLV", color: "silver", stock: 12 }
  ]
}

// Collection: reviews (Referencing product_id)
{
  _id: ObjectId("..."),
  product_id: ObjectId("..."),
  user_name: "Andi Pratama", // Extended Reference Pattern (duplikasi ringan agar tak perlu $lookup users!)
  rating: 5,
  comment: "Sangat cepat untuk compile Go dan Docker!",
  created_at: ISODate("2026-12-09T07:00:00Z")
}
```

### 2. Extended Reference Pattern

Menyalin 1-2 field yang paling sering ditampilkan bersama (seperti `user_name` di dokumen `reviews`) sehingga menampilkan 20 review terbaru tidak perlu melakukan `$lookup` ke collection `users`.

## Menjaga Integritas Data dengan `$jsonSchema` Validation

"Schema-less" bukan berarti data boleh berantakan! MongoDB mendukung **JSON Schema Validation** langsung di level collection:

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
  validationAction: "error" // tolak insert/update yang melanggar aturan!
})
```

Jika aplikasi tidak sengaja mengirim `rating: 9`, MongoDB langsung menolaknya dengan error `Document failed validation`!

## Referensi Dokumentasi Resmi

- [MongoDB Data Modeling Guide](https://www.mongodb.com/docs/manual/data-modeling/)
- [MongoDB Schema Validation (`$jsonSchema`)](https://www.mongodb.com/docs/manual/core/schema-validation/)
- [Building with Patterns: A Summary (MongoDB Official Blog)](https://www.mongodb.com/blog/post/building-with-patterns-a-summary)

## Challenge

### Challenge 1: Putuskan Embed vs Reference untuk 3 Kasus Nyata

Tentukan apakah relasi berikut sebaiknya **Embed** atau **Reference**:
1. Alamat pengiriman di dalam dokumen `orders`.
2. Komentar pada sebuah postingan media sosial viral (bisa mencapai 100.000 komentar).
3. 3 sampai 6 varian warna pada sebuah dokumen `products`.

<details>
<summary>Lihat solusi</summary>

1. **Alamat pengiriman di `orders` -> Embed**: bersifat 1-to-1 dan harus menjadi snapshot permanen (jika user mengubah alamat profilnya bulan depan, alamat pengiriman order lama tidak boleh ikut berubah!).
2. **Komentar postingan viral -> Reference**: bersifat *unbounded array* (bisa melampaui 16 MB jika di-embed); simpan di collection `comments` dengan `post_id` ter-index.
3. **3-6 varian produk -> Embed**: bersifat 1-to-Few (jumlah sangat terbatas) dan selalu dibaca bersama halaman detail produk.

</details>

### Challenge 2: Uji `$jsonSchema` Validator di `mongosh`

Setelah membuat collection `reviews` dengan validator di atas, coba jalankan `insertOne` dengan `rating: NumberInt(6)` dan perhatikan respons MongoDB.

<details>
<summary>Lihat solusi</summary>

```javascript
db.reviews.insertOne({
  product_id: new ObjectId(),
  user_id: "usr-1",
  user_name: "Tegar",
  rating: NumberInt(6),
  comment: "Harus ditolak",
  created_at: new Date()
})
```

MongoDB mengembalikan `MongoServerError: Document failed validation` karena `rating` melebihi `maximum: 5`.

</details>

## Ringkasan

- Gunakan **Embedding** untuk relasi 1-to-1 / 1-to-Few yang selalu dibaca bersama, dan **Referencing** untuk relasi yang tumbuh tanpa batas (hindari *unbounded arrays*!).
- Terapkan **Computed Pattern** (`rating_avg`, `review_count`) dan **Extended Reference Pattern** untuk menghindari `$lookup` mahal pada halaman ramai.
- Pasang **`$jsonSchema` validator** agar konsistensi tipe dan aturan data tetap terjaga di level database.

Lanjut ke [Indexing dan Optimasi Query: Compound Index (ESR Rule), Multikey, TTL, Text Index, dan `explain()`](/blog/mongodb-dasar-04-indexing-explain-ttl-text).
