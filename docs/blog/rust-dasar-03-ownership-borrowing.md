---
title: "Ownership dan Borrowing di Rust"
---

# Ownership dan Borrowing di Rust

Ownership adalah fitur inti Rust yang membuat memory safety mungkin tanpa garbage collector. Awalnya terasa ketat, tapi ini mencegah banyak bug seperti use-after-free dan data race.

## Aturan Ownership

1. Setiap value punya satu owner.
2. Hanya ada satu owner pada satu waktu.
3. Saat owner keluar scope, value di-drop.

```rust
fn main() {
    let s = String::from("hello");
    println!("{}", s);
} // s di-drop di sini
```


## Move vs Clone

Untuk tipe seperti `String`, assignment bisa memindahkan ownership:

```rust
let s1 = String::from("hi");
let s2 = s1; // move
// println!("{}", s1); // error: s1 sudah moved
println!("{}", s2);
```

Jika butuh salinan, pakai `clone()`:

```rust
let s1 = String::from("hi");
let s2 = s1.clone();
println!("{} {}", s1, s2);
```


## Borrowing dan Reference

Borrowing memungkinkan meminjam value tanpa mengambil ownership.

```rust
fn len(s: &String) -> usize {
    s.len()
}

fn main() {
    let s = String::from("rust");
    println!("{}", len(&s));
    println!("{}", s); // masih bisa dipakai
}
```

Reference mutable (`&mut`) hanya boleh satu pada waktu yang sama dalam scope tertentu, dan tidak bisa bersamaan dengan reference immutable.


## Challenge

### Challenge 1: Fix Move Error

Kode ini error. Perbaiki agar bisa mencetak kedua string.

```rust
fn main() {
    let a = String::from("hello");
    let b = a;
    println!("{}", a);
    println!("{}", b);
}
```

<details>
<summary>Lihat solusi</summary>

```rust
fn main() {
    let a = String::from("hello");
    let b = a.clone();
    println!("{}", a);
    println!("{}", b);
}
```

Alternatif lain: pakai reference jika tidak perlu memiliki data baru, tapi untuk kasus ini `clone` sederhana dan jelas.

</details>

### Challenge 2: Borrowing

Buat fungsi `print_len(s: &String)` yang mencetak panjang string tanpa mengambil ownership.

<details>
<summary>Lihat solusi</summary>

```rust
fn print_len(s: &String) {
    println!("panjang: {}", s.len());
}

fn main() {
    let name = String::from("Rustacean");
    print_len(&name);
    println!("masih bisa pakai: {}", name);
}
```

</details>


## Ringkasan

- Ownership: satu owner, value di-drop saat owner keluar scope.
- Assignment tipe heap seperti `String` bisa move.
- Borrowing dengan `&`/`&mut` meminjam data tanpa memindahkan ownership.

Lanjut ke [Struct, Enum, dan Pattern Matching](/blog/rust-dasar-04-struct-enum-match).
