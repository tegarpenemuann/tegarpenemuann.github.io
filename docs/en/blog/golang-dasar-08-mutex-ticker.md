---
title: "Mutex, Race Conditions, and Tickers"
---

# Mutex, Race Conditions, and Tickers

When many goroutines access the same data, we need synchronization. In this part, we cover **race conditions**, how to protect shared state with `sync.Mutex`, and how to run periodic tasks with `time.Ticker`.

## Race Conditions

A race condition happens when two or more goroutines access the same data, at least one of them writes, and there is no proper synchronization.

A broken counter example:

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var wg sync.WaitGroup
	counter := 0

	for i := 0; i < 1000; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			counter++ // race condition
		}()
	}

	wg.Wait()
	fmt.Println(counter) // may be less than 1000
}
```

The result can vary because `counter++` is not atomic: it reads, increments, then writes.


## Detecting Races with `-race`

Go has a built-in race detector:

```bash
go run -race .
```

This tool is very useful during development. It doesn't replace correct design, but it helps catch data races early.


## Sync Mutex

`sync.Mutex` ensures only one goroutine enters a *critical section* at a time.

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var wg sync.WaitGroup
	var mu sync.Mutex
	counter := 0

	for i := 0; i < 1000; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			mu.Lock()
			counter++
			mu.Unlock()
		}()
	}

	wg.Wait()
	fmt.Println(counter) // 1000
}
```

Common pattern: `mu.Lock()` before accessing shared state, `defer mu.Unlock()` after. Keep lock and unlock balanced.

### Mutex vs Channel

A practical rule of thumb:

- Use a **channel** when you want to communicate data/ownership between goroutines.
- Use a **mutex** when you want to protect shared state accessed by many goroutines.

They are not absolute rivals; pick the one that makes the code's intent clearest.


## Ticker

`time.Ticker` sends periodic events through its `C` channel.

```go
package main

import (
	"fmt"
	"time"
)

func main() {
	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()

	for i := 0; i < 3; i++ {
		t := <-ticker.C
		fmt.Println("tick at", t.Format("15:04:05.000"))
	}
}
```

Important points:

- `time.NewTicker(d)` creates a periodic ticker.
- `ticker.C` is the channel that receives tick times.
- `Stop()` is important to release resources when the ticker is no longer needed.


## Ticker with a Done Channel

In real applications, a ticker usually runs until a stop signal arrives. The common pattern uses `select`:

```go
package main

import (
	"fmt"
	"time"
)

func main() {
	ticker := time.NewTicker(300 * time.Millisecond)
	defer ticker.Stop()
	done := make(chan bool)

	go func() {
		time.Sleep(1 * time.Second)
		done <- true
	}()

	for {
		select {
		case <-done:
			fmt.Println("stopped")
			return
		case t := <-ticker.C:
			fmt.Println("tick", t.Format("15:04:05.000"))
		}
	}
}
```

`select` waits for one of the channels to become ready. This lets the ticker stop cleanly.


## Challenges

### Challenge 1: Protect the Counter with a Mutex

Fix the following program so the final result is always `1000`.

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var wg sync.WaitGroup
	counter := 0

	for i := 0; i < 1000; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			counter++
		}()
	}

	wg.Wait()
	fmt.Println(counter)
}
```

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
	var mu sync.Mutex
	counter := 0

	for i := 0; i < 1000; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			mu.Lock()
			counter++
			mu.Unlock()
		}()
	}

	wg.Wait()
	fmt.Println(counter) // 1000
}
```

`mu.Lock()` and `mu.Unlock()` protect the critical section so only one goroutine updates `counter` at a time. You can check the broken version with `go run -race .`.

</details>

### Challenge 2: Ticker with a Tick Limit

Write a program that prints `tick` every 200ms, then stops after 5 ticks. Make sure the ticker is stopped.

<details>
<summary>Show solution</summary>

```go
package main

import (
	"fmt"
	"time"
)

func main() {
	ticker := time.NewTicker(200 * time.Millisecond)
	defer ticker.Stop()

	ticks := 0
	for range ticker.C {
		ticks++
		fmt.Println("tick", ticks)
		if ticks == 5 {
			fmt.Println("done")
			return
		}
	}
}
```

An alternative with `select` and a `done` channel is also good, especially when there is more than one event source. The key: always `Stop()` the ticker when finished.

</details>


## Summary

- A race condition happens when goroutines access shared state without synchronization.
- `go run -race` helps detect data races.
- `sync.Mutex` protects critical sections; keep `Lock/Unlock` balanced.
- `time.Ticker` produces periodic events; always `Stop()` it and use `select` when you need clean shutdown.

Now that you have the Go language and concurrency fundamentals down, continue building a real-world API in [Go Clean Architecture Project Setup, Viper, and PostgreSQL with Docker](/en/blog/golang-clean-api-01-setup-clean-arch).
