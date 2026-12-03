---
title: "Variabel, Tipe Data, dan Control Flow di Rust"
---

# Variabel, Tipe Data, dan Control Flow di Rust

Rust bersifat statically typed, tapi sering bisa menginfer tipe. Variabel default-nya **immutable**, yang membantu mencegah perubahan state tak sengaja.

## Variabel dan Mutability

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

Shadowing juga diperbolehkan:

```rust
let x = 5;
let x = x + 1;
```


## Tipe Data Dasar

Tipe umum: `i32`, `u64`, `f64`, `bool`, `char`, `&str`, `String`.

```rust
let age: i32 = 25;
let price: f64 = 19.99;
let active: bool = true;
let letter: char = 'R';
let name: &str = "Rust";
```

Konversi tipe biasanya eksplisit dengan `as` atau metode parsing.


## Control Flow

`if` adalah ekspresi:

```rust
let n = 7;
let kind = if n % 2 == 0 { "even" } else { "odd" };
println!("{}", kind);
```

Loop:

```rust
for i in 1..=5 {
    println!("{}", i);
}
```

`while` dan `loop` juga tersedia. `match` sangat kuat (dibahas lebih dalam saat enum).


## Challenge

### Challenge 1: Mutable Counter

Buat variabel counter mutable mulai dari 0, tambah 3 kali, lalu cetak hasilnya.

<details>
<summary>Lihat solusi</summary>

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

Buat variabel `score` dan set `status` menjadi "lulus" jika >= 75, selain itu "remedial".

<details>
<summary>Lihat solusi</summary>

```rust
fn main() {
    let score = 80;
    let status = if score >= 75 { "lulus" } else { "remedial" };
    println!("{}", status);
}
```

</details>


## Ringkasan

- Variabel Rust immutable secara default; pakai `mut` untuk mutable.
- Tipe statis, sering diinfer.
- `if` bisa dipakai sebagai ekspresi; loop utama: `for`, `while`, `loop`.

Lanjut ke [Ownership dan Borrowing](/blog/rust-dasar-03-ownership-borrowing).
