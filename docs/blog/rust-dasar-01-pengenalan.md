---
title: "Pengenalan Rust: Install, Cargo, dan Program Pertama"
---

# Pengenalan Rust: Install, Cargo, dan Program Pertama

Rust adalah bahasa pemrograman sistem yang fokus pada **keamanan memori**, **performa**, dan **konkurensi** tanpa garbage collector. Rust banyak dipakai untuk CLI, backend, tooling, WebAssembly, hingga sistem tingkat rendah.

## Kenapa Rust?

- **Memory safety**: compiler mencegah banyak bug memori umum.
- **Performa**: mendekati C/C++.
- **Tooling kuat**: Cargo, rustfmt, clippy.
- **Ekosistem modern**: crates.io dan dokumentasi yang baik.

Rust punya kurva belajar, terutama di ownership, tapi hasilnya kode yang cepat dan aman.


## Install Rust

Cara umum install adalah lewat `rustup`:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

Di Windows, gunakan installer rustup dari situs resmi Rust. Setelah install:

```bash
rustc --version
cargo --version
```


## Cargo dan Proyek Pertama

Buat proyek baru:

```bash
cargo new hello-rust
cd hello-rust
cargo run
```

Struktur penting:

- `Cargo.toml`: metadata dan dependency.
- `src/main.rs`: kode utama.

`main.rs` default:

```rust
fn main() {
    println!("Hello, world!");
}
```


## Challenge

### Challenge 1: Jalankan Program

Buat proyek Rust bernama `latihan-rust` dan jalankan.

<details>
<summary>Lihat solusi</summary>

```bash
cargo new latihan-rust
cd latihan-rust
cargo run
```

Output akan menampilkan `Hello, world!`.

</details>

### Challenge 2: Ubah Output

Ubah program agar mencetak nama kamu dan tujuan belajar Rust.

<details>
<summary>Lihat solusi</summary>

```rust
fn main() {
    println!("Nama: Tegar");
    println!("Tujuan: Belajar Rust untuk backend yang cepat dan aman.");
}
```

Jalankan dengan `cargo run`.

</details>


## Ringkasan

- Rust fokus pada safety, performance, dan concurrency.
- `rustup` mengelola toolchain; `cargo` mengelola proyek.
- `cargo new`, `cargo run`, `cargo build` adalah command dasar.

Lanjut ke [Variabel, Tipe Data, dan Control Flow](/blog/rust-dasar-02-variabel-tipe-control-flow).
