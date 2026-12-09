---
title: "CRUD Lengkap dan Query Operators di MongoDB ($eq, $in, $elemMatch, $set, $inc)"
---

# CRUD Lengkap dan Query Operators di MongoDB (`$eq`, `$in`, `$elemMatch`, `$set`, `$inc`)

Kekuatan MongoDB bukan sekadar menyimpan dokumen JSON, melainkan kemampuannya melakukan filter bersarang (*nested query*), manipulasi elemen array, dan update field secara **atomik** langsung di server tanpa perlu menarik seluruh dokumen ke aplikasi. Di bagian ini kita mempraktikkan seluruh operasi CRUD dan operator query penting di `mongosh`.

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

## 2. Read (`find`, Projection, Sort, Pagination, dan Query Operators)

Operator perbandingan dan logika paling sering dipakai:

```javascript
// Cari produk electronics dengan harga 400rb - 1jt, tampilkan hanya name & price
db.products.find(
  {
    category: "electronics",
    price: { $gte: 400000, $lte: 1000000 }
  },
  { name: 1, price: 1, sku: 1, _id: 0 } // Projection: 1 = tampilkan, 0 = sembunyikan
).sort({ price: 1 }).skip(0).limit(10)

// Operator $in dan $or
db.products.find({
  $or: [
    { category: { $in: ["electronics", "accessories"] } },
    { tags: "workstation" }
  ]
})
```

### Query pada Array Objek dengan `$elemMatch`

Hati-hati saat memfilter array of objects seperti `variants`!
- `{ "variants.color": "white", "variants.stock": { $gte: 12 } }` **SALAH** untuk mencocokkan satu elemen yang sama (bisa cocok jika elemen 1 warnanya `white` dan elemen 2 stoknya `15`!).
- Gunakan **`$elemMatch`** agar kedua kondisi terpenuhi pada **elemen array yang sama**:

```javascript
db.products.find({
  variants: {
    $elemMatch: { color: "white", stock: { $gte: 5 } }
  }
})
```

## 3. Update Atomik (`$set`, `$inc`, `$push`, `$addToSet`, `$pull`, `upsert`)

Jangan pernah menimpa dokumen penuh saat hanya ingin mengubah 1 field; gunakan operator update atomik:

```javascript
// 1. $set (ubah field) + $inc (tambah/kurangi angka secara atomik!)
db.products.updateOne(
  { sku: "KEY-MECH-75", stock: { $gte: 1 } },
  {
    $inc: { stock: -1 },
    $set: { updated_at: new Date() }
  }
)

// 2. $addToSet (tambah ke array hanya jika belum ada -> anti duplikat!)
db.products.updateOne(
  { sku: "KEY-MECH-75" },
  { $addToSet: { tags: "hot-deal" } }
)

// 3. $pull (hapus elemen tertentu dari array)
db.products.updateOne(
  { sku: "KEY-MECH-75" },
  { $pull: { tags: "rgb" } }
)

// 4. Upsert: update jika ada, atau buat dokumen baru jika belum ada
db.daily_stats.updateOne(
  { date: "2026-12-09" },
  { $inc: { page_views: 1 } },
  { upsert: true }
)
```

### `findOneAndUpdate`: Ubah dan Kembalikan Dokumen Terbaru dalam 1 Operasi

```javascript
db.products.findOneAndUpdate(
  { sku: "MOUSE-AIR-X", stock: { $gte: 1 } },
  { $inc: { stock: -1 } },
  { returnDocument: "after" }
)
```

## 4. Delete (`deleteOne` / `deleteMany` vs Soft Delete)

```javascript
// Hard delete (hati-hati!)
db.products.deleteOne({ sku: "OLD-ITEM" })

// Soft delete (lebih aman untuk data bisnis/order!)
db.products.updateOne(
  { sku: "MOUSE-AIR-X" },
  { $set: { deleted_at: new Date() } }
)
```

## Referensi Dokumentasi Resmi

- [MongoDB CRUD Operations](https://www.mongodb.com/docs/manual/crud/)
- [MongoDB Query and Projection Operators](https://www.mongodb.com/docs/manual/reference/operator/query/)
- [MongoDB Update Operators](https://www.mongodb.com/docs/manual/reference/operator/update/)

## Challenge

### Challenge 1: Kurangi Stok Varian Tertentu Secara Atomik (`arrayFilters`)

Tulis query `updateOne` untuk mengurangi `stock` sebanyak `1` khusus pada varian `color: "black"` milik `KEY-MECH-75` (hanya jika stok varian tersebut `>= 1`).

<details>
<summary>Lihat solusi</summary>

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

Operator posisional `$` otomatis menunjuk tepat pada elemen array `variants` pertama yang cocok dengan `$elemMatch`.

</details>

### Challenge 2: Bedakan `$push` vs `$addToSet`

Kapan sebaiknya kamu memilih `$addToSet` dibanding `$push` saat memodifikasi array `tags` atau `favorite_product_ids`?

<details>
<summary>Lihat solusi</summary>

Gunakan **`$addToSet`** untuk daftar nilai unik (seperti `tags` atau `favorite_product_ids`) agar operasi bersifat idempotent dan tidak menghasilkan elemen kembar, sedangkan **`$push`** dipakai saat duplikasi atau urutan riwayat memang diinginkan (misal log aktivitas).

</details>

## Ringkasan

- Gunakan projection (`{ field: 1 }`) agar hanya data yang dibutuhkan yang dikirim lewat jaringan.
- Wajib gunakan **`$elemMatch`** saat mencocokkan lebih dari satu syarat pada elemen array objek yang sama.
- Operator update atomik (`$set`, `$inc`, `$addToSet`, `upsert`, `findOneAndUpdate`) mencegah race condition tanpa perlu lock manual.

Lanjut ke [Data Modeling MongoDB: Embedding vs Referencing, Schema Validation, dan Pola Desain](/blog/mongodb-dasar-03-schema-design-embedding-referencing).
