---
title: "Variables, Types, and Control Flow in Rust"
---

# Variables, Types, and Control Flow in Rust

Rust is statically typed, but it often infers types. Variables are **immutable** by default, which helps prevent accidental state changes.

## Variables and Mutability

```rust
fn main() {
    let x = 5;
    let mut y = 10;
    y += 1;
    println!("{} {}", x, y);
}
```

- `let x = 5`: immutable.
- `let mut y`: mutable.

Shadowing is also allowed:

```rust
let x = 5;
let x = x + 1;
```


## Basic Types

Common types: `i32`, `u64`, `f64`, `bool`, `char`, `&str`, `String`.

```rust
let age: i32 = 25;
let price: f64 = 19.99;
let active: bool = true;
let letter: char = 'R';
let name: &str = "Rust";
```

Type conversion is usually explicit with `as` or parsing methods.


## Control Flow

`if` is an expression:

```rust
let n = 7;
let kind = if n % 2 == 0 { "even" } else { "odd" };
println!("{}", kind);
```

Loops:

```rust
for i in 1..=5 {
    println!("{}", i);
}
```

`while` and `loop` are also available. `match` is very powerful (covered more with enums).


## Challenges

### Challenge 1: Mutable Counter

Create a mutable counter starting at 0, increment it 3 times, then print it.

<details>
<summary>Show solution</summary>

```rust
fn main() {
    let mut counter = 0;
    counter += 1;
    counter += 1;
    counter += 1;
    println!("counter: {}", counter);
}
```

</details>

### Challenge 2: If Expression

Create a `score` variable and set `status` to "pass" if >= 75, otherwise "remedial".

<details>
<summary>Show solution</summary>

```rust
fn main() {
    let score = 80;
    let status = if score >= 75 { "pass" } else { "remedial" };
    println!("{}", status);
}
```

</details>


## Summary

- Rust variables are immutable by default; use `mut` for mutable.
- Types are static, often inferred.
- `if` can be used as an expression; main loops: `for`, `while`, `loop`.

Next: [Ownership and Borrowing](/en/blog/rust-dasar-03-ownership-borrowing).
