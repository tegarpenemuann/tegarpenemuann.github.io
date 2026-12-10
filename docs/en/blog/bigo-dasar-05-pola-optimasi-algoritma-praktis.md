---
title: "5 Practical Algorithm Optimization Patterns: From O(n^2) to O(n) (HashMap, Two Pointers, Sliding Window, Binary Search, Memoization)"
---

# 5 Practical Algorithm Optimization Patterns: From `O(n^2)` to `O(n)` (HashMap, Two Pointers, Sliding Window, Binary Search, Memoization)

Reading Big O is step one; the real payoff is knowing **how to refactor slow `O(n^2)` or `O(2^n)` code into `O(n)` or `O(log n)`**. Nearly 90% of real-world and interview optimizations boil down to mastering these **5 battle-tested patterns**!

## Pattern 1: HashMap / Set Lookup (`O(n^2)` -> `O(n)`)

**When to use:** Finding matching pairs, counting frequencies, or joining IDs across two arrays.

Classic **Two Sum** (find two indices adding up to `target`):

```ts
// BEFORE (Brute Force): Time O(n^2), Space O(1)
function twoSumSlow(nums: number[], target: number): [number, number] | null {
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      if (nums[i] + nums[j] === target) return [i, j]
    }
  }
  return null
}

// AFTER (HashMap): Time O(n), Space O(n)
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

## Pattern 2: Two Pointers (`O(n^2)` -> `O(n)` with `O(1)` Space!)

**When to use:** Working with **sorted arrays/strings** or scanning inward from both ends with zero extra memory!

```ts
// Time O(n), Space O(1)!
function hasPairSumSorted(sorted: number[], target: number): boolean {
  let left = 0
  let right = sorted.length - 1

  while (left < right) {
    const sum = sorted[left] + sorted[right]
    if (sum === target) return true
    if (sum < target) left++   // need a larger sum -> advance left pointer
    else right--               // sum too big -> retreat right pointer
  }
  return false
}
```

## Pattern 3: Sliding Window (`O(n * k)` -> `O(n)`)

**When to use:** Computing aggregates over **contiguous subarrays/substrings** of length `k` (7-day rolling traffic average, or max requests in a 60-second window!).

Instead of re-summing `k` items from scratch on every step, **add the new incoming right element and subtract the outgoing left element**!

```ts
// BEFORE: O(n * k) - re-sums k elements on every shift
// AFTER (Sliding Window): Time O(n), Space O(1)!
function maxSubarraySum(nums: number[], k: number): number {
  if (nums.length < k) return 0

  let windowSum = 0
  for (let i = 0; i < k; i++) windowSum += nums[i]

  let maxSum = windowSum
  for (let right = k; right < nums.length; right++) {
    windowSum += nums[right] - nums[right - k] // add right, drop left -> O(1)!
    if (windowSum > maxSum) maxSum = windowSum
  }
  return maxSum
}
```

## Pattern 4: Binary Search on Sorted / Monotonic Search Spaces (`O(n)` -> `O(log n)`)

**When to use:** Sorted arrays OR any monotonic predicate (`false, false, ..., true, true`).

Real-world example: pinpointing the very first broken commit (`isBadVersion`, the exact algorithm powering **`git bisect`**!):

```ts
// Finds the first index returning true in O(log n)!
function firstBadVersion(totalVersions: number, isBad: (v: number) => boolean): number {
  let left = 1
  let right = totalVersions

  while (left < right) {
    const mid = left + Math.floor((right - left) / 2)
    if (isBad(mid)) {
      right = mid      // mid is broken -> answer is mid or to its left
    } else {
      left = mid + 1   // mid is clean -> answer must be to its right
    }
  }
  return left
}
```

Out of 1 million commits, `git bisect` tests only **20 commits** to pinpoint the exact bug!

## Pattern 5: Memoization & Bottom-Up Dynamic Programming (`O(2^n)` -> `O(n)`)

**When to use:** Recursion recalculates the **exact same subproblems** over and over again (*overlapping subproblems*).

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

While `fibSlow(50)` hangs for hours, `fibOptimal(50)` completes in **under 0.01 ms**!

## Official References & Further Reading

- [CP-Algorithms: Binary Search & Sliding Window](https://cp-algorithms.com/)
- [NeetCode Roadmap: Algorithm Patterns](https://neetcode.io/roadmap)

## Challenges

### Challenge 1: Optimize First Non-Repeating Character (`O(n^2)` -> `O(n)`)

Given `"leetcode"`, the first character appearing only once is `'l'` (index `0`). Write an `O(n)` solution using a frequency `Map`!

<details>
<summary>Show solution</summary>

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
// Time: O(n + n) = O(n), Space: O(1) (bounded alphabet size)
```

</details>

### Challenge 2: Why Is `mid = left + Math.floor((right - left) / 2)` Safer Than `(left + right) / 2`?

In 32-bit integer languages (Go `int32`, Java `int`, C++ `int`), why is `left + (right - left) / 2` the standard Binary Search formula?

<details>
<summary>Show solution</summary>

When both `left` and `right` approach `2,147,483,647` (`INT_MAX`), adding `left + right` causes **signed integer overflow** into a negative number! Computing `left + (right - left) / 2` subtracts first so the intermediate value never overflows.

</details>

## Summary

- Reach for these 5 workhorse patterns whenever complexity gets ugly: **HashMap/Set** (`O(n)`), **Two Pointers** (`O(n)` + `O(1)` space), **Sliding Window** (`O(n)`), **Binary Search** (`O(log n)`), and **Memoization / Bottom-Up DP** (`O(2^n)` -> `O(n)`).

Next: [Real-World Production Practice: Code Refactoring, Live Benchmarks, N+1 Queries, & Database Indexes](/en/blog/bigo-dasar-06-praktek-asli-produksi-benchmark-db).
