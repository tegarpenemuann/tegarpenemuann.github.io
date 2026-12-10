---
title: "Space Complexity, Recursion Call Stack, Auxiliary Space, and the Time-Space Tradeoff"
---

# Space Complexity, Recursion Call Stack, Auxiliary Space, and the Time-Space Tradeoff

Big O does not only measure **CPU time (Time Complexity)**; it also measures **memory usage (Space Complexity)**. A lightning-fast algorithm that allocates 4 GB of RAM per API request will still get your container **OOM Killed** in production!

## 1. Auxiliary Space vs Total Space

In interviews and production reviews, **Space Complexity** usually refers to **Auxiliary Space**: the **extra memory allocated by your algorithm beyond the input itself**.

### `O(1)` Space (In-Place)
Uses only a few primitive variables (`sum`, `i`), whether the input has 10 or 10 million numbers:

```ts
function sumArray(nums: number[]): number {
  let sum = 0 // O(1) space
  for (let i = 0; i < nums.length; i++) {
    sum += nums[i]
  }
  return sum
}
```

### `O(n)` Space
Allocates a new array, `Map`, or `Set` that grows proportionally with `n`:

```ts
function doubleAll(nums: number[]): number[] {
  const result: number[] = [] // grows to length n -> O(n) space
  for (const num of nums) {
    result.push(num * 2)
  }
  return result
}
```

### `O(n^2)` Space
Allocates an `n x n` 2D grid:

```ts
function buildMatrix(n: number): number[][] {
  return Array.from({ length: n }, () => new Array(n).fill(0)) // O(n^2) space
}
```

## 2. The Hidden Memory Cost: Recursion Call Stack!

Many developers assume a recursive function without extra arrays uses `O(1)` space. **False!**

Every recursive call pushes a **stack frame** (arguments, locals, return address) onto the **Call Stack** until the base case unwinds:

```ts
// Recursive factorial: stacks n frames simultaneously on the Call Stack!
// Time: O(n), Space: O(n) -> risks Stack Overflow at n = 100,000!
function factorialRecursive(n: number): number {
  if (n <= 1) return 1
  return n * factorialRecursive(n - 1)
}

// Iterative version: same O(n) time, O(1) space, zero Stack Overflow risk!
function factorialIterative(n: number): number {
  let result = 1
  for (let i = 2; i <= n; i++) {
    result *= i
  }
  return result
}
```

> **Quick rule for recursion space**: Space Complexity equals the **maximum depth of the recursion tree**!
> - Linear recursion (depth `n`): **`O(n)` space**.
> - Recursive Binary Search (depth `log n`): **`O(log n)` space** (while iterative `while`-loop Binary Search is `O(1)` space!).

## 3. The Time-Space Tradeoff: Spend a Little RAM for Massive Speedups!

In real systems, **RAM is far cheaper than user wait time**. The **Time-Space Tradeoff** intentionally allocates `O(n)` memory (`Map`, `Set`, memoization, or Redis cache) to slash runtime dramatically!

| Problem | Without Extra Memory | With Time-Space Tradeoff |
|---|---|---|
| Check array duplicates | Time `O(n^2)`, Space `O(1)` | `Set`: Time **`O(n)`**, Space `O(n)` |
| Nth Fibonacci | Time `O(2^n)`, Space `O(n)` | Memo `Map`: Time **`O(n)`**, Space `O(n)` |
| Repeated DB queries | Time `O(n)` disk I/O | Redis Cache: Time **`O(1)`**, Space `O(k)` RAM |

```ts
// Practical tradeoff: invest O(n) RAM in a Set to drop time from O(n^2) -> O(n)!
function hasDuplicateFast(nums: number[]): boolean {
  const seen = new Set<number>() // Space O(n)
  for (const num of nums) {      // Time O(n)
    if (seen.has(num)) return true // O(1)
    seen.add(num)
  }
  return false
}
```

## 4. Amortized Complexity: Why `array.push()` / Go `append()` Is Still `O(1)`

Dynamic arrays (JS `Array`, Go `slice`, Python `list`) allocate a backing buffer (say capacity 8). When the 9th item arrives, the runtime allocates a **2x larger buffer (16)** and copies the 8 existing items (`O(n)`).

Why is `push()` still considered **`O(1)` amortized**?
Because doubling happens exponentially rarely (at sizes 1, 2, 4, 8, 16, 32, ...). Spreading the occasional copy cost across all `n` pushes yields fewer than 3 operations per push on average (**`O(1)` amortized**)!

## Official References & Further Reading

- [Big-O Cheat Sheet: Space Complexities](https://www.bigocheatsheet.com/)
- [Wikipedia: Amortized Analysis](https://en.wikipedia.org/wiki/Amortized_analysis)

## Challenges

### Challenge 1: Analyze Time and Space Complexity of `reverseInPlace`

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
<summary>Show solution</summary>

- **Time Complexity**: **`O(n)`** (`n / 2` swaps).
- **Space Complexity**: **`O(1)`** (constant auxiliary space using just `left` and `right` pointers to mutate the array in-place).

</details>

### Challenge 2: Why Does `fibSlow(n)` Take `O(2^n)` Time Yet Only `O(n)` Space?

Many people assume `fibSlow(n)` also uses `O(2^n)` memory. Why is its Space Complexity only `O(n)`?

<details>
<summary>Show solution</summary>

Although the full call tree contains ~`2^n` nodes, the CPU executes **one branch depth-first at a time**. As soon as one call returns, its stack frame is popped and freed before sibling branches run. Because call-stack depth never exceeds `n`, peak space is **`O(n)`**, not `O(2^n)`.

</details>

## Summary

- **Space Complexity** tracks auxiliary memory including **recursion call stacks**.
- Apply **Time-Space Tradeoffs** (`Set`/`Map`/memoization) to turn `O(n^2)` or `O(2^n)` bottlenecks into `O(n)`.
- Remember **`O(1)` amortized** resizing on dynamic arrays (`push()` / Go `append()`).

Next: [Essential Data Structure Big O Cheat Sheet: Arrays, Linked Lists, HashMaps/Sets, Stacks/Queues, Heaps, & BST/B-Trees](/en/blog/bigo-dasar-04-kompleksitas-struktur-data-cheatsheet).
