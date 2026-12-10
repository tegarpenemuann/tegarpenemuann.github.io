---
title: "Praktek Asli di Dunia Kerja: Refactor Kode Produksi, Benchmark Nyata, N+1 Query, & Index Database"
---

# Praktek Asli di Dunia Kerja: Refactor Kode Produksi, Benchmark Nyata, N+1 Query, & Index Database

Banyak developer berpikir Big O hanya berguna untuk soal interview LeetCode. Padahal di pekerjaan sehari-hari sebagai Fullstack/Backend/Frontend Engineer, **bug performa paling mahal di produksi hampir selalu berakar dari Big O yang tidak disadari**! Di bagian penutup ini kita mempraktikkan langsung 3 kasus nyata + menjalankan **script benchmark asli** di laptop kamu!

## 1. Kasus Nyata 1 (Frontend/Backend): Join 2 Array `O(n * m)` -> `O(n + m)`

Skenario super umum di dashboard React/Vue maupun service Go/Node: kamu menerima `10.000 orders` dan `10.000 users`, lalu ingin menggabungkan nama user ke setiap order.

```ts
interface User { id: number; name: string }
interface Order { id: number; userId: number; total: number }

// LAMBAT (Bug Produksi Klasik!): O(n * m) -> 100.000.000 iterasi!
function enrichOrdersSlow(orders: Order[], users: User[]) {
  return orders.map((order) => {
    const user = users.find((u) => u.id === order.userId) // O(m) di dalam loop O(n)!
    return { ...order, userName: user?.name ?? 'Unknown' }
  })
}

// CEPAT (Refactor Profesional): O(n + m) -> 20.000 iterasi saja!
function enrichOrdersFast(orders: Order[], users: User[]) {
  const userById = new Map<number, User>()
  for (const user of users) {
    userById.set(user.id, user) // O(m)
  }

  return orders.map((order) => { // O(n)
    const user = userById.get(order.userId) // O(1)!
    return { ...order, userName: user?.name ?? 'Unknown' }
  })
}
```

## 2. Kasus Nyata 2 (Backend & Database): N+1 Query dan Missing Index

Big O juga berlaku keras pada **Database dan Network Round-Trip**!

### A. Masalah N+1 Query (`O(n)` Network Trips -> `O(1)` Batch Query)
```sql
-- BURUK: 1 query ambil 500 order + 500 query tambahan di dalam loop = 501 round-trip!
SELECT * FROM orders LIMIT 500;
-- Lalu di dalam loop aplikasi:
SELECT * FROM users WHERE id = $1; -- dipanggil 500x!

-- BAIK: cukup 2 query total (O(1) network trips) atau 1 JOIN ber-index!
SELECT * FROM orders LIMIT 500;
SELECT * FROM users WHERE id = ANY($1); -- kirim array 500 user_id sekaligus!
```

### B. Full Table Scan `O(n)` vs B-Tree Index Scan `O(log n)`
Pada tabel PostgreSQL berisi **5.000.000 baris transaksi**:
- Tanpa index pada `user_id`: PostgreSQL melakukan `Seq Scan` (`O(n)`) membaca 5 juta baris -> ~`800 ms`.
- Dengan `CREATE INDEX idx_orders_user_id ON orders(user_id)`: PostgreSQL melakukan `Index Scan` B-Tree (`O(log n)`) -> ~`0.4 ms` (**2.000x lebih cepat**!).

## 3. Praktek Live: Jalankan Script Benchmark Big O di Laptop Kamu!

Jangan hanya percaya teori; buktikan sendiri dengan angka milidetik nyata! Simpan kode berikut sebagai `benchmark-bigo.mjs` lalu jalankan dengan `node benchmark-bigo.mjs`:

```javascript
// benchmark-bigo.mjs (Node.js 18+ tanpa library eksternal!)
import { performance } from 'node:perf_hooks'

function measure(label, fn) {
  const start = performance.now()
  const result = fn()
  const elapsed = (performance.now() - start).toFixed(2)
  console.log(`${label.padEnd(36)} | ${elapsed.padStart(8)} ms | hasil=${result}`)
}

for (const n of [1_000, 10_000, 30_000]) {
  console.log(`\n=== Ukuran Data n = ${n.toLocaleString()} ===`)

  const users = Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` }))
  const orders = Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    userId: n - i, // sengaja dari belakang agar worst-case terlihat jelas!
    total: 100,
  }))

  // 1. Join O(n^2) menggunakan Array.find
  measure('Join O(n^2) [Array.find]', () => {
    let matched = 0
    for (const o of orders) {
      if (users.find((u) => u.id === o.userId)) matched++
    }
    return matched
  })

  // 2. Join O(n) menggunakan Map
  measure('Join O(n)   [Map lookup]', () => {
    const map = new Map(users.map((u) => [u.id, u]))
    let matched = 0
    for (const o of orders) {
      if (map.has(o.userId)) matched++
    }
    return matched
  })

  // 3. Binary Search O(log n) pada array terurut
  const sortedIds = users.map((u) => u.id)
  measure('Binary Search O(log n) [1x]', () => {
    let left = 0
    let right = sortedIds.length - 1
    const target = n
    while (left <= right) {
      const mid = (left + right) >>> 1
      if (sortedIds[mid] === target) return mid
      if (sortedIds[mid] < target) left = mid + 1
      else right = mid - 1
    }
    return -1
  })
}
```

Jalankan:

```bash
node benchmark-bigo.mjs
```

Contoh hasil tipikal di laptop modern:

```text
=== Ukuran Data n = 1,000 ===
Join O(n^2) [Array.find]             |     2.15 ms | hasil=1000
Join O(n)   [Map lookup]             |     0.18 ms | hasil=1000
Binary Search O(log n) [1x]          |     0.01 ms | hasil=999

=== Ukuran Data n = 30,000 ===
Join O(n^2) [Array.find]             |  1840.50 ms | hasil=30000  <-- HAMPIR 2 DETIK!
Join O(n)   [Map lookup]             |     4.20 ms | hasil=30000  <-- 438x LEBIH CEPAT!
Binary Search O(log n) [1x]          |     0.01 ms | hasil=29999
```

Saat `n` naik `30x` (dari `1.000` ke `30.000`), `O(n^2)` meledak hampir `900x` lipat (`30^2`)! Sementara `O(n)` tetap cuma `4 ms`!

## 4. Kapan Big O Bukan Segalanya? (Berpikir Seperti Senior Engineer!)

Senior engineer tahu Big O adalah kompas utama, tetapi tetap melihat konteks nyata:

1. **Ukuran `n` dijamin selalu kecil**: untuk array berisi maksimal 10 item menu navbar, kode `O(n)` atau `O(n^2)` yang sederhana dan mudah dibaca jauh lebih baik daripada struktur data rumit yang susah dirawat (*premature optimization*).
2. **CPU Cache Locality**: secara teori Linked List dan Array sama-sama `O(n)` saat iterasi, tetapi di dunia nyata **Array jauh lebih cepat** karena elemennya bersebelahan di RAM sehingga memaksimalkan CPU L1/L2 Cache!
3. **Network & Disk I/O mendominasi CPU**: memangkas sorting 100 data di RAM dari `0.05 ms` menjadi `0.02 ms` tidak terasa bila 1 query database tanpa index masih memakan `600 ms`. **Selalu ukur dengan profiler / `EXPLAIN ANALYZE` / k6 sebelum mengoptimalkan!**

## Referensi Resmi & Bacaan Lanjutan

- [Node.js `perf_hooks` Documentation](https://nodejs.org/api/perf_hooks.html)
- [PostgreSQL `EXPLAIN ANALYZE` Guide](https://www.postgresql.org/docs/current/using-explain.html)

## Challenge

### Challenge 1: Refactor Kode Penghitung Kategori Produk (`O(n * k)` -> `O(n)`)

Ubah kode berikut agar tidak meloop `products` berulang kali untuk setiap kategori:

```ts
function countByCategorySlow(products: { category: string }[], categories: string[]) {
  return categories.map((cat) => ({
    category: cat,
    total: products.filter((p) => p.category === cat).length,
  }))
}
```

<details>
<summary>Lihat solusi</summary>

Hitung semua frekuensi sekali dalam 1 pass `O(n)` memakai `Map`:

```ts
function countByCategoryFast(products: { category: string }[], categories: string[]) {
  const counts = new Map<string, number>()
  for (const p of products) {
    counts.set(p.category, (counts.get(p.category) ?? 0) + 1)
  }
  return categories.map((cat) => ({
    category: cat,
    total: counts.get(cat) ?? 0,
  }))
}
// Turun dari O(n * k) menjadi O(n + k)!
```

</details>

### Challenge 2: Kenapa Iterasi Array 100.000 Elemen Lebih Cepat daripada Iterasi Linked List 100.000 Elemen Meskipun Keduanya `O(n)`?

Jelaskan singkat peran memori kontigu dan CPU cache.

<details>
<summary>Lihat solusi</summary>

Elemen **Array** tersimpan berurutan di blok memori yang berdampingan (*contiguous memory*), sehingga CPU prefetcher langsung memuat puluhan elemen sekaligus ke dalam **L1/L2 Cache** (sangat cepat, ~1 nanodetik). Sebaliknya, node **Linked List** tersebar acak di heap sehingga setiap perpindahan pointer `.next` memicu *CPU cache miss* yang harus mengambil data dari RAM utama (~50-100 nanodetik).

</details>

## Ringkasan Seri Belajar Big O Notation

Selamat! Kamu telah menyelesaikan seluruh 6 bagian **Belajar Big O Notation dari Dasar sampai Praktek Asli**:
- **Intuisi & Aturan**: Big O mengukur pertumbuhan operasi terhadap `n`, 4 aturan penyederhanaan, dan 7 kelas Time Complexity.
- **Memori & Struktur Data**: Space Complexity, Call Stack rekursi, Time-Space Tradeoff, `O(1)` amortized, dan cheat sheet Array/Linked List/HashMap/Queue/Heap/B-Tree.
- **Praktek Nyata**: 5 pola optimasi algoritma, refactor join `O(n^2)` -> `O(n)`, N+1 Query & B-Tree Index, serta script benchmark live di laptop.

Kembali ke [Daftar Artikel Blog](/blog/).
