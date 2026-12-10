---
title: "Big O Struktur Data Wajib Tahu: Array, Linked List, HashMap/Set, Stack/Queue, Heap, & BST/B-Tree"
---

# Big O Struktur Data Wajib Tahu: Array, Linked List, HashMap/Set, Stack/Queue, Heap, & BST/B-Tree

Memilih struktur data yang tepat sering kali **langsung menentukan Big O seluruh aplikasimu** tanpa perlu trik algoritma yang rumit. Di bagian ini kamu mendapatkan cheat sheet lengkap struktur data inti + jebakan sehari-hari yang sering tidak disadari developer!

## 1. Cheat Sheet Big O Struktur Data (Average Case)

| Struktur Data | Akses (Index) | Search | Insert (Awal / Akhir) | Delete (Awal / Akhir) | Kapan Dipakai? |
|---|---|---|---|---|---|
| **Array / Slice** | **`O(1)`** | `O(n)` | `O(n)` / **`O(1)*`** | `O(n)` / **`O(1)`** | Daftar terurut, akses index, CPU cache friendly |
| **Doubly Linked List** | `O(n)` | `O(n)` | **`O(1)`** / **`O(1)`** | **`O(1)`** / **`O(1)`** | Queue sejati, LRU Cache (`Map` + Doubly Linked List) |
| **HashMap / HashSet** | N/A | **`O(1)`** | **`O(1)`** | **`O(1)`** | Lookup berdasarkan ID/key, deduplikasi, frekuensi |
| **Stack (LIFO)** | N/A | `O(n)` | **`O(1)`** (push) | **`O(1)`** (pop) | Undo/Redo, call stack, validasi kurung |
| **Queue (FIFO)** | N/A | `O(n)` | **`O(1)`** (enqueue) | **`O(1)`** (dequeue)* | Antrean job, BFS graf (*harus pakai linked list / ring buffer!) |
| **Balanced BST / B-Tree** | N/A | **`O(log n)`** | **`O(log n)`** | **`O(log n)`** | Data selalu terurut, range query (`BETWEEN`), Index DB! |
| **Binary Heap (Priority Queue)** | `O(1)` (peek min/max) | `O(n)` | **`O(log n)`** | **`O(log n)`** (pop min/max) | Top-K elemen, job scheduler prioritas, Dijkstra |

> `*` `O(1)` amortized untuk akhir array. Catatan HashMap: worst-case bisa `O(n)` bila terjadi *hash collision* ekstrem, namun pada hash function modern rata-rata selalu `O(1)`.

## 2. 3 Jebakan Struktur Data Sehari-Hari yang Diam-Diam Lambat!

### Jebakan 1: Memakai `array.shift()` sebagai Queue!
Banyak orang membuat Queue di JavaScript memakai `queue.push(x)` dan `queue.shift()`. Masalahnya: **`shift()` harus menggeser seluruh elemen tersisa ke kiri 1 posisi (`O(n)`)**! Memproses 100.000 item dengan `while (queue.length) queue.shift()` berubah diam-diam menjadi **`O(n^2)`**!

```ts
// SOLUSI SEDERHANA QUEUE O(1) dengan head pointer (tanpa shift!):
class FastQueue<T> {
  private items: T[] = []
  private head = 0

  enqueue(value: T) {
    this.items.push(value) // O(1)
  }

  dequeue(): T | undefined {
    if (this.head >= this.items.length) return undefined
    const item = this.items[this.head++] // O(1)!
    // Bersihkan array berkala agar memori tidak membengkak
    if (this.head > 1000 && this.head * 2 >= this.items.length) {
      this.items = this.items.slice(this.head)
      this.head = 0
    }
    return item
  }

  get size() {
    return this.items.length - this.head
  }
}
```

### Jebakan 2: Konkatenasi String di Dalam Loop (`O(n^2)`)
Di Java, Go, Python, dan C#, `string` bersifat **immutable**! Menulis `s = s + part` sebanyak `n` kali berarti mengalokasi dan menyalin string yang makin panjang (`1 + 2 + 3 + ... + n = n(n+1)/2` -> **`O(n^2)`**)!

```go
// LAMBAT di Go: O(n^2) alokasi memori berulang!
var s string
for _, w := range words {
    s += w
}

// CEPAT di Go: O(n) memakai strings.Builder!
var sb strings.Builder
for _, w := range words {
    sb.WriteString(w)
}
result := sb.String()
```

Di JavaScript/TypeScript, kumpulkan potongan ke `const parts: string[] = []` lalu akhiri dengan `parts.join('')` (`O(n)`).

### Jebakan 3: Memakai `Array.includes()` untuk Daftar Whitelist/Blacklist Besar
Jika kamu punya 5.000 ID terblokir dan mengecek 10.000 request, `Array.includes()` butuh `50 juta` perbandingan. Ubah ke `new Set(blockedIds)` sekali saja, maka setiap pengecekan `.has(id)` hanya butuh **`O(1)`**!

## 3. Kenapa Database (PostgreSQL/MySQL) Memakai B-Tree, Bukan HashMap?

HashMap memang `O(1)` untuk pencarian persis (`WHERE id = 42`), **tetapi HashMap tidak menyimpan urutan**! HashMap tidak bisa menjawab:
- `WHERE created_at BETWEEN '2026-01-01' AND '2026-01-31'`
- `ORDER BY price ASC LIMIT 20`
- `WHERE name LIKE 'Teg%'`

Sebaliknya, **B-Tree** menyimpan kunci secara terurut dengan tinggi pohon sangat dangkal (pohon B-Tree setinggi 4 level saja sudah mampu mengindeks ratusan juta baris!) sehingga pencarian presisi maupun range query berjalan super cepat dalam **`O(log n)`**!

## Referensi Resmi & Bacaan Lanjutan

- [Big-O Cheat Sheet: Data Structure Operations](https://www.bigocheatsheet.com/)
- [PostgreSQL Official Docs: Index Types (B-Tree vs Hash)](https://www.postgresql.org/docs/current/indexes-types.html)

## Challenge

### Challenge 1: Pilih Struktur Data Terbaik untuk Fitur "Top 10 Skor Tertinggi" dari 1 Juta Pemain

Kamu menerima stream 1 juta skor pemain secara real-time dan setiap saat ingin mengetahui 10 skor tertinggi. Mana yang lebih efisien: mengurutkan ulang array (`O(n log n)`) setiap kali, atau memakai **Min-Heap berukuran 10**?

<details>
<summary>Lihat solusi</summary>

Memakai **Min-Heap berukuran `k = 10`** jauh lebih cepat! Setiap skor baru dibandingkan dengan puncak Min-Heap (`O(1)`): jika lebih besar, ganti puncak dan heapify (`O(log k)` = `O(log 10)` ~= 3 langkah!). Total untuk 1 juta data hanyalah **`O(n log k)`** dengan memori **`O(k)`** (cuma menyimpan 10 angka di RAM!), jauh lebih cepat daripada `O(n log n)` dan `O(n)` space.

</details>

### Challenge 2: Struktur Data Apa yang Digunakan untuk Membuat LRU Cache `O(1)`?

Bagaimana sebuah LRU (Least Recently Used) Cache dapat melakukan `get(key)` dan `put(key, val)` sekaligus memindahkan item terbaru ke depan dalam **`O(1)`**?

<details>
<summary>Lihat solusi</summary>

Gabungkan **HashMap (`O(1)` lookup node berdasarkan key)** + **Doubly Linked List (`O(1)` memindahkan node ke head dan menghapus node paling lama di tail)**! Di JavaScript, objek `Map` bawaan bahkan sudah mempertahankan urutan penyisipan secara internal sehingga `delete(key)` + `set(key, val)` langsung bekerja `O(1)` untuk LRU Cache sederhana.

</details>

## Ringkasan

- Pilih `Map`/`Set` untuk lookup `O(1)`, `FastQueue` (bukan `array.shift()`!) untuk antrean FIFO, `Heap` untuk Top-K/prioritas, dan **B-Tree** untuk data terurut + range query.
- Hindari konkatenasi string dalam loop (`strings.Builder` / `array.join('')`) agar tidak terkena `O(n^2)` tersembunyi.

Lanjut ke [5 Pola Optimasi Algoritma Praktis: Dari `O(n^2)` ke `O(n)` (HashMap, Two Pointers, Sliding Window, Binary Search, Memoization)](/blog/bigo-dasar-05-pola-optimasi-algoritma-praktis).
