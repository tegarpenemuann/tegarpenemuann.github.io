---
title: "Error Handling: Result dan Option"
---

# Error Handling: Result dan Option

Rust tidak memakai exception seperti banyak bahasa lain. Error yang bisa dipulihkan biasanya direpresentasikan dengan `Result<T, E>`, sedangkan nilai yang mungkin tidak ada direpresentasikan dengan `Option<T>`.

## Option

`Option<T>` adalah `Some(T)` atau `None`.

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

`Result<T, E>` adalah `Ok(T)` atau `Err(E)`.

```rust
fn divide(a: f64, b: f64) -> Result<f64, String> {
    if b == 0.0 {
        Err("cannot divide by zero".to_string())
    } else {
        Ok(a / b)
    }
}
```

Tangani dengan `match`, `if let`, `unwrap_or`, atau operator `?`.


## Operator ?

`?` meneruskan error ke caller jika ada `Err`.

```rust
fn parse_and_double(s: &str) -> Result<i32, std::num::ParseIntError> {
    let n: i32 = s.parse()?;
    Ok(n * 2)
}
```

`?` bisa dipakai di fungsi yang return type-nya kompatibel (`Result`/`Option`).


## Challenge

### Challenge 1: Option Lookup

Buat fungsi `get_first(v: &Vec<i32>) -> Option<i32>` yang mengembalikan elemen pertama atau `None`.

<details>
<summary>Lihat solusi</summary>

```rust
fn get_first(v: &Vec<i32>) -> Option<i32> {
    if v.is_empty() { None } else { Some(v[0]) }
}

fn main() {
    println!("{:?}", get_first(&vec![1, 2, 3]));
    println!("{:?}", get_first(&vec![]));
}
```

Alternatif idiomatis: `v.first().copied()`.

</details>

### Challenge 2: Result Divide

Buat fungsi `safe_div(a: f64, b: f64) -> Result<f64, String>` dan tangani hasilnya di `main`.

<details>
<summary>Lihat solusi</summary>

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


## Ringkasan

- `Option<T>` untuk nilai yang mungkin tidak ada.
- `Result<T, E>` untuk operasi yang bisa gagal.
- Operator `?` membuat propagasi error lebih ringkas.

Lanjut ke [Collection, Iterator, dan Closure](/blog/rust-dasar-06-collection-iterator).
