---
title: "Membedah 7 Kelas Time Complexity dengan Contoh Kode Nyata (O(1) hingga O(2^n) & O(n!))"
---

# Membedah 7 Kelas Time Complexity dengan Contoh Kode Nyata (`O(1)` hingga `O(2^n)` & `O(n!)`)

Teori Big O baru benar-benar klik di kepala saat kamu melihat **bentuk kodenya secara langsung**. Di bagian ini kita membedah satu per satu ke-7 kelas Time Complexity lengkap dengan kode nyata serta jebakan tersembunyi di fungsi bawaan bahasa pemrograman!

## 1. `O(1)` - Constant Time (Instan!)

Berapa pun besar datanya (`10` atau `100 juta`), jumlah langkahnya selalu konstan:

```ts
// Akses array lewat index langsung menghitung alamat memori: base + index * size
function getFirstAndLast(arr: number[]) {
  return [arr[0], arr[arr.length - 1]] // O(1)
}

// Lookup HashMap / Set (rata-rata O(1))
const roleMap = new Map<string, string>([
  ['u1', 'admin'],
  ['u2', 'member'],
])
const role = roleMap.get('u2') // O(1)
```

## 2. `O(log n)` - Logarithmic Time (Super Cepat!)

Setiap langkah membuang **separuh** ruang pencarian. Untuk mencari 1 nama di buku telepon berisi **1 miliar orang** yang sudah terurut, kamu hanya butuh maksimal **30 kali tebakan** (`log2(1.000.000.000) ~= 30`)!

```ts
// Binary Search pada array terurut -> O(log n)
function binarySearch(sorted: number[], target: number): number {
  let left = 0
  let right = sorted.length - 1

  while (left <= right) {
    const mid = Math.floor((left + right) / 2)
    if (sorted[mid] === target) return mid
    if (sorted[mid] < target) {
      left = mid + 1   // buang separuh kiri!
    } else {
      right = mid - 1  // buang separuh kanan!
    }
  }
  return -1
}
```

## 3. `O(n)` - Linear Time (Adil & Proporsional)

Waktu tumbuh berbanding lurus dengan jumlah data. Setiap elemen disentuh maksimal beberapa kali secara konstan:

```ts
// Mencari nilai maksimum wajib memeriksa semua elemen -> O(n)
function findMax(nums: number[]): number {
  let max = -Infinity
  for (const num of nums) {
    if (num > max) max = num
  }
  return max
}
```

> **Jebakan method bawaan yang diam-diam `O(n)`**: `arr.includes()`, `arr.indexOf()`, `arr.find()`, `arr.filter()`, `arr.map()`, `arr.slice()`, `arr.shift()`, `arr.unshift()`, dan `arr.splice()` semuanya berjalan dalam **`O(n)`**!

## 4. `O(n log n)` - Linearithmic Time (Standar Sorting Efisien)

Ini adalah batas tercepat yang secara matematis mungkin dicapai oleh algoritma sorting berbasis perbandingan umum (`Merge Sort`, `TimSort` di V8/Python, `pdqsort` di Go/Rust):

```ts
// Merge Sort: membelah array log(n) kali, lalu menggabungkan n elemen per level -> O(n log n)
function mergeSort(arr: number[]): number[] {
  if (arr.length <= 1) return arr

  const mid = Math.floor(arr.length / 2)
  const left = mergeSort(arr.slice(0, mid))
  const right = mergeSort(arr.slice(mid))

  return merge(left, right)
}

function merge(left: number[], right: number[]): number[] {
  const result: number[] = []
  let i = 0
  let j = 0
  while (i < left.length && j < right.length) {
    if (left[i] <= right[j]) result.push(left[i++])
    else result.push(right[j++])
  }
  return result.concat(left.slice(i), right.slice(j))
}
```

## 5. `O(n^2)` - Quadratic Time (Waspada Saat `n > 5.000`!)

Biasanya muncul dari **loop di dalam loop** atas input yang sama, ATAU memanggil method `O(n)` (seperti `.includes()` atau `.find()`) **di dalam sebuah loop `O(n)`**!

```ts
// Versi lambat cek duplikat: nested loop -> O(n^2)
function hasDuplicateSlow(nums: number[]): boolean {
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      if (nums[i] === nums[j]) return true
    }
  }
  return false
}

// Versi tersembunyi yang juga O(n^2)!
function hasDuplicateHiddenQuadratic(nums: number[]): boolean {
  const seen: number[] = []
  for (const num of nums) {          // O(n)
    if (seen.includes(num)) return true // O(n) di dalam loop! Total = O(n^2)!
    seen.push(num)
  }
  return false
}
```

## 6. `O(2^n)` - Exponential Time (Meledak Ganda Tiap `+1` Input!)

Setiap kali `n` bertambah 1 saja, jumlah pekerjaan **berlipat dua**. Contoh paling terkenal adalah Fibonacci rekursif tanpa caching:

```ts
// Fibonacci naif: tiap pemanggilan bercabang menjadi 2 pemanggilan baru -> O(2^n)
function fibSlow(n: number): number {
  if (n <= 1) return n
  return fibSlow(n - 1) + fibSlow(n - 2)
}
// fibSlow(45) sudah butuh miliaran operasi dan membekukan CPU!
```

## 7. `O(n!)` - Factorial Time (Paling Ekstrem)

Muncul saat menghasilkan **semua kemungkinan urutan (permutasi)** dari `n` elemen (seperti mencoba semua rute Traveling Salesman Problem secara brute force):
- `n = 5` -> `120` permutasi.
- `n = 10` -> `3.628.800` permutasi.
- `n = 15` -> `1,3 triliun` permutasi!

```ts
// Menghasilkan semua permutasi string/array -> O(n * n!)
function permute(nums: number[]): number[][] {
  if (nums.length <= 1) return [nums]
  const result: number[][] = []

  for (let i = 0; i < nums.length; i++) {
    const current = nums[i]
    const remaining = [...nums.slice(0, i), ...nums.slice(i + 1)]
    for (const perm of permute(remaining)) {
      result.push([current, ...perm])
    }
  }
  return result
}
```

## Referensi Resmi & Bacaan Lanjutan

- [MDN: Array Methods & Iteration](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array)
- [VisuAlgo: Visualisasi Interaktif Sorting & Binary Search](https://visualgo.net/en)

## Challenge

### Challenge 1: Temukan Big O Tersembunyi pada Fungsi Filter Ini

Berapa Time Complexity kode berikut ketika `users.length = n` dan `bannedIds.length = m`?

```ts
function getActiveUsers(users: { id: string }[], bannedIds: string[]) {
  return users.filter((u) => !bannedIds.includes(u.id))
}
```

<details>
<summary>Lihat solusi</summary>

**`O(n * m)`!** `users.filter()` meloop sebanyak `n` kali, dan di setiap iterasi `bannedIds.includes()` melakukan pencarian linear `O(m)`. Jika `bannedIds` diubah dulu menjadi `const bannedSet = new Set(bannedIds)` (`O(m)`), maka `bannedSet.has(u.id)` menjadi `O(1)` dan totalnya turun drastis menjadi **`O(n + m)`**!

</details>

### Challenge 2: Kenapa Loop `j = i + 1` Tetap `O(n^2)` Padahal Jumlah Iterasinya Setengah?

Pada `hasDuplicateSlow`, loop dalam dimulai dari `j = i + 1`, sehingga total perbandingan adalah `n * (n - 1) / 2`. Kenapa Big O-nya tetap `O(n^2)` dan bukan `O(n^2 / 2)`?

<details>
<summary>Lihat solusi</summary>

Ekspresi `n * (n - 1) / 2` sama dengan `0.5 * n^2 - 0.5 * n`. Sesuai Aturan Emas 1 dan 2 Big O, kita membuang konstanta pengali `0.5` dan suku non-dominan `-0.5 * n`, sehingga menyisakan **`O(n^2)`**.

</details>

## Ringkasan

- Kenali pola kode tiap kelas: akses langsung (`O(1)`), bagi dua (`O(log n)`), 1x scan (`O(n)`), divide-and-conquer sort (`O(n log n)`), nested loop (`O(n^2)`), cabang rekursi ganda (`O(2^n)`), dan permutasi (`O(n!)`).
- Waspadai **nested loop terselubung** ketika memanggil `.includes()`, `.find()`, atau `.indexOf()` di dalam `.map()` / `.filter()` / `for`!

Lanjut ke [Space Complexity, Rekursi Call Stack, Auxiliary Space, dan Time-Space Tradeoff](/blog/bigo-dasar-03-space-complexity-call-stack-tradeoff).
