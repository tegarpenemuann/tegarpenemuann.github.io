---
title: "Introduction to Big O Notation: Growth Intuition, Why Not Seconds, and the 4 Simplification Rules"
---

# Introduction to Big O Notation: Growth Intuition, Why Not Seconds, and the 4 Simplification Rules

Ever shipped a feature that felt instant with 20 test records on your laptop, only to freeze for 15 seconds once production reached 50,000 rows? Almost every time, the culprit is not the programming language but **algorithmic complexity**, measured with **Big O Notation**.

In this **6-part practical series**, we go from math-free intuition to real-world engineering: dissecting all 7 time complexity classes, Space Complexity & recursion call stacks, a data structures cheat sheet, 5 practical refactor patterns from `O(n^2)` to `O(n)`, plus live laptop benchmarks and database index optimization!

## 1. Why Measure with Big O Instead of a Stopwatch (Seconds)?

Imagine two engineers running the exact same function:
- Engineer A runs it on a brand-new workstation -> finishes in `4 ms`.
- Engineer B runs it on an older laptop with 40 browser tabs open -> finishes in `28 ms`.

Wall-clock milliseconds **fluctuate constantly** with CPU speed, RAM pressure, thermals, and background tasks. Computer science needs a **hardware-independent** metric:

> **Big O Notation** describes **how fast an algorithm's operation count grows as the input size (`n`) scales toward infinity.**

Rather than asking *"how many milliseconds does this take?"*, Big O asks:
- *"If my data grows **10x**, does my code do **1x (same)** work, **10x** work, or explode to **100x** work?"*

## 2. Best Case (Omega), Average Case (Theta), and Worst Case (Big O)

Suppose we scan an unsorted array of `n` numbers left-to-right looking for `target`:
- **Best Case (`Omega(1)`)**: `target` happens to sit at index `0` -> 1 step.
- **Average Case (`Theta(n)`)**: typically found halfway -> `n / 2` steps.
- **Worst Case (`O(n)`)**: `target` is last or absent -> must inspect all `n` elements!

In production software engineering we focus on **Big O (upper bound / Worst Case)** so systems stay resilient even under worst-case user inputs!

## 3. The 7 Core Complexity Classes (Fastest to Most Dangerous)

Watch how dramatically operation counts diverge as `n` grows:

| Big O | Name | `n = 10` | `n = 1,000` | `n = 1,000,000` | Real-World Example |
|---|---|---|---|---|---|
| `O(1)` | Constant | 1 | 1 | 1 | `arr[5]`, `map.get(key)` |
| `O(log n)` | Logarithmic | ~3 | ~10 | ~20 | Binary Search, B-Tree DB Index |
| `O(n)` | Linear | 10 | 1,000 | 1,000,000 | Single `for` loop, `Array.find` |
| `O(n log n)` | Linearithmic | ~33 | ~10,000 | ~20,000,000 | Merge Sort, `Array.sort` |
| `O(n^2)` | Quadratic | 100 | 1,000,000 | 1,000,000,000,000 (1 Trillion!) | Nested loops (`for` inside `for`) |
| `O(2^n)` | Exponential | 1,024 | > atoms in universe | Impossible | Naive recursive Fibonacci |
| `O(n!)` | Factorial | 3,628,800 | Impossible | Impossible | All permutations (brute-force TSP) |

Look at `n = 1,000,000`:
- `O(log n)` needs only **20 steps**!
- `O(n^2)` requires **1 trillion steps** (guaranteed timeout!).

## 4. The 4 Golden Rules for Simplifying Big O

### Rule 1: Drop Constants
Two sequential loops over the same array take `O(n + n) = O(2n)` -> simplify to **`O(n)`**.

```ts
function printTwice(items: number[]) {
  for (const x of items) console.log(x) // O(n)
  for (const x of items) console.log(x) // O(n)
}
// Total: O(2n) -> simplifies to O(n)
```

### Rule 2: Drop Non-Dominant Terms
If a function contains `O(n^2)`, `O(n)`, and `O(1)` sections, total `O(n^2 + n + 1)` simplifies to the fastest-growing term: **`O(n^2)`**.

```ts
function analyze(items: number[]) {
  console.log(items[0])              // O(1)
  for (const x of items) {           // O(n)
    console.log(x)
  }
  for (const a of items) {           // O(n^2) -> DOMINANT!
    for (const b of items) {
      console.log(a, b)
    }
  }
}
// Total: O(1 + n + n^2) -> O(n^2)
```

### Rule 3: Different Inputs = Different Variables! (#1 Interview Trap!)
When a function takes **two distinct arrays** (`users` of length `a` and `orders` of length `b`):
- Sequential loops: **`O(a + b)`** (NOT `O(n)`!).
- Nested loops: **`O(a * b)`** (NOT `O(n^2)`!).

```ts
// Separate loops over 2 distinct inputs -> O(a + b)
function printBoth(users: string[], orders: string[]) {
  for (const u of users) console.log(u)   // O(a)
  for (const o of orders) console.log(o)  // O(b)
}

// Nested loops over 2 distinct inputs -> O(a * b)
function pairAll(users: string[], orders: string[]) {
  for (const u of users) {
    for (const o of orders) {
      console.log(u, o)
    }
  }
}
```

### Rule 4: Halving Input Size Each Step = `O(log n)`
Whenever the loop variable doubles (`i *= 2`) or remaining work splits in half (`n = Math.floor(n / 2)`), the complexity is **`O(log n)`**.

## Official References & Further Reading

- [Big-O Cheat Sheet (Time & Space Complexity Reference)](https://www.bigocheatsheet.com/)
- [MIT OpenCourseWare: Introduction to Algorithms](https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/)

## Challenges

### Challenge 1: Simplify These Big O Expressions

Simplify all three:
1. `O(500 + 3n + 10)`
2. `O(4n^2 + 1000n + 50 log n)`
3. `O(a + b^2 + 3a)` (where `a` and `b` are independent inputs)

<details>
<summary>Show solution</summary>

1. `O(500 + 3n + 10)` -> **`O(n)`** (drop constant `510` and multiplier `3`).
2. `O(4n^2 + 1000n + 50 log n)` -> **`O(n^2)`** (`n^2` dominates `n` and `log n`).
3. `O(a + b^2 + 3a)` -> **`O(a + b^2)`** (`a` and `b` are separate inputs so neither can drop the other, while `a + 3a` simplifies to `a`).

</details>

### Challenge 2: Determine the Big O of This Snippet

```ts
function mystery(arr: number[]) {
  let count = 0
  for (let i = 0; i < 100; i++) {
    count += arr[0] ?? 0
  }
  return count
}
```

What is the Big O of `mystery` with respect to array length `n`?

<details>
<summary>Show solution</summary>

**`O(1)` (Constant Time)!** Even though there is a `for` loop, its upper bound is fixed at `100` and **does not depend on input size `n`**. Whether `arr` holds 10 items or 10 million, it always executes exactly 100 operations!

</details>

## Summary

- Big O captures how operation count **scales with input size `n`**, independent of hardware speed.
- Memorize the 4 simplification rules: drop constants, drop non-dominant terms, assign distinct variables to distinct inputs (`a`, `b`), and spot halving loops as `O(log n)`.

Next: [Dissecting All 7 Time Complexity Classes with Real Code (`O(1)` to `O(2^n)` & `O(n!)`)](/en/blog/bigo-dasar-02-kelas-kompleksitas-waktu-dengan-kode).
