---
title: "Struct, Enum, dan Pattern Matching"
---

# Struct, Enum, dan Pattern Matching

Rust punya tipe data kuat untuk memodelkan domain: `struct` untuk data terstruktur, `enum` untuk variasi state, dan `match` untuk menangani semua kemungkinan dengan aman.

## Struct

```rust
struct User {
    id: u32,
    name: String,
    active: bool,
}

fn main() {
    let user = User {
        id: 1,
        name: String::from("Ani"),
        active: true,
    };
    println!("{}", user.name);
}
```

Struct bisa punya method lewat `impl`.

```rust
impl User {
    fn deactivate(&mut self) {
        self.active = false;
    }
}
```


## Enum

Enum merepresentasikan satu dari beberapa kemungkinan.

```rust
enum Status {
    Pending,
    Processing,
    Done,
}
```

Enum juga bisa membawa data:

```rust
enum Payment {
    Cash(u32),
    Transfer { bank: String, amount: u32 },
}
```


## Match

`match` memaksa kamu menangani semua case (exhaustive).

```rust
fn label(status: Status) -> &'static str {
    match status {
        Status::Pending => "pending",
        Status::Processing => "processing",
        Status::Done => "done",
    }
}
```

`Option<T>` dan `Result<T, E>` adalah enum standar yang sangat sering dipakai.


## Challenge

### Challenge 1: Struct Method

Buat struct `Counter` dengan field `value: i32` dan method `inc` yang menambah 1.

<details>
<summary>Lihat solusi</summary>

```rust
struct Counter {
    value: i32,
}

impl Counter {
    fn inc(&mut self) {
        self.value += 1;
    }
}

fn main() {
    let mut c = Counter { value: 0 };
    c.inc();
    c.inc();
    println!("{}", c.value); // 2
}
```

</details>

### Challenge 2: Enum + Match

Buat enum `Command` dengan `Start` dan `Stop`, lalu fungsi yang mengembalikan string berdasarkan command.

<details>
<summary>Lihat solusi</summary>

```rust
enum Command {
    Start,
    Stop,
}

fn handle(cmd: Command) -> &'static str {
    match cmd {
        Command::Start => "starting",
        Command::Stop => "stopping",
    }
}

fn main() {
    println!("{}", handle(Command::Start));
}
```

</details>


## Ringkasan

- `struct` memodelkan data dengan field bernama.
- `enum` memodelkan variasi state, bisa membawa data.
- `match` aman karena exhaustive.

Lanjut ke [Error Handling: Result dan Option](/blog/rust-dasar-05-error-handling).
