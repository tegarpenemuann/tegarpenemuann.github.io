---
title: "Dissecting All 7 Time Complexity Classes with Real Code (O(1) to O(2^n) & O(n!))"
---

# Dissecting All 7 Time Complexity Classes with Real Code (`O(1)` to `O(2^n)` & `O(n!)`)

Big O truly clicks once you recognize **what each complexity class looks like in real code**. In this chapter we walk through all 7 Time Complexity classes alongside hidden quadratic traps inside everyday built-in methods!

## 1. `O(1)` - Constant Time (Instant!)

No matter whether your dataset has `10` or `100 million` elements, the operation count stays constant:

```ts
// Array indexing computes the memory offset directly: base + index * size
function getFirstAndLast(arr: number[]) {
  return [arr[0], arr[arr.length - 1]] // O(1)
}

// HashMap / Set lookup (average O(1))
const roleMap = new Map<string, string>([
  ['u1', 'admin'],
  ['u2', 'member'],
])
const role = roleMap.get('u2') // O(1)
```

## 2. `O(log n)` - Logarithmic Time (Blazing Fast!)

Every single step eliminates **half** of the remaining search space. Searching a sorted phone book of **1 billion people** takes at most **30 comparisons** (`log2(1,000,000,000) ~= 30`)!

```ts
// Binary Search on a sorted array -> O(log n)
function binarySearch(sorted: number[], target: number): number {
  let left = 0
  let right = sorted.length - 1

  while (left <= right) {
    const mid = Math.floor((left + right) / 2)
    if (sorted[mid] === target) return mid
    if (sorted[mid] < target) {
      left = mid + 1   // discard left half!
    } else {
      right = mid - 1  // discard right half!
    }
  }
  return -1
}
```

## 3. `O(n)` - Linear Time (Proportional Growth)

Work scales directly in proportion to `n`. Every element is touched a small constant number of times:

```ts
// Finding the maximum must inspect every element -> O(n)
function findMax(nums: number[]): number {
  let max = -Infinity
  for (const num of nums) {
    if (num > max) max = num
  }
  return max
}
```

> **Built-in methods that quietly run in `O(n)`**: `arr.includes()`, `arr.indexOf()`, `arr.find()`, `arr.filter()`, `arr.map()`, `arr.slice()`, `arr.shift()`, `arr.unshift()`, and `arr.splice()` are all **`O(n)`**!

## 4. `O(n log n)` - Linearithmic Time (Optimal General Sorting)

This is the mathematical speed limit for general comparison-based sorting algorithms (`Merge Sort`, `TimSort` in V8/Python, `pdqsort` in Go/Rust):

```ts
// Merge Sort: splits array log(n) levels deep, merging n items per level -> O(n log n)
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

## 5. `O(n^2)` - Quadratic Time (Danger Zone Above `n = 5,000`!)

Usually arises from **nested loops** over the same input, OR calling an `O(n)` helper (like `.includes()` or `.find()`) **inside an `O(n)` loop**!

```ts
// Slow duplicate check: explicit nested loop -> O(n^2)
function hasDuplicateSlow(nums: number[]): boolean {
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      if (nums[i] === nums[j]) return true
    }
  }
  return false
}

// Hidden quadratic trap: looks like 1 loop, actually O(n^2)!
function hasDuplicateHiddenQuadratic(nums: number[]): boolean {
  const seen: number[] = []
  for (const num of nums) {             // O(n)
    if (seen.includes(num)) return true // O(n) inside loop! Total = O(n^2)!
    seen.push(num)
  }
  return false
}
```

## 6. `O(2^n)` - Exponential Time (Doubles Every `+1` Input!)

Increasing `n` by just `1` doubles the workload. The classic example is naive recursive Fibonacci without caching:

```ts
// Naive Fibonacci: each call spawns 2 recursive calls -> O(2^n)
function fibSlow(n: number): number {
  if (n <= 1) return n
  return fibSlow(n - 1) + fibSlow(n - 2)
}
// fibSlow(45) already burns billions of calls and freezes the CPU!
```

## 7. `O(n!)` - Factorial Time (Extreme Growth)

Appears when generating **every possible ordering (permutation)** of `n` items (e.g., brute-force Traveling Salesman routes):
- `n = 5` -> `120` permutations.
- `n = 10` -> `3,628,800` permutations.
- `n = 15` -> `1.3 trillion` permutations!

```ts
// Generating all permutations -> O(n * n!)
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

## Official References & Further Reading

- [MDN: JavaScript Array Methods](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array)
- [VisuAlgo: Interactive Sorting & Binary Search Visualizations](https://visualgo.net/en)

## Challenges

### Challenge 1: Spot the Hidden Complexity in This Filter Function

What is the Time Complexity below when `users.length = n` and `bannedIds.length = m`?

```ts
function getActiveUsers(users: { id: string }[], bannedIds: string[]) {
  return users.filter((u) => !bannedIds.includes(u.id))
}
```

<details>
<summary>Show solution</summary>

**`O(n * m)`!** `users.filter()` runs `n` times, and on every element `bannedIds.includes()` performs an `O(m)` linear scan. Converting `bannedIds` once into `const bannedSet = new Set(bannedIds)` (`O(m)`) makes `bannedSet.has(u.id)` `O(1)`, slashing total time to **`O(n + m)`**!

</details>

### Challenge 2: Why Is `j = i + 1` Still `O(n^2)` Even Though It Runs Half as Many Pairs?

In `hasDuplicateSlow`, total comparisons equal `n * (n - 1) / 2`. Why is it still `O(n^2)` instead of `O(n^2 / 2)`?

<details>
<summary>Show solution</summary>

Expanding `n * (n - 1) / 2` gives `0.5 * n^2 - 0.5 * n`. Dropping the constant multiplier `0.5` and the non-dominant term `-0.5 * n` leaves **`O(n^2)`**.

</details>

## Summary

- Recognize each complexity signature in code: direct lookup (`O(1)`), halving (`O(log n)`), single pass (`O(n)`), divide-and-conquer sort (`O(n log n)`), nested loops (`O(n^2)`), branching recursion (`O(2^n)`), and permutations (`O(n!)`).
- Watch out for **hidden quadratic loops** whenever `.includes()`, `.find()`, or `.indexOf()` sits inside `.map()`, `.filter()`, or `for`!

Next: [Space Complexity, Recursion Call Stack, Auxiliary Space, and the Time-Space Tradeoff](/en/blog/bigo-dasar-03-space-complexity-call-stack-tradeoff).
