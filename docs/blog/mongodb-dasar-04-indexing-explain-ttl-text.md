---
title: "Indexing dan Optimasi Query: Compound Index (ESR Rule), Multikey, TTL, Text Index, dan explain()"
---

# Indexing dan Optimasi Query: Compound Index (ESR Rule), Multikey, TTL, Text Index, dan `explain()`

Tanpa index yang tepat, MongoDB harus membaca setiap dokumen dari awal hingga akhir (**`COLLSCAN`**), yang menghancurkan performa saat collection mencapai ratusan ribu dokumen. Di bagian ini kita menyuntikkan **100.000 dokumen produk** langsung dari `mongosh`, menganalisis **`explain("executionStats")`**, dan menguasai aturan emas **ESR Rule**, **Multikey Index**, **TTL Index**, serta **Text Index**.

## 1. Seed 100.000 Produk Uji di `mongosh`

```javascript
use ecommerce
const categories = ["electronics", "fashion", "books", "home", "sports"]
const batch = []

for (let i = 1; i <= 100000; i++) {
  batch.push({
    sku: `SKU-${i}`,
    name: `Product Item ${i}`,
    category: categories[i % categories.length],
    price: (i % 500) * 10000 + 50000,
    rating_avg: Number(((i % 50) / 10).toFixed(1)),
    tags: [categories[i % categories.length], i % 2 === 0 ? "promo" : "regular"],
    is_active: i % 10 !== 0,
    created_at: new Date(Date.now() - i * 60000)
  })
  if (batch.length === 5000) {
    db.catalog_bench.insertMany(batch)
    batch.length = 0
  }
}
```

## 2. Membaca `explain("executionStats")` dan ESR Rule

Uji query katalog umum: cari produk `category = "electronics"` dengan harga `>= 500000` dan `<= 2000000`, diurutkan dari **`rating_avg` tertinggi**:

```javascript
db.catalog_bench.find({
  category: "electronics",
  price: { $gte: 500000, $lte: 2000000 }
}).sort({ rating_avg: -1 }).limit(20).explain("executionStats")
```

Sebelum di-index, lihat metrik kunci pada `executionStats`:
- `stage: "COLLSCAN"` + `SORT` di memori!
- `totalDocsExamined: 100000` (memindai semua 100 ribu dokumen hanya untuk 20 hasil!).

### Aturan Emas Compound Index: **ESR (Equality -> Sort -> Range)**

Urutkan field pada Compound Index MongoDB dengan prioritas:
1. **E (Equality)**: field dengan filter persis (`category: 1`).
2. **S (Sort)**: field pada `.sort(...)` (`rating_avg: -1`) agar MongoDB tidak perlu melakukan *in-memory sort*!
3. **R (Range)**: field filter rentang `$gte`/`$lte`/`$gt` (`price: 1`).

Buat index mengikuti ESR Rule:

```javascript
db.catalog_bench.createIndex({ category: 1, rating_avg: -1, price: 1 })
```

Jalankan ulang `.explain("executionStats")`! Sekarang `stage` berubah menjadi **`IXSCAN`** tanpa in-memory `SORT`, dan `executionTimeMillis` anjlok dari puluhan/ratusan milidetik menjadi **~1 milidetik**!

## 3. Jenis Index Khusus MongoDB yang Wajib Dikuasai

### A. Multikey Index (Otomatis untuk Array!)

Membuat index pada field array seperti `tags` otomatis menghasilkan **Multikey Index** yang meng-index setiap elemen array:

```javascript
db.catalog_bench.createIndex({ tags: 1 })
db.catalog_bench.find({ tags: "promo" }).limit(10)
```

### B. Partial Index (Hanya Index Dokumen Aktif)

```javascript
db.catalog_bench.createIndex(
  { category: 1, price: 1 },
  { partialFilterExpression: { is_active: true } }
)
```

### C. TTL Index (Auto-Hapus Dokumen Kedaluwarsa!)

Sangat cocok untuk menyimpan OTP, session token, atau log sementara agar MongoDB otomatis menghapus dokumen yang sudah lewat waktunya (background task berjalan tiap ~60 detik):

```javascript
db.otp_codes.createIndex(
  { created_at: 1 },
  { expireAfterSeconds: 300 } // otomatis terhapus setelah 5 menit!
)
```

### D. Text Index untuk Pencarian Kata Kunci

```javascript
db.products.createIndex({ name: "text", category: "text", tags: "text" })

db.products.find(
  { $text: { $search: "laptop pro" } },
  { score: { $meta: "textScore" } }
).sort({ score: { $meta: "textScore" } })
```

## Referensi Dokumentasi Resmi

- [MongoDB Indexes Overview](https://www.mongodb.com/docs/manual/indexes/)
- [The ESR (Equality, Sort, Range) Guideline](https://www.mongodb.com/docs/manual/tutorial/equality-sort-range-guideline/)
- [MongoDB TTL Indexes](https://www.mongodb.com/docs/manual/core/index-ttl/)

## Challenge

### Challenge 1: Susun Compound Index Mengikuti ESR Rule

Untuk query berikut, tentukan urutan field Compound Index yang optimal:

```javascript
db.orders.find({
  user_id: "usr-42",
  status: "PAID",
  total: { $gte: 100000 }
}).sort({ created_at: -1 })
```

<details>
<summary>Lihat solusi</summary>

Mengikuti aturan **E (Equality) -> S (Sort) -> R (Range)**:
- Equality: `user_id`, `status`
- Sort: `created_at: -1`
- Range: `total`

```javascript
db.orders.createIndex({ user_id: 1, status: 1, created_at: -1, total: 1 })
```

</details>

### Challenge 2: Kenapa TTL Index Hanya Bekerja pada Field Bertipe `Date`?

Apa yang terjadi jika kita memasang `expireAfterSeconds: 300` pada field `created_at` yang ternyata diisi string ISO `"2026-12-09T07:00:00Z"` alih-alih objek `Date`?

<details>
<summary>Lihat solusi</summary>

MongoDB TTL monitor **mengabaikan** dokumen yang field-nya bukan bertipe BSON `Date` (atau array of `Date`), sehingga dokumen tidak pernah terhapus otomatis! Selalu simpan timestamp dengan `new Date()` di `mongosh` atau `time.Now().UTC()` di Go.

</details>

## Ringkasan

- Selalu inspeksi performa query memakai **`explain("executionStats")`** dan pastikan `winningPlan` memakai `IXSCAN`, bukan `COLLSCAN`.
- Ikuti **ESR Rule (Equality -> Sort -> Range)** saat menyusun Compound Index agar MongoDB menghindari *in-memory sort*.
- Manfaatkan **Multikey Index** untuk array, **Partial Index** untuk hemat RAM, **TTL Index** untuk auto-expiry, dan **Text Index** untuk pencarian cepat.

Lanjut ke [Aggregation Pipeline: `$match`, `$group`, `$lookup`, `$unwind`, dan `$facet`](/blog/mongodb-dasar-05-aggregation-pipeline).
