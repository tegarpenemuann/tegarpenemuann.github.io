---
title: "Collection, Iterator, dan Closure"
---

# Collection, Iterator, dan Closure

Rust punya collection standar yang kuat: `Vec`, `String`, `HashMap`, dan lainnya. Iterator dan closure membuat pemrosesan data jadi ekspresif dan efisien.

## Vec dan HashMap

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


## Iterator

Iterator memproses item secara lazy.

```rust
let nums = vec![1, 2, 3, 4];
let doubled: Vec<i32> = nums.iter().map(|n| n * 2).collect();
println!("{:?}", doubled);
```

Metode umum: `map`, `filter`, `fold`, `find`, `collect`.


## Closure

Closure adalah fungsi anonim yang bisa menangkap environment.

```rust
let add = |a: i32, b: i32| a + b;
println!("{}", add(2, 3));
```

Closure sering dipakai dengan iterator:

```rust
let evens: Vec<i32> = (1..=10).filter(|n| n % 2 == 0).collect();
```


## Challenge

### Challenge 1: Filter dan Map

Dari vector 1..=10, ambil angka genap lalu kuadratkan hasilnya.

<details>
<summary>Lihat solusi</summary>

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

Hitung frekuensi kata sederhana dari vector string.

<details>
<summary>Lihat solusi</summary>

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


## Ringkasan

- `Vec` dan `HashMap` adalah collection yang sering dipakai.
- Iterator memberi pipeline data yang ekspresif.
- Closure cocok untuk operasi kecil di `map/filter/fold`.

Lanjut ke [Trait, Generic, dan Module](/blog/rust-dasar-07-trait-generic-module).
