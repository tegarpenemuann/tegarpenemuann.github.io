---
title: "Error Handling: Result and Option"
---

# Error Handling: Result and Option

Rust doesn't use exceptions like many other languages. Recoverable errors are usually represented with `Result<T, E>`, while values that may be absent are represented with `Option<T>`.

## Option

`Option<T>` is `Some(T)` or `None`.

```rust
fn find_even(n: i32) -> Option<i32> {
    if n % 2 == 0 { Some(n) } else { None }
}

fn main() {
    match find_even(4) {
        Some(v) => println!("even: {}", v),
        None => println!("not even"),
    }
}
```


## Result

`Result<T, E>` is `Ok(T)` or `Err(E)`.

```rust
fn divide(a: f64, b: f64) -> Result<f64, String> {
    if b == 0.0 {
        Err("cannot divide by zero".to_string())
    } else {
        Ok(a / b)
    }
}
```

Handle it with `match`, `if let`, `unwrap_or`, or the `?` operator.


## The ? Operator

`?` propagates an error to the caller if there's an `Err`.

```rust
fn parse_and_double(s: &str) -> Result<i32, std::num::ParseIntError> {
    let n: i32 = s.parse()?;
    Ok(n * 2)
}
```

`?` can be used in functions with compatible return types (`Result`/`Option`).


## Challenges

### Challenge 1: Option Lookup

Create a `get_first(v: &Vec<i32>) -> Option<i32>` function that returns the first element or `None`.

<details>
<summary>Show solution</summary>

```rust
fn get_first(v: &Vec<i32>) -> Option<i32> {
    if v.is_empty() { None } else { Some(v[0]) }
}

fn main() {
    println!("{:?}", get_first(&vec![1, 2, 3]));
    println!("{:?}", get_first(&vec![]));
}
```

Idiomatic alternative: `v.first().copied()`.

</details>

### Challenge 2: Result Divide

Create a `safe_div(a: f64, b: f64) -> Result<f64, String>` function and handle the result in `main`.

<details>
<summary>Show solution</summary>

```rust
fn safe_div(a: f64, b: f64) -> Result<f64, String> {
    if b == 0.0 {
        Err("division by zero".to_string())
    } else {
        Ok(a / b)
    }
}

fn main() {
    match safe_div(10.0, 2.0) {
        Ok(v) => println!("result: {}", v),
        Err(e) => println!("error: {}", e),
    }
}
```

</details>


## Summary

- `Option<T>` for values that may be absent.
- `Result<T, E>` for operations that can fail.
- The `?` operator makes error propagation concise.

Next: [Collections, Iterators, and Closures](/en/blog/rust-dasar-06-collection-iterator).
