---
title: "Aggregation Pipeline: $match, $group, $lookup, $unwind, dan $facet"
---

# Aggregation Pipeline: `$match`, `$group`, `$lookup`, `$unwind`, dan `$facet`

**Aggregation Pipeline** adalah mesin analitik dan transformasi data bawaan MongoDB yang cara kerjanya mirip *Unix pipe*: dokumen mengalir melewati serangkaian tahapan (*stages*), di mana output tahap pertama menjadi input tahap berikutnya. Di bagian ini kita membedah stage terpenting (`$match`, `$group`, `$unwind`, `$lookup`, `$facet`) dengan kasus nyata e-commerce.

## 1. Aturan Nomor 1 Performa: Taruh `$match` di Paling Awal!

Letakkan `$match` (dan `$sort` bila relevan) sebagai stage pertama agar MongoDB bisa memanfaatkan **Index (`IXSCAN`)** dan membuang sebanyak mungkin dokumen sebelum masuk ke `$group` atau `$lookup`:

```javascript
db.catalog_bench.aggregate([
  // 1. Filter sedini mungkin (memakai index!)
  { $match: { is_active: true, price: { $gte: 100000 } } },
  // 2. Kelompokkan per kategori dan hitung statistik
  {
    $group: {
      _id: "$category",
      total_products: { $sum: 1 },
      avg_price: { $avg: "$price" },
      min_price: { $min: "$price" },
      max_price: { $max: "$price" }
    }
  },
  // 3. Urutkan dari rata-rata harga tertinggi
  { $sort: { avg_price: -1 } },
  // 4. Rapikan output dengan $project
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

## 2. Membongkar Array dengan `$unwind`

Saat ingin menghitung berapa banyak produk per tag (di mana `tags` adalah array seperti `["electronics", "promo"]`), gunakan **`$unwind`** untuk memecah satu dokumen per elemen array lalu `$group`:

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

## 3. Menggabungkan Collection dengan `$lookup` (Left Outer Join)

Mengambil detail produk beserta **3 review terbarunya** (memakai pipeline di dalam `$lookup` agar tidak menarik seluruh 50.000 review sekaligus!):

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

> **Pastikan field `product_id` di collection `reviews` sudah memiliki index `{ product_id: 1, created_at: -1 }`** agar `$lookup` berjalan dalam hitungan milidetik!

## 4. Superpower Katalog E-Commerce: `$facet` (Pagination + Total + Filter Sidebar dalam 1 Query!)

Di halaman pencarian e-commerce nyata, frontend butuh **3 data sekaligus**:
1. Daftar 12 produk di halaman saat ini (`items`).
2. Total seluruh produk yang cocok untuk menghitung jumlah halaman (`total`).
3. Ringkasan jumlah produk per kategori di sidebar filter (`categories`).

Dengan **`$facet`**, MongoDB menghitung ketiganya dalam **satu kali round-trip**!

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

## Referensi Dokumentasi Resmi

- [MongoDB Aggregation Pipeline](https://www.mongodb.com/docs/manual/core/aggregation-pipeline/)
- [Aggregation Stage: `$lookup`](https://www.mongodb.com/docs/manual/reference/operator/aggregation/lookup/)
- [Aggregation Stage: `$facet`](https://www.mongodb.com/docs/manual/reference/operator/aggregation/facet/)

## Challenge

### Challenge 1: Hitung Distribusi Bintang Review (1 sampai 5) per Produk

Tulis pipeline agregasi pada collection `reviews` untuk satu `product_id` tertentu yang menampilkan jumlah review untuk masing-masing rating (`5`, `4`, `3`, `2`, `1`), diurutkan dari bintang 5 ke bintang 1.

<details>
<summary>Lihat solusi</summary>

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

### Challenge 2: Kenapa `$lookup` dengan Sub-Pipeline + `$limit` Jauh Lebih Aman?

Jelaskan bahaya memakai `$lookup` sederhana (`localField`/`foreignField`) tanpa `$limit` saat menggabungkan `products` dengan `reviews`.

<details>
<summary>Lihat solusi</summary>

Jika satu produk populer memiliki 50.000 review, `$lookup` tanpa `$limit` akan mencoba memasukkan seluruh 50.000 dokumen review ke dalam array `as: "reviews"` pada satu dokumen output, yang bisa menghabiskan RAM dan gagal dengan error batas ukuran dokumen **16 MB BSON limit**! Menggunakan sub-pipeline dengan `$sort` + `$limit: 3` menjaga ukuran hasil selalu kecil dan cepat.

</details>

## Ringkasan

- Selalu tempatkan **`$match`** di awal pipeline agar index digunakan dan dokumen tidak relevan langsung disaring.
- Gunakan **`$unwind`** untuk agregasi array, **`$lookup` + sub-pipeline ber-`$limit`** untuk join aman, dan **`$facet`** untuk mengambil items + total count + kategori sidebar sekaligus dalam satu query.

Lanjut ke [Studi Kasus Nyata (Bagian 1): Arsitektur Katalog E-Commerce & Integrasi Go (`mongo-driver`)](/blog/mongodb-dasar-06-studi-kasus-go-katalog-produk).
