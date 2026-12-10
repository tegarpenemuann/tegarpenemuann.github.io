---
title: "5 Pola Optimasi Algoritma Praktis: Dari O(n^2) ke O(n) (HashMap, Two Pointers, Sliding Window, Binary Search, Memoization)"
---

# 5 Pola Optimasi Algoritma Praktis: Dari `O(n^2)` ke `O(n)` (HashMap, Two Pointers, Sliding Window, Binary Search, Memoization)

Setelah tahu cara membaca Big O, pertanyaan paling penting berikutnya adalah: **"Bagaimana cara mengubah kode `O(n^2)` atau `O(2^n)` menjadi `O(n)` atau `O(log n)`?"** Kabar baiknya, 90% optimasi algoritma di kerja nyata maupun technical interview cukup menguasai **5 pola inti** ini!

## Pola 1: HashMap / Set Lookup (`O(n^2)` -> `O(n)`)

**Kapan dipakai?** Setiap kali kamu mencari pasangan, frekuensi kemunculan, atau mencocokkan ID antar dua list.

Contoh klasik **Two Sum** (cari 2 indeks yang jumlahnya sama dengan `target`):

```ts
// SEBELUM (Brute force): Time O(n^2), Space O(1)
function twoSumSlow(nums: number[], target: number): [number, number] | null {
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      if (nums[i] + nums[j] === target) return [i, j]
    }
  }
  return null
}

// SESUDAH (HashMap): Time O(n), Space O(n)
function twoSumFast(nums: number[], target: number): [number, number] | null {
  const indexByValue = new Map<number, number>()
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i]
    if (indexByValue.has(need)) {
      return [indexByValue.get(need)!, i]
    }
    indexByValue.set(nums[i], i)
  }
  return null
}
```

## Pola 2: Two Pointers (`O(n^2)` -> `O(n)` dengan `O(1)` Space!)

**Kapan dipakai?** Saat bekerja dengan **array/string terurut** atau mencari pasangan dari dua ujung tanpa memori tambahan!

Contoh: cek apakah array terurut memiliki 2 angka yang berjumlah `target`:

```ts
// Time O(n), Space O(1)!
function hasPairSumSorted(sorted: number[], target: number): boolean {
  let left = 0
  let right = sorted.length - 1

  while (left < right) {
    const sum = sorted[left] + sorted[right]
    if (sum === target) return true
    if (sum < target) left++   // butuh jumlah lebih besar -> geser kiri ke kanan
    else right--               // jumlah kebesaran -> geser kanan ke kiri
  }
  return false
}
```

## Pola 3: Sliding Window (`O(n * k)` -> `O(n)`)

**Kapan dipakai?** Saat menghitung nilai pada **subarray/substring berurutan** sepanjang `k` (misal rata-rata trafik 7 hari terakhir, atau maksimum request dalam jendela 60 detik!).

Daripada menjumlah ulang `k` elemen dari awal di setiap posisi, cukup **tambahkan elemen baru yang masuk di kanan dan kurangkan elemen lama yang keluar di kiri**!

```ts
// SEBELUM: O(n * k) - menjumlah ulang k elemen setiap geser
// SESUDAH (Sliding Window): Time O(n), Space O(1)!
function maxSubarraySum(nums: number[], k: number): number {
  if (nums.length < k) return 0

  let windowSum = 0
  for (let i = 0; i < k; i++) windowSum += nums[i]

  let maxSum = windowSum
  for (let right = k; right < nums.length; right++) {
    windowSum += nums[right] - nums[right - k] // tambah kanan, buang kiri -> O(1)!
    if (windowSum > maxSum) maxSum = windowSum
  }
  return maxSum
}
```

## Pola 4: Binary Search pada Data Terurut (`O(n)` -> `O(log n)`)

**Kapan dipakai?** Data sudah terurut (atau fungsi bersifat monotonik: `false, false, ..., true, true`).

Contoh nyata: mencari versi commit pertama yang rusak (`isBadVersion`, konsep di balik **`git bisect`**!):

```ts
// Mencari indeks pertama yang bernilai true dalam O(log n)!
function firstBadVersion(totalVersions: number, isBad: (v: number) => boolean): number {
  let left = 1
  let right = totalVersions

  while (left < right) {
    const mid = left + Math.floor((right - left) / 2)
    if (isBad(mid)) {
      right = mid      // mid rusak -> jawaban ada di mid atau sebelah kirinya
    } else {
      left = mid + 1   // mid sehat -> jawaban pasti di sebelah kanannya
    }
  }
  return left
}
```

Dengan 1 juta commit, `git bisect` hanya perlu mengetes **20 commit** (bukan 1 juta!) untuk menemukan commit penyebab bug!

## Pola 5: Memoization & Bottom-Up Dynamic Programming (`O(2^n)` -> `O(n)`)

**Kapan dipakai?** Rekursi menghitung sub-masalah yang **sama persis berulang-ulang** (*overlapping subproblems*).

```ts
// 1. Top-Down Memoization: Time O(n), Space O(n)
function fibMemo(n: number, memo = new Map<number, number>()): number {
  if (n <= 1) return n
  if (memo.has(n)) return memo.get(n)!
  const val = fibMemo(n - 1, memo) + fibMemo(n - 2, memo)
  memo.set(n, val)
  return val
}

// 2. Bottom-Up Optimal: Time O(n), Space O(1)!
function fibOptimal(n: number): number {
  if (n <= 1) return n
  let prev2 = 0
  let prev1 = 1
  for (let i = 2; i <= n; i++) {
    const curr = prev1 + prev2
    prev2 = prev1
    prev1 = curr
  }
  return prev1
}
```

Dari `fibSlow(50)` yang tidak akan selesai selama berjam-jam, `fibOptimal(50)` selesai dalam **< 0.01 milidetik**!

## Referensi Resmi & Bacaan Lanjutan

- [CP-Algorithms: Binary Search & Sliding Window](https://cp-algorithms.com/)
- [NeetCode Roadmap: Algorithm Patterns](https://neetcode.io/roadmap)

## Challenge

### Challenge 1: Optimalkan Fungsi Pencari Karakter Pertama yang Tidak Berulang (`O(n^2)` -> `O(n)`)

Diberikan string `"leetcode"`, karakter pertama yang hanya muncul 1 kali adalah `'l'` (index `0`). Tulis versi `O(n)` memakai `Map` frekuensi!

<details>
<summary>Lihat solusi</summary>

```ts
function firstUniqueCharIndex(s: string): number {
  const freq = new Map<string, number>()
  for (const ch of s) {
    freq.set(ch, (freq.get(ch) ?? 0) + 1)
  }
  for (let i = 0; i < s.length; i++) {
    if (freq.get(s[i]) === 1) return i
  }
  return -1
}
// Time: O(n + n) = O(n), Space: O(1) (maksimal 26/128 karakter unik)
```

</details>

### Challenge 2: Kenapa `mid = left + Math.floor((right - left) / 2)` Lebih Aman daripada `(left + right) / 2`?

Di bahasa bertipe integer 32-bit (Go `int32`, Java `int`, C++ `int`), kenapa rumus `left + (right - left) / 2` selalu direkomendasikan di Binary Search?

<details>
<summary>Lihat solusi</summary>

Jika `left` dan `right` keduanya mendekati `2.147.483.647` (`INT_MAX`), penjumlahan `left + right` akan mengalami **integer overflow** menjadi angka negatif! Dengan `left + (right - left) / 2`, pengurangan `right - left` selalu berada dalam rentang aman dan tidak pernah overflow.

</details>

## Ringkasan

- 5 pola emas untuk memangkas kompleksitas: **HashMap/Set** (`O(n)`), **Two Pointers** (`O(n)` + `O(1)` space), **Sliding Window** (`O(n)`), **Binary Search** (`O(log n)`), dan **Memoization / Bottom-Up DP** (`O(2^n)` -> `O(n)`).

Lanjut ke [Praktek Asli di Dunia Kerja: Refactor Kode Produksi, Benchmark Nyata, N+1 Query, & Index Database](/blog/bigo-dasar-06-praktek-asli-produksi-benchmark-db).
