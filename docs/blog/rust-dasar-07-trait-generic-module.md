---
title: "Trait, Generic, dan Module"
---

# Trait, Generic, dan Module

Saat kode makin besar, kamu perlu abstraksi dan organisasi. Rust menyediakan **trait** untuk perilaku bersama, **generic** untuk kode reusable, dan **module** untuk struktur proyek.

## Trait

Trait mirip interface: mendefinisikan method yang harus diimplementasikan.

```rust
trait Speak {
    fn speak(&self) -> String;
}

struct Dog;
impl Speak for Dog {
    fn speak(&self) -> String { "woof".to_string() }
}
```


## Generic

Generic membuat fungsi/struct bekerja dengan banyak tipe.

```rust
fn largest<T: PartialOrd + Copy>(items: &[T]) -> T {
    let mut max = items[0];
    for &item in items.iter() {
        if item > max { max = item; }
    }
    max
}
```

Trait bound (`T: PartialOrd`) membatasi tipe yang diizinkan.


## Module

Module membantu mengorganisasi kode.

```rust
mod math {
    pub fn add(a: i32, b: i32) -> i32 { a + b }
}

fn main() {
    println!("{}", math::add(2, 3));
}
```

Di proyek nyata, module biasanya dipisah ke file/folder dengan `mod` dan `pub`.


## Challenge

### Challenge 1: Trait

Buat trait `Area` dengan method `area(&self) -> f64`, lalu implementasikan untuk struct `Rectangle`.

<details>
<summary>Lihat solusi</summary>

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

Buat fungsi generic `identity<T>(x: T) -> T`.

<details>
<summary>Lihat solusi</summary>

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


## Ringkasan

- Trait mendefinisikan perilaku bersama.
- Generic membuat kode reusable dengan type safety.
- Module mengorganisasi kode dan visibilitas (`pub`).

Lanjut ke [Concurrency Dasar di Rust](/blog/rust-dasar-08-concurrency).
