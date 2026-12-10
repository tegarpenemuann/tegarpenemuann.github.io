---
title: "Space Complexity, Rekursi Call Stack, Auxiliary Space, dan Time-Space Tradeoff"
---

# Space Complexity, Rekursi Call Stack, Auxiliary Space, dan Time-Space Tradeoff

Big O tidak hanya mengukur **waktu (Time Complexity)**, tetapi juga mengukur **memori / RAM (Space Complexity)**. Algoritma yang cepat tetapi menghabiskan 4 GB RAM untuk memproses 1 request API tetap akan membuat servermu terkena **Out-Of-Memory (OOM Killed)**!

## 1. Auxiliary Space vs Total Space

Saat interview atau code review, yang biasanya dimaksud dengan **Space Complexity** adalah **Auxiliary Space**, yaitu **memori tambahan yang dialokasikan oleh algoritma di luar ukuran memori input aslinya**.

### Contoh `O(1)` Space (In-Place)
Hanya memakai beberapa variabel primitif (`sum`, `i`), tidak peduli array input berisi 10 atau 10 juta angka:

```ts
function sumArray(nums: number[]): number {
  let sum = 0 // O(1) space
  for (let i = 0; i < nums.length; i++) {
    sum += nums[i]
  }
  return sum
}
```

### Contoh `O(n)` Space
Membuat array atau `Map`/`Set` baru yang ukurannya tumbuh sebanding dengan `n`:

```ts
function doubleAll(nums: number[]): number[] {
  const result: number[] = [] // tumbuh sampai panjang n -> O(n) space
  for (const num of nums) {
    result.push(num * 2)
  }
  return result
}
```

### Contoh `O(n^2)` Space
Membuat matriks 2 dimensi berukuran `n x n`:

```ts
function buildMatrix(n: number): number[][] {
  return Array.from({ length: n }, () => new Array(n).fill(0)) // O(n^2) space
}
```

## 2. Jebakan Tersembunyi: Memori Recursion Call Stack!

Banyak developer mengira fungsi rekursif tanpa array baru memiliki Space Complexity `O(1)`. **SALAH!**

Setiap kali fungsi memanggil dirinya sendiri secara rekursif, runtime menyimpan **stack frame** (parameter, variabel lokal, return address) di **Call Stack** sampai base case tercapai:

```ts
// Rekursif faktorial: memanggil dirinya sendiri n kali bertumpuk di Call Stack!
// Time: O(n), Space: O(n) -> bisa Stack Overflow jika n = 100.000!
function factorialRecursive(n: number): number {
  if (n <= 1) return 1
  return n * factorialRecursive(n - 1)
}

// Versi iteratif: Time tetap O(n), tetapi Space turun menjadi O(1) dan bebas Stack Overflow!
function factorialIterative(n: number): number {
  let result = 1
  for (let i = 2; i <= n; i++) {
    result *= i
  }
  return result
}
```

> **Aturan cepat Space Rekursi**: Space Complexity rekursi sama dengan **kedalaman maksimum pohon rekursi**!
> - Linear recursion (kedalaman `n`): **`O(n)` space**.
> - Binary Search rekursif (kedalaman `log n`): **`O(log n)` space** (sedangkan versi `while` loop hanya `O(1)` space!).

## 3. Time-Space Tradeoff: Tukar Sedikit RAM Demi Kecepatan Eksponensial!

Di hampir semua sistem nyata, **RAM jauh lebih murah daripada waktu tunggu pengguna**. Prinsip **Time-Space Tradeoff** berarti kita sengaja memakai tambahan memori (`O(n)` HashMap/Set/Cache) agar waktu eksekusi turun drastis!

| Kasus | Tanpa Memori Tambahan | Dengan Time-Space Tradeoff |
|---|---|---|
| Cek duplikat array | Time `O(n^2)`, Space `O(1)` | Pakai `Set`: Time **`O(n)`**, Space `O(n)` |
| Fibonacci ke-`n` | Time `O(2^n)`, Space `O(n)` | Pakai Memoization `Map`: Time **`O(n)`**, Space `O(n)` |
| Database query berulang | Time `O(n)` disk I/O | Pakai Redis Cache: Time **`O(1)`**, Space `O(k)` RAM |

```ts
// Tradeoff nyata: korban O(n) memori untuk Set, waktu turun dari O(n^2) -> O(n)!
function hasDuplicateFast(nums: number[]): boolean {
  const seen = new Set<number>() // Space O(n)
  for (const num of nums) {      // Time O(n)
    if (seen.has(num)) return true // O(1)
    seen.add(num)
  }
  return false
}
```

## 4. Amortized Complexity: Kenapa `array.push()` / Go `append()` Tetap `O(1)`?

Array dinamis (JS `Array`, Go `slice`, Python `list`) mengalokasikan blok memori berkapasitas tertentu (misal kapasitas 8). Saat elemen ke-9 masuk, runtime harus mengalokasikan array baru berukuran **2x lipat (16)** lalu menyalin 8 elemen lama (`O(n)`).

Kenapa `push()` tetap disebut **`O(1)` amortized**?
Karena operasi copy `O(n)` hanya terjadi sangat jarang (saat kapasitas 1, 2, 4, 8, 16, 32, ...). Jika biaya penyalinan dibagi rata ke seluruh `n` kali `push()`, biaya rata-rata per `push()` tetap konstan kurang dari 3 operasi (**`O(1)` amortized**)!

## Referensi Resmi & Bacaan Lanjutan

- [Big-O Cheat Sheet: Space Complexities](https://www.bigocheatsheet.com/)
- [Wikipedia: Amortized Analysis](https://en.wikipedia.org/wiki/Amortized_analysis)

## Challenge

### Challenge 1: Hitung Time dan Space Complexity dari Fungsi `reverseInPlace`

```ts
function reverseInPlace(arr: number[]): number[] {
  let left = 0
  let right = arr.length - 1
  while (left < right) {
    ;[arr[left], arr[right]] = [arr[right], arr[left]]
    left++
    right--
  }
  return arr
}
```

<details>
<summary>Lihat solusi</summary>

- **Time Complexity**: **`O(n)`** (melakukan `n / 2` kali pertukaran).
- **Space Complexity**: **`O(1)`** (auxiliary space konstan karena hanya memakai 2 pointer `left` & `right` dan membalik array secara *in-place* tanpa array baru!).

</details>

### Challenge 2: Kenapa `fibSlow(n)` Punya Time `O(2^n)` tetapi Space Hanya `O(n)`?

Banyak orang mengira Space Complexity `fibSlow(n)` juga `O(2^n)`. Jelaskan kenapa Space-nya hanya `O(n)`!

<details>
<summary>Lihat solusi</summary>

Walaupun pohon pemanggilan `fibSlow(n)` memiliki ~`2^n` node total, CPU mengeksekusi **1 cabang secara depth-first** dalam satu waktu. Begitu sebuah cabang selesai dihitung, stack frame-nya langsung di-pop (dibebaskan) sebelum cabang saudara dieksekusi! Karena kedalaman maksimum Call Stack tidak pernah melebihi `n`, Space Complexity-nya adalah **`O(n)`**, bukan `O(2^n)`.

</details>

## Ringkasan

- **Space Complexity** mengukur memori tambahan (auxiliary space), termasuk tumpukan **Call Stack** pada fungsi rekursif!
- Manfaatkan **Time-Space Tradeoff** (`Set`/`Map`/Memoization) saat perlu memangkas algoritma `O(n^2)` atau `O(2^n)` menjadi `O(n)`.
- Pahami **`O(1)` amortized** pada dynamic array `push()` / Go `append()`.

Lanjut ke [Big O Struktur Data Wajib Tahu: Array, Linked List, HashMap/Set, Stack/Queue, Heap, & BST/B-Tree](/blog/bigo-dasar-04-kompleksitas-struktur-data-cheatsheet).
