---
title: "Essential Data Structure Big O Cheat Sheet: Arrays, Linked Lists, HashMaps/Sets, Stacks/Queues, Heaps, & BST/B-Trees"
---

# Essential Data Structure Big O Cheat Sheet: Arrays, Linked Lists, HashMaps/Sets, Stacks/Queues, Heaps, & BST/B-Trees

Choosing the right data structure often **solves your Big O bottleneck automatically** with zero clever algorithm tricks. Here is the complete Big O cheat sheet plus 3 everyday traps that silently slow down production apps!

## 1. Data Structure Big O Cheat Sheet (Average Case)

| Data Structure | Access (Index) | Search | Insert (Front / Back) | Delete (Front / Back) | Best Used For |
|---|---|---|---|---|---|
| **Array / Slice** | **`O(1)`** | `O(n)` | `O(n)` / **`O(1)*`** | `O(n)` / **`O(1)`** | Indexed lists, iteration, CPU cache locality |
| **Doubly Linked List** | `O(n)` | `O(n)` | **`O(1)`** / **`O(1)`** | **`O(1)`** / **`O(1)`** | True Queues, LRU Cache (`Map` + Doubly Linked List) |
| **HashMap / HashSet** | N/A | **`O(1)`** | **`O(1)`** | **`O(1)`** | Key/ID lookups, deduplication, frequency counting |
| **Stack (LIFO)** | N/A | `O(n)` | **`O(1)`** (push) | **`O(1)`** (pop) | Undo/Redo, call stacks, bracket parsing |
| **Queue (FIFO)** | N/A | `O(n)` | **`O(1)`** (enqueue) | **`O(1)`** (dequeue)* | Job queues, BFS (*backed by linked list / ring buffer!) |
| **Balanced BST / B-Tree** | N/A | **`O(log n)`** | **`O(log n)`** | **`O(log n)`** | Always-sorted data, range queries (`BETWEEN`), DB Indexes! |
| **Binary Heap (Priority Queue)** | `O(1)` (peek min/max) | `O(n)` | **`O(log n)`** | **`O(log n)`** (pop min/max) | Top-K items, priority job schedulers, Dijkstra |

> `*` `O(1)` amortized at array tail. HashMap worst-case is `O(n)` under extreme hash collisions, though modern hash functions maintain `O(1)` in practice.

## 2. 3 Everyday Data Structure Traps That Secretly Run in `O(n^2)`!

### Trap 1: Using `array.shift()` as a Queue!
Using `queue.push(x)` + `queue.shift()` in JavaScript looks clean, but **`shift()` shifts every remaining element left by one slot (`O(n)`)**! Draining 100,000 items with `while (queue.length) queue.shift()` silently degrades to **`O(n^2)`**!

```ts
// SIMPLE O(1) QUEUE with a head index pointer (no shift()!):
class FastQueue<T> {
  private items: T[] = []
  private head = 0

  enqueue(value: T) {
    this.items.push(value) // O(1)
  }

  dequeue(): T | undefined {
    if (this.head >= this.items.length) return undefined
    const item = this.items[this.head++] // O(1)!
    // Periodically compact array to reclaim memory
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

### Trap 2: String Concatenation Inside a Loop (`O(n^2)`)
In Go, Java, Python, and C#, strings are **immutable**! Running `s = s + part` `n` times repeatedly allocates and copies increasingly huge strings (`1 + 2 + ... + n` -> **`O(n^2)`**)!

```go
// SLOW in Go: O(n^2) repeated allocations!
var s string
for _, w := range words {
    s += w
}

// FAST in Go: O(n) using strings.Builder!
var sb strings.Builder
for _, w := range words {
    sb.WriteString(w)
}
result := sb.String()
```

In JavaScript/TypeScript, push pieces into `const parts: string[] = []` and call `parts.join('')` (`O(n)`).

### Trap 3: Using `Array.includes()` on Large Blocklists
Checking 10,000 requests against a 5,000-ID array with `.includes()` burns `50 million` comparisons. Convert it once into `new Set(blockedIds)` so every `.has(id)` check runs in **`O(1)`**!

## 3. Why Do Databases (PostgreSQL/MySQL) Default to B-Trees Instead of HashMaps?

HashMaps offer `O(1)` exact equality (`WHERE id = 42`), **but they store keys unordered**! HashMaps cannot efficiently answer:
- `WHERE created_at BETWEEN '2026-01-01' AND '2026-01-31'`
- `ORDER BY price ASC LIMIT 20`
- `WHERE name LIKE 'Teg%'`

**B-Trees** keep keys sorted in a very shallow tree (just 4 levels deep can index hundreds of millions of rows!), delivering **`O(log n)`** performance for both point lookups and range scans!

## Official References & Further Reading

- [Big-O Cheat Sheet: Data Structure Operations](https://www.bigocheatsheet.com/)
- [PostgreSQL Official Docs: Index Types (B-Tree vs Hash)](https://www.postgresql.org/docs/current/indexes-types.html)

## Challenges

### Challenge 1: Best Data Structure for "Top 10 Highest Scores" Out of 1 Million Players

You stream 1 million player scores and always want the top 10. Why is a **Min-Heap of size 10** far better than sorting the full array (`O(n log n)`)?

<details>
<summary>Show solution</summary>

With a **Min-Heap of size `k = 10`**, each incoming score compares against the heap root (`O(1)`): if larger, replace root and sift down in `O(log 10)` (~3 steps!). Total work across 1 million items is only **`O(n log k)`** using **`O(k)`** RAM (holding just 10 numbers!), beating `O(n log n)` time and `O(n)` memory by miles.

</details>

### Challenge 2: Which Data Structures Power an `O(1)` LRU Cache?

How does an LRU (Least Recently Used) Cache execute `get(key)` and `put(key, val)` while promoting recently used keys to the front in **`O(1)`**?

<details>
<summary>Show solution</summary>

Combine a **HashMap (`O(1)` node lookup by key)** with a **Doubly Linked List (`O(1)` move-to-head and evict-tail)**! In JavaScript, built-in `Map` preserves insertion order internally, so `delete(key)` + `set(key, val)` gives a clean `O(1)` LRU Cache out of the box.

</details>

## Summary

- Pick `Map`/`Set` for `O(1)` lookups, `FastQueue` (not `array.shift()`!) for queues, `Heap` for Top-K/priority tasks, and **B-Trees** for ordered range queries.
- Avoid repeated string concatenation in loops (`strings.Builder` / `array.join('')`) to prevent hidden `O(n^2)` allocations.

Next: [5 Practical Algorithm Optimization Patterns: From `O(n^2)` to `O(n)` (HashMap, Two Pointers, Sliding Window, Binary Search, Memoization)](/en/blog/bigo-dasar-05-pola-optimasi-algoritma-praktis).
