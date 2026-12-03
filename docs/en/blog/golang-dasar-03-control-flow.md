---
title: "Control Flow: If, Switch, and For"
---

# Control Flow: If, Switch, and For

Control flow determines how a program makes decisions and repeats work. In Go, the main constructs are simple: `if`, `switch`, and `for`.

## If and Else

Go's basic `if` does not use parentheses around the condition, but braces are required:

```go
package main

import "fmt"

func main() {
	score := 85

	if score >= 90 {
		fmt.Println("A")
	} else if score >= 75 {
		fmt.Println("B")
	} else {
		fmt.Println("Keep learning")
	}
}
```

### Short Statement in If

Go allows a short statement before the condition. The variable lives only inside the `if/else` scope:

```go
package main

import "fmt"

func main() {
	if length := len("golang"); length > 5 {
		fmt.Println("long word, length:", length)
	} else {
		fmt.Println("short word, length:", length)
	}
}
```

This pattern is common when checking errors: `if err := doSomething(); err != nil { ... }`.


## Switch

`switch` in Go is clean because you don't need `break` in every case. By default, execution stops after a matching case.

```go
package main

import "fmt"

func main() {
	day := "Saturday"

	switch day {
	case "Monday", "Tuesday", "Wednesday", "Thursday", "Friday":
		fmt.Println("Weekday")
	case "Saturday", "Sunday":
		fmt.Println("Weekend")
	default:
		fmt.Println("Unknown day")
	}
}
```

`switch` can also be written without an expression, which is useful for more complex conditions:

```go
score := 82

switch {
case score >= 90:
	fmt.Println("A")
case score >= 75:
	fmt.Println("B")
default:
	fmt.Println("C")
}
```


## For: Go's Only Loop

Go has no `while` or `do-while`. Everything uses `for`.

### Classic For

```go
for i := 0; i < 5; i++ {
	fmt.Println(i)
}
```

### While-style

```go
n := 1
for n < 100 {
	n *= 2
}
fmt.Println(n)
```

### Infinite Loop

```go
for {
	// stop with break, return, or other logic
	break
}
```


## Break and Continue

- `break` stops the loop.
- `continue` jumps to the next iteration.

```go
package main

import "fmt"

func main() {
	for i := 1; i <= 10; i++ {
		if i%2 == 0 {
			continue // skip even numbers
		}
		if i > 7 {
			break
		}
		fmt.Println(i)
	}
}
```

Output: `1`, `3`, `5`, `7`.


## Challenges

### Challenge 1: FizzBuzz

Print numbers from 1 to `n`. For multiples of 3 print `Fizz`, for multiples of 5 print `Buzz`, and for multiples of both 3 and 5 print `FizzBuzz`.

<details>
<summary>Show solution</summary>

```go
package main

import "fmt"

func main() {
	n := 15

	for i := 1; i <= n; i++ {
		switch {
		case i%15 == 0:
			fmt.Println("FizzBuzz")
		case i%3 == 0:
			fmt.Println("Fizz")
		case i%5 == 0:
			fmt.Println("Buzz")
		default:
			fmt.Println(i)
		}
	}
}
```

The `i%15 == 0` check comes first so multiples of both 3 and 5 are not caught by earlier cases.

</details>

### Challenge 2: Prime Number Check

Write a program that checks whether a number is prime. Test it with several values, such as `2`, `17`, and `20`.

<details>
<summary>Show solution</summary>

```go
package main

import "fmt"

func isPrime(n int) bool {
	if n < 2 {
		return false
	}
	for i := 2; i*i <= n; i++ {
		if n%i == 0 {
			return false
		}
	}
	return true
}

func main() {
	nums := []int{2, 17, 20}
	for _, n := range nums {
		if isPrime(n) {
			fmt.Printf("%d is prime\n", n)
		} else {
			fmt.Printf("%d is not prime\n", n)
		}
	}
}
```

The loop only needs to run while `i*i <= n` because factors come in pairs.

</details>


## Summary

- `if` in Go can have a short statement before the condition.
- `switch` does not need a manual `break` for each case.
- `for` is Go's only loop construct.
- `break` and `continue` control iteration flow.

Next: [Functions, Multiple Returns, and Errors](/en/blog/golang-dasar-04-fungsi-error).
