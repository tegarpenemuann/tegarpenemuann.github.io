---
title: "Pengenalan Big O Notation: Intuisi Pertumbuhan Waktu, Kenapa Bukan Detik, dan 4 Aturan Penyederhanaan"
---

# Pengenalan Big O Notation: Intuisi Pertumbuhan Waktu, Kenapa Bukan Detik, dan 4 Aturan Penyederhanaan

Pernah mengalami fitur yang terasa super cepat saat diuji dengan 20 data di laptop, tetapi tiba-tiba hang selama 15 detik begitu data di produksi tumbuh menjadi 50.000 baris? Penyebabnya hampir selalu bukan bahasa pemrogramannya, melainkan **kompleksitas algoritma** yang dijelaskan lewat **Big O Notation**.

Dalam seri **6 bagian** ini, kita akan belajar Big O Notation dari intuisi nol matematika yang menakutkan hingga praktek nyata di dunia kerja: membedah 7 kelas kompleksitas, Space Complexity & Call Stack, cheat sheet struktur data, 5 pola refactor dari `O(n^2)` ke `O(n)`, hingga benchmark langsung di laptop dan optimasi database!

## 1. Kenapa Mengukur dengan Big O, Bukan Pakai Stopwatch (Detik)?

Bayangkan dua developer menjalankan fungsi yang sama:
- Developer A memakai laptop workstation terbaru -> selesai dalam `4 ms`.
- Developer B memakai laptop lama sambil membuka 40 tab browser -> selesai dalam `28 ms`.

Waktu dalam milidetik **selalu berubah-ubah** tergantung CPU, RAM, suhu prosesor, dan proses latar belakang. Karena itu, ilmu komputer membutuhkan ukuran yang **independen dari hardware**:

> **Big O Notation** mengukur **seberapa cepat jumlah langkah (operasi) sebuah algoritma bertumbuh ketika ukuran input (`n`) membesar menuju sangat besar.**

Bukan menanyakan *"berapa milidetik fungsi ini berjalan?"*, melainkan menanyakan:
- *"Jika jumlah data naik **10x lipat**, apakah jumlah langkah kode saya naik **tetap (1x)**, naik **10x lipat**, atau meledak **100x lipat**?"*

## 2. Best Case (Omega), Average Case (Theta), dan Worst Case (Big O)

Misalkan kita mencari angka `target` di dalam array berisi `n` elemen satu per satu dari kiri ke kanan:
- **Best Case (Omega / `Omega(1)`)**: `target` kebetulan ada di elemen paling pertama (index `0`) -> cukup 1 langkah.
- **Average Case (Theta / `Theta(n)`)**: rata-rata ketemu di tengah -> `n / 2` langkah.
- **Worst Case (Big O / `O(n)`)**: `target` ada di paling akhir atau tidak ada sama sekali -> harus memeriksa seluruh `n` elemen!

Di dunia rekayasa perangkat lunak, kita selalu memakai **Big O (batas atas / Worst Case)** karena sistem produksi harus tetap aman dan tidak crash pada kondisi terburuk sekalipun!

## 3. Peta 7 Kelas Kompleksitas Utama (Dari Tercepat hingga Paling Berbahaya)

Perhatikan betapa dramatisnya ledakan jumlah operasi ketika `n` membesar:

| Notasi Big O | Nama | `n = 10` | `n = 1.000` | `n = 1.000.000` | Contoh Nyata |
|---|---|---|---|---|---|
| `O(1)` | Constant | 1 | 1 | 1 | Akses `arr[5]`, `map.get(key)` |
| `O(log n)` | Logarithmic | ~3 | ~10 | ~20 | Binary Search, B-Tree DB Index |
| `O(n)` | Linear | 10 | 1.000 | 1.000.000 | 1x loop `for`, `Array.find` |
| `O(n log n)` | Linearithmic | ~33 | ~10.000 | ~20.000.000 | Merge Sort, `Array.sort` |
| `O(n^2)` | Quadratic | 100 | 1.000.000 | 1.000.000.000.000 (1 Triliun!) | Loop bersarang (`for` di dalam `for`) |
| `O(2^n)` | Exponential | 1.024 | > atom di alam semesta | Mustahil selesai | Fibonacci rekursif naif |
| `O(n!)` | Factorial | 3.628.800 | Mustahil selesai | Mustahil selesai | Semua permutasi (TSP brute force) |

Lihat baris `n = 1.000.000`:
- `O(log n)` hanya butuh **20 langkah**!
- `O(n^2)` butuh **1 triliun langkah** (server langsung timeout!).

## 4. 4 Aturan Emas Menyederhanakan Big O (Tanpa Rumus Rumit!)

Saat menghitung Big O dari sebuah fungsi, ikuti 4 aturan sederhana ini:

### Aturan 1: Buang Konstanta Pengali (*Drop Constants*)
Dua loop terpisah berturut-turut bernilai `O(n + n) = O(2n)` -> disederhanakan menjadi **`O(n)`**.

```ts
function printTwice(items: number[]) {
  for (const x of items) console.log(x) // O(n)
  for (const x of items) console.log(x) // O(n)
}
// Total: O(2n) -> disederhanakan menjadi O(n)
```

Kenapa konstanta `2` dibuang? Karena saat `n = 1.000.000`, bentuk kurva pertumbuhannya tetap **garis lurus linear**!

### Aturan 2: Buang Suku yang Tidak Dominan (*Drop Non-Dominant Terms*)
Jika sebuah fungsi memiliki bagian `O(n^2)`, bagian `O(n)`, dan bagian `O(1)`, totalnya `O(n^2 + n + 1)` -> ambil suku terbesarnya saja: **`O(n^2)`**.

```ts
function analyze(items: number[]) {
  console.log(items[0])              // O(1)
  for (const x of items) {           // O(n)
    console.log(x)
  }
  for (const a of items) {           // O(n^2) -> DOMINAN!
    for (const b of items) {
      console.log(a, b)
    }
  }
}
// Total: O(1 + n + n^2) -> O(n^2)
```

### Aturan 3: Input Berbeda = Variabel Berbeda! (Jebakan Terpopuler!)
Jika sebuah fungsi menerima **2 array berbeda** (`users` sebanyak `a` dan `orders` sebanyak `b`):
- Loop terpisah: **`O(a + b)`** (bukan `O(n)`!).
- Loop bersarang: **`O(a * b)`** (bukan `O(n^2)`!).

```ts
// Loop terpisah atas 2 input berbeda -> O(a + b)
function printBoth(users: string[], orders: string[]) {
  for (const u of users) console.log(u)   // O(a)
  for (const o of orders) console.log(o)  // O(b)
}

// Loop bersarang atas 2 input berbeda -> O(a * b)
function pairAll(users: string[], orders: string[]) {
  for (const u of users) {
    for (const o of orders) {
      console.log(u, o)
    }
  }
}
```

### Aturan 4: Loop yang Memotong Input Jadi Separuh Tiap Langkah = `O(log n)`
Setiap kali variabel loop dikali 2 (`i *= 2`) atau dibagi 2 (`n = Math.floor(n / 2)`), kompleksitasnya adalah **`O(log n)`**.

## Referensi Resmi & Bacaan Lanjutan

- [Big-O Cheat Sheet (Time & Space Complexity Reference)](https://www.bigocheatsheet.com/)
- [MIT OpenCourseWare: Introduction to Algorithms](https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/)

## Challenge

### Challenge 1: Sederhanakan Ekspresi Big O Berikut

Sederhanakan ketiga ekspresi ini:
1. `O(500 + 3n + 10)`
2. `O(4n^2 + 1000n + 50 log n)`
3. `O(a + b^2 + 3a)` (di mana `a` dan `b` adalah 2 input berbeda)

<details>
<summary>Lihat solusi</summary>

1. `O(500 + 3n + 10)` -> **`O(n)`** (buang konstanta `510` dan pengali `3`).
2. `O(4n^2 + 1000n + 50 log n)` -> **`O(n^2)`** (`n^2` mendominasi `n` dan `log n`).
3. `O(a + b^2 + 3a)` -> **`O(a + b^2)`** (`a` dan `b` adalah dua input terpisah sehingga keduanya tidak boleh saling menghilangkan, hanya `a + 3a` yang disederhanakan menjadi `a`).

</details>

### Challenge 2: Tentukan Big O dari Potongan Kode Ini

```ts
function mystery(arr: number[]) {
  let count = 0
  for (let i = 0; i < 100; i++) {
    count += arr[0] ?? 0
  }
  return count
}
```

Berapa Big O fungsi `mystery` terhadap panjang array `n`?

<details>
<summary>Lihat solusi</summary>

**`O(1)` (Constant Time)!** Walaupun ada `for` loop, batasnya selalu tetap `100` dan **tidak bergantung pada ukuran input `n`**. Baik `arr.length` bernilai 10 maupun 10 juta, fungsi ini selalu menjalankan tepat 100 operasi!

</details>

## Ringkasan

- Big O mengukur **laju pertumbuhan jumlah operasi** terhadap ukuran input `n`, bebas dari perbedaan kecepatan hardware.
- Hafalkan 4 aturan emas: buang konstanta, ambil suku dominan, pisahkan variabel untuk input berbeda (`a`, `b`), dan kenali pola bagi dua sebagai `O(log n)`.

Lanjut ke [Membedah 7 Kelas Time Complexity dengan Contoh Kode Nyata (`O(1)` hingga `O(2^n)` & `O(n!)`)](/blog/bigo-dasar-02-kelas-kompleksitas-waktu-dengan-kode).
