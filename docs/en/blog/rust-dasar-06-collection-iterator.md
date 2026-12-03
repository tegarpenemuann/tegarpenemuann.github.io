---
title: "Collections, Iterators, and Closures"
---

# Collections, Iterators, and Closures

Rust has powerful standard collections: `Vec`, `String`, `HashMap`, and others. Iterators and closures make data processing expressive and efficient.

## Vec and HashMap

```rust
fn main() {
    let mut nums = vec![1, 2, 3];
    nums.push(4);
    println!("{:?}", nums);
}
```

`HashMap`:

```rust
use std::collections::HashMap;

fn main() {
    let mut scores = HashMap::new();
    scores.insert("Ani", 90);
    scores.insert("Budi", 85);
    println!("{:?}", scores.get("Ani"));
}
```


## Iterators

Iterators process items lazily.

```rust
let nums = vec![1, 2, 3, 4];
let doubled: Vec<i32> = nums.iter().map(|n| n * 2).collect();
println!("{:?}", doubled);
```

Common methods: `map`, `filter`, `fold`, `find`, `collect`.


## Closures

A closure is an anonymous function that can capture its environment.

```rust
let add = |a: i32, b: i32| a + b;
println!("{}", add(2, 3));
```

Closures are often used with iterators:

```rust
let evens: Vec<i32> = (1..=10).filter(|n| n % 2 == 0).collect();
```


## Challenges

### Challenge 1: Filter and Map

From a vector 1..=10, take even numbers and square them.

<details>
<summary>Show solution</summary>

```rust
fn main() {
    let result: Vec<i32> = (1..=10)
        .filter(|n| n % 2 == 0)
        .map(|n| n * n)
        .collect();
    println!("{:?}", result); // [4, 16, 36, 64, 100]
}
```

</details>

### Challenge 2: HashMap Count

Count simple word frequencies from a vector of strings.

<details>
<summary>Show solution</summary>

```rust
use std::collections::HashMap;

fn main() {
    let words = vec!["go", "rust", "go", "docker", "rust", "go"];
    let mut count: HashMap<&str, i32> = HashMap::new();
    for w in words {
        *count.entry(w).or_insert(0) += 1;
    }
    println!("{:?}", count);
}
```

</details>


## Summary

- `Vec` and `HashMap` are commonly used collections.
- Iterators provide expressive data pipelines.
- Closures fit well for small operations in `map/filter/fold`.

Next: [Traits, Generics, and Modules](/en/blog/rust-dasar-07-trait-generic-module).
