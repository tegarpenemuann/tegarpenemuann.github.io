---
title: "Functions, Multiple Returns, and Errors"
---

# Functions, Multiple Returns, and Errors

Functions help break a program into small, testable, reusable pieces. In Go, functions are also central to error handling: instead of exceptions, many functions explicitly return an error value.

## Function Declaration

```go
package main

import "fmt"

func greet(name string) string {
	return "Hello, " + name
}

func main() {
	message := greet("Gopher")
	fmt.Println(message)
}
```

Key parts:

- `name string`: the parameter and its type.
- `string` after the parameters: the return type.
- `return`: returns the value.

If consecutive parameters share the same type, you can write them compactly: `func add(a, b int) int`.


## Multiple Returns

Go can return more than one value. This is very common with the `result, err` pattern.

```go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	n, err := strconv.Atoi("42")
	if err != nil {
		fmt.Println("conversion failed:", err)
		return
	}
	fmt.Println("number:", n)
}
```

You can also write your own function with multiple returns:

```go
func divide(a, b float64) (float64, error) {
	if b == 0 {
		return 0, fmt.Errorf("cannot divide by zero")
	}
	return a / b, nil
}
```


## Error Handling

In Go, errors are values. The common convention is:

1. Return `error` as the last value.
2. Check with `if err != nil`.
3. Handle, wrap, or return the error.

```go
package main

import (
	"errors"
	"fmt"
)

func findUser(id int) (string, error) {
	if id <= 0 {
		return "", errors.New("id must be greater than 0")
	}
	return "User-42", nil
}

func main() {
	user, err := findUser(0)
	if err != nil {
		fmt.Println("error:", err)
		return
	}
	fmt.Println(user)
}
```

Use `errors.New` for simple error messages, or `fmt.Errorf` when you need formatting. When wrapping an error, use `%w`:

```go
return fmt.Errorf("failed to load user: %w", err)
```


## Variadic Functions

A variadic function accepts a flexible number of arguments:

```go
package main

import "fmt"

func sum(nums ...int) int {
	total := 0
	for _, n := range nums {
		total += n
	}
	return total
}

func main() {
	fmt.Println(sum(1, 2, 3))
	fmt.Println(sum(10, 20, 30, 40))
}
```

Inside the function, `nums` has type `[]int`.


## Challenges

### Challenge 1: Safe Divide Function

Write a `divide(a, b float64) (float64, error)` function. If `b` is zero, return an error. Call it with a normal case and an error case.

<details>
<summary>Show solution</summary>

```go
package main

import (
	"fmt"
)

func divide(a, b float64) (float64, error) {
	if b == 0 {
		return 0, fmt.Errorf("cannot divide %.2f by zero", a)
	}
	return a / b, nil
}

func main() {
	result, err := divide(10, 2)
	if err != nil {
		fmt.Println("error:", err)
	} else {
		fmt.Println("result:", result)
	}

	result, err = divide(10, 0)
	if err != nil {
		fmt.Println("error:", err)
	} else {
		fmt.Println("result:", result)
	}
}
```

This pattern matters: always check `err` before using `result`.

</details>

### Challenge 2: Variadic Sum

Write a `sum(nums ...int) int` function that returns the total of all numbers. Try calling it with 2, 4, and 0 arguments.

<details>
<summary>Show solution</summary>

```go
package main

import "fmt"

func sum(nums ...int) int {
	total := 0
	for _, n := range nums {
		total += n
	}
	return total
}

func main() {
	fmt.Println(sum(1, 2))          // 3
	fmt.Println(sum(5, 10, 15, 20)) // 50
	fmt.Println(sum())              // 0
}
```

When called with no arguments, `nums` is an empty slice and the loop does not run, so the result is `0`.

</details>


## Summary

- Functions make code modular and easier to test.
- Multiple returns are commonly used to return a result and an `error`.
- Handle errors explicitly with `if err != nil`.
- Variadic functions accept a variable number of arguments as a slice.

Next: [Structs, Slices, and Maps](/en/blog/golang-dasar-05-struct-slice-map).
