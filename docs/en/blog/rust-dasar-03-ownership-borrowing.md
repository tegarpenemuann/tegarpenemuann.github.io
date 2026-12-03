---
title: "Ownership and Borrowing in Rust"
---

# Ownership and Borrowing in Rust

Ownership is a core Rust feature that makes memory safety possible without a garbage collector. It feels strict at first, but it prevents many bugs like use-after-free and data races.

## Ownership Rules

1. Each value has one owner.
2. There can only be one owner at a time.
3. When the owner goes out of scope, the value is dropped.

```rust
fn main() {
    let s = String::from("hello");
    println!("{}", s);
} // s is dropped here
```


## Move vs Clone

For types like `String`, assignment can move ownership:

```rust
let s1 = String::from("hi");
let s2 = s1; // move
// println!("{}", s1); // error: s1 was moved
println!("{}", s2);
```

If you need a copy, use `clone()`:

```rust
let s1 = String::from("hi");
let s2 = s1.clone();
println!("{} {}", s1, s2);
```


## Borrowing and References

Borrowing lets you borrow a value without taking ownership.

```rust
fn len(s: &String) -> usize {
    s.len()
}

fn main() {
    let s = String::from("rust");
    println!("{}", len(&s));
    println!("{}", s); // still usable
}
```

A mutable reference (`&mut`) can only exist once at a time in a given scope, and cannot coexist with immutable references.


## Challenges

### Challenge 1: Fix the Move Error

This code errors. Fix it so both strings can be printed.

```rust
fn main() {
    let a = String::from("hello");
    let b = a;
    println!("{}", a);
    println!("{}", b);
}
```

<details>
<summary>Show solution</summary>

```rust
fn main() {
    let a = String::from("hello");
    let b = a.clone();
    println!("{}", a);
    println!("{}", b);
}
```

Another alternative: use references if you don't need to own new data, but for this case `clone` is simple and clear.

</details>

### Challenge 2: Borrowing

Create a `print_len(s: &String)` function that prints the string length without taking ownership.

<details>
<summary>Show solution</summary>

```rust
fn print_len(s: &String) {
    println!("length: {}", s.len());
}

fn main() {
    let name = String::from("Rustacean");
    print_len(&name);
    println!("still usable: {}", name);
}
```

</details>


## Summary

- Ownership: one owner, value dropped when owner goes out of scope.
- Assignment of heap types like `String` can move.
- Borrowing with `&`/`&mut` borrows data without moving ownership.

Next: [Structs, Enums, and Pattern Matching](/en/blog/rust-dasar-04-struct-enum-match).
