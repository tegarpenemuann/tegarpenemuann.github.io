---
title: "Goroutines, Channels, and WaitGroup"
---

# Goroutines, Channels, and WaitGroup

Concurrency is one of Go's core strengths. With goroutines, channels, and `sync.WaitGroup`, we can run work concurrently, coordinate results, and wait for everything to finish correctly.

## Concurrency vs Parallelism

- **Concurrency**: structuring a program so multiple tasks can make progress.
- **Parallelism**: multiple tasks actually running at the same time on different cores.

Go makes concurrency feel lightweight through goroutines. The Go runtime schedules goroutines onto OS threads.


## Goroutines

A goroutine starts with the `go` keyword:

```go
package main

import (
	"fmt"
	"time"
)

func main() {
	go fmt.Println("runs in a goroutine")
	fmt.Println("runs in main")

	time.Sleep(100 * time.Millisecond)
}
```

The problem is that `time.Sleep` is not a reliable way to wait for goroutines. If main exits first, goroutines may stop with it.


## WaitGroup

`sync.WaitGroup` is used to wait for a group of goroutines to finish.

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var wg sync.WaitGroup

	for i := 1; i <= 3; i++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			fmt.Println("worker", id)
		}(i)
	}

	wg.Wait()
	fmt.Println("all done")
}
```

Important rules:

- Call `Add(n)` before the goroutines start.
- Call `Done()` when a goroutine finishes (usually with `defer`).
- `Wait()` blocks until the counter returns to zero.


## Channels

A channel is a communication pipe between goroutines.

```go
package main

import "fmt"

func main() {
	ch := make(chan string)

	go func() {
		ch <- "hello from goroutine"
	}()

	msg := <-ch
	fmt.Println(msg)
}
```

- `ch <- value` sends data.
- `value := <-ch` receives data.
- An unbuffered channel blocks until there is both a sender and receiver.
- A buffered channel has capacity: `make(chan int, 2)`.


## Closing Channels and Range

The sender can close a channel when no more data will be sent. Receivers can use `range`:

```go
package main

import "fmt"

func main() {
	jobs := make(chan int)

	go func() {
		for i := 1; i <= 3; i++ {
			jobs <- i
		}
		close(jobs)
	}()

	for job := range jobs {
		fmt.Println("received job", job)
	}
}
```

Only the sender should close a channel. Do not close a channel from the receiver side.


## A Simple Worker Pattern

Combine goroutines, channels, and WaitGroup:

```go
package main

import (
	"fmt"
	"sync"
)

func worker(id int, jobs <-chan int, wg *sync.WaitGroup) {
	defer wg.Done()
	for job := range jobs {
		fmt.Printf("worker %d processing job %d\n", id, job)
	}
}

func main() {
	jobs := make(chan int)
	var wg sync.WaitGroup

	for w := 1; w <= 2; w++ {
		wg.Add(1)
		go worker(w, jobs, &wg)
	}

	for j := 1; j <= 5; j++ {
		jobs <- j
	}
	close(jobs)

	wg.Wait()
}
```


## Challenges

### Challenge 1: Wait for Goroutines with WaitGroup

Start 5 goroutines that each print their ID. Make sure the main program waits for all goroutines to finish before printing `done`.

<details>
<summary>Show solution</summary>

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var wg sync.WaitGroup

	for i := 1; i <= 5; i++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			fmt.Printf("goroutine %d done\n", id)
		}(i)
	}

	wg.Wait()
	fmt.Println("done")
}
```

Passing `i` as the `id` parameter is important so each goroutine gets the correct value.

</details>

### Challenge 2: Worker Sends Results Through a Channel

Create goroutines that compute the squares of numbers 1..5 and send results to a channel. Collect all results in `main`.

<details>
<summary>Show solution</summary>

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	results := make(chan int)
	var wg sync.WaitGroup

	for i := 1; i <= 5; i++ {
		wg.Add(1)
		go func(n int) {
			defer wg.Done()
			results <- n * n
		}(i)
	}

	go func() {
		wg.Wait()
		close(results)
	}()

	for r := range results {
		fmt.Println("result:", r)
	}
}
```

The closing goroutine waits for `wg.Wait()` and then calls `close(results)`, so the `range` loop in `main` can finish.

</details>


## Summary

- Goroutines run functions concurrently with the `go` keyword.
- `sync.WaitGroup` is a safe way to wait for goroutines to finish.
- Channels are used to send data between goroutines.
- Close channels from the sender side when no more data will be sent.

Next: [Mutex, Race Conditions, and Tickers](/en/blog/golang-dasar-08-mutex-ticker).
