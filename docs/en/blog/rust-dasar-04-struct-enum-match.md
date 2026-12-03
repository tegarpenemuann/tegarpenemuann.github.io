---
title: "Structs, Enums, and Pattern Matching"
---

# Structs, Enums, and Pattern Matching

Rust has strong data types for modeling domains: `struct` for structured data, `enum` for state variants, and `match` for handling all possibilities safely.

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

Structs can have methods via `impl`.

```rust
impl User {
    fn deactivate(&mut self) {
        self.active = false;
    }
}
```


## Enum

An enum represents one of several possibilities.

```rust
enum Status {
    Pending,
    Processing,
    Done,
}
```

Enums can also carry data:

```rust
enum Payment {
    Cash(u32),
    Transfer { bank: String, amount: u32 },
}
```


## Match

`match` forces you to handle all cases (exhaustive).

```rust
fn label(status: Status) -> &'static str {
    match status {
        Status::Pending => "pending",
        Status::Processing => "processing",
        Status::Done => "done",
    }
}
```

`Option<T>` and `Result<T, E>` are standard enums used very often.


## Challenges

### Challenge 1: Struct Method

Create a `Counter` struct with a `value: i32` field and an `inc` method that adds 1.

<details>
<summary>Show solution</summary>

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

Create a `Command` enum with `Start` and `Stop`, then a function returning a string based on the command.

<details>
<summary>Show solution</summary>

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


## Summary

- `struct` models data with named fields.
- `enum` models state variants, can carry data.
- `match` is safe because it's exhaustive.

Next: [Error Handling: Result and Option](/en/blog/rust-dasar-05-error-handling).
