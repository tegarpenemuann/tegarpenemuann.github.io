---
title: "Basic Concurrency in Rust"
---

# Basic Concurrency in Rust

Rust is known for "fearless concurrency". Ownership and the type system help prevent many data races at compile time. In this part, we cover basic threads, message passing, and shared state.

## Threads

```rust
use std::thread;
use std::time::Duration;

fn main() {
    let handle = thread::spawn(|| {
        for i in 1..=3 {
            println!("worker {i}");
            thread::sleep(Duration::from_millis(100));
        }
    });

    handle.join().unwrap();
}
```

`join` waits for the thread to finish.


## Message Passing with Channels

```rust
use std::sync::mpsc;
use std::thread;

fn main() {
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || {
        tx.send("hello").unwrap();
    });
    println!("{}", rx.recv().unwrap());
}
```

Channels are great for sending data between threads without directly sharing memory.


## Shared State with Mutex and Arc

When you need shared state, use `Arc<Mutex<T>>`.

```rust
use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let counter = Arc::new(Mutex::new(0));
    let mut handles = vec![];

    for _ in 0..5 {
        let c = Arc::clone(&counter);
        handles.push(thread::spawn(move || {
            let mut n = c.lock().unwrap();
            *n += 1;
        }));
    }

    for h in handles { h.join().unwrap(); }
    println!("{}", *counter.lock().unwrap()); // 5
}
```


## Challenges

### Challenge 1: Spawn a Thread

Create a thread that prints "hello from thread", then wait for it to finish.

<details>
<summary>Show solution</summary>

```rust
use std::thread;

fn main() {
    let handle = thread::spawn(|| {
        println!("hello from thread");
    });
    handle.join().unwrap();
}
```

</details>

### Challenge 2: Counter with `Arc<Mutex<T>>`

Create 10 threads that each increment a shared counter by 1. Make sure the final result is 10.

<details>
<summary>Show solution</summary>

```rust
use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let counter = Arc::new(Mutex::new(0));
    let mut handles = vec![];

    for _ in 0..10 {
        let c = Arc::clone(&counter);
        handles.push(thread::spawn(move || {
            let mut n = c.lock().unwrap();
            *n += 1;
        }));
    }

    for h in handles { h.join().unwrap(); }
    println!("{}", *counter.lock().unwrap());
}
```

</details>


## Summary

- `thread::spawn` runs code on a new thread; `join` waits for it.
- Channels (`mpsc`) are good for message passing.
- `Arc<Mutex<T>>` is used for shared mutable state across threads.
- This is basic Rust concurrency; next steps: async/await, Tokio, Rayon.
