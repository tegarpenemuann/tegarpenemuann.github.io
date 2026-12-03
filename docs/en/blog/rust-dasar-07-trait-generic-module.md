---
title: "Traits, Generics, and Modules"
---

# Traits, Generics, and Modules

As code grows, you need abstraction and organization. Rust provides **traits** for shared behavior, **generics** for reusable code, and **modules** for project structure.

## Traits

A trait is like an interface: it defines methods that must be implemented.

```rust
trait Speak {
    fn speak(&self) -> String;
}

struct Dog;
impl Speak for Dog {
    fn speak(&self) -> String { "woof".to_string() }
}
```


## Generics

Generics make functions/structs work with many types.

```rust
fn largest<T: PartialOrd + Copy>(items: &[T]) -> T {
    let mut max = items[0];
    for &item in items.iter() {
        if item > max { max = item; }
    }
    max
}
```

Trait bounds (`T: PartialOrd`) constrain allowed types.


## Modules

Modules help organize code.

```rust
mod math {
    pub fn add(a: i32, b: i32) -> i32 { a + b }
}

fn main() {
    println!("{}", math::add(2, 3));
}
```

In real projects, modules are usually split into files/folders with `mod` and `pub`.


## Challenges

### Challenge 1: Trait

Create an `Area` trait with `area(&self) -> f64`, then implement it for a `Rectangle` struct.

<details>
<summary>Show solution</summary>

```rust
trait Area {
    fn area(&self) -> f64;
}

struct Rectangle {
    w: f64,
    h: f64,
}

impl Area for Rectangle {
    fn area(&self) -> f64 { self.w * self.h }
}

fn main() {
    let r = Rectangle { w: 3.0, h: 4.0 };
    println!("{}", r.area());
}
```

</details>

### Challenge 2: Generic Function

Create a generic `identity<T>(x: T) -> T` function.

<details>
<summary>Show solution</summary>

```rust
fn identity<T>(x: T) -> T {
    x
}

fn main() {
    println!("{}", identity(10));
    println!("{}", identity("hello"));
}
```

</details>


## Summary

- Traits define shared behavior.
- Generics make code reusable with type safety.
- Modules organize code and visibility (`pub`).

Next: [Basic Concurrency in Rust](/en/blog/rust-dasar-08-concurrency).
