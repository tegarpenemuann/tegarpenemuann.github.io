---
title: "Concurrency Dasar di Rust"
---

# Concurrency Dasar di Rust

Rust terkenal dengan motto "fearless concurrency". Ownership dan type system membantu mencegah banyak data race saat compile time. Di part ini kita bahas dasar thread, message passing, dan shared state.

## Thread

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

`join` menunggu thread selesai.


## Message Passing dengan Channel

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

Channel bagus untuk mengirim data antar thread tanpa berbagi memory langsung.


## Shared State dengan Mutex dan Arc

Saat perlu shared state, gunakan `Arc<Mutex<T>>`.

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


## Challenge

### Challenge 1: Spawn Thread

Buat thread yang mencetak "hello from thread", lalu tunggu sampai selesai.

<details>
<summary>Lihat solusi</summary>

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

### Challenge 2: Counter dengan `Arc<Mutex<T>>`

Buat 10 thread yang masing-masing menambah counter bersama sebanyak 1. Pastikan hasil akhir 10.

<details>
<summary>Lihat solusi</summary>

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


## Ringkasan

- `thread::spawn` menjalankan kode di thread baru; `join` menunggu selesai.
- Channel (`mpsc`) cocok untuk message passing.
- `Arc<Mutex<T>>` dipakai untuk shared mutable state antar thread.
- Ini dasar concurrency Rust; langkah lanjut: async/await, Tokio, Rayon.
