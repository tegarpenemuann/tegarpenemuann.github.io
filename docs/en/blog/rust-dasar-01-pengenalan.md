---
title: "Rust Basics: Install, Cargo, and Your First Program"
---

# Rust Basics: Install, Cargo, and Your First Program

Rust is a systems programming language focused on **memory safety**, **performance**, and **concurrency** without a garbage collector. Rust is used for CLIs, backends, tooling, WebAssembly, and low-level systems.

## Why Rust?

- **Memory safety**: the compiler prevents many common memory bugs.
- **Performance**: close to C/C++.
- **Strong tooling**: Cargo, rustfmt, clippy.
- **Modern ecosystem**: crates.io and great documentation.

Rust has a learning curve, especially ownership, but it leads to fast and safe code.


## Installing Rust

The common way to install is via `rustup`:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

On Windows, use the official rustup installer from the Rust website. After install:

```bash
rustc --version
cargo --version
```


## Cargo and First Project

Create a new project:

```bash
cargo new hello-rust
cd hello-rust
cargo run
```

Important structure:

- `Cargo.toml`: metadata and dependencies.
- `src/main.rs`: main code.

Default `main.rs`:

```rust
fn main() {
    println!("Hello, world!");
}
```


## Challenges

### Challenge 1: Run the Program

Create a Rust project named `latihan-rust` and run it.

<details>
<summary>Show solution</summary>

```bash
cargo new latihan-rust
cd latihan-rust
cargo run
```

The output will show `Hello, world!`.

</details>

### Challenge 2: Change the Output

Modify the program to print your name and your goal for learning Rust.

<details>
<summary>Show solution</summary>

```rust
fn main() {
    println!("Name: Tegar");
    println!("Goal: Learn Rust for fast and safe backends.");
}
```

Run with `cargo run`.

</details>


## Summary

- Rust focuses on safety, performance, and concurrency.
- `rustup` manages toolchains; `cargo` manages projects.
- `cargo new`, `cargo run`, `cargo build` are basic commands.

Next: [Variables, Types, and Control Flow](/en/blog/rust-dasar-02-variabel-tipe-control-flow).
