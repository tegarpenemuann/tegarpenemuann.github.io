---
title: "Variables, Types, and Constants"
---

# Variables, Types, and Constants

After your first program runs, the next step is understanding how Go stores data. Go is *statically typed*: types are known at compile time, so many bugs are caught early.

## Variable Declarations

There are a few common ways to declare variables.

### Using `var`

```go
package main

import "fmt"

func main() {
	var name string = "Gopher"
	var age int = 10
	fmt.Println(name, age)
}
```

If the type can be inferred from the value, you can omit it:

```go
var city = "Bandung"
```

### Short Declaration `:=`

Inside functions, you can use `:=`:

```go
language := "Go"
version := 1.22
isFun := true
```

`:=` can only be used inside functions, not at package level.


## Basic Types

The types you'll use most at the beginning:

| Type | Example | Description |
|---|---|---|
| `string` | `"hello"` | Text |
| `int` | `42` | Integer |
| `float64` | `3.14` | Decimal number |
| `bool` | `true` | True/false |

Example:

```go
package main

import "fmt"

func main() {
	product := "Coffee"
	price := 25000
	rating := 4.8
	available := true

	fmt.Println(product, price, rating, available)
}
```


## Zero Values

Variables declared without an initial value get a **zero value**:

```go
package main

import "fmt"

func main() {
	var count int
	var name string
	var active bool
	var price float64

	fmt.Println(count)  // 0
	fmt.Println(name)   // "" (empty string)
	fmt.Println(active) // false
	fmt.Println(price)  // 0
}
```

This is useful because variables in Go always have a well-defined value.


## Type Conversion

Go does not perform implicit numeric conversions. You must convert explicitly:

```go
package main

import "fmt"

func main() {
	var quantity int = 3
	var unitPrice float64 = 1500.5

	total := float64(quantity) * unitPrice
	fmt.Println(total)
}
```

If you write `quantity * unitPrice` without conversion, the compiler will error.


## Constants

Constants are declared with `const` and cannot be changed:

```go
package main

import "fmt"

const appName = "Learning Go"
const maxRetry = 3

func main() {
	fmt.Println(appName, maxRetry)
}
```

For a sequence of related constants, Go has `iota`:

```go
package main

import "fmt"

const (
	Pending = iota
	Processing
	Done
)

func main() {
	fmt.Println(Pending, Processing, Done) // 0 1 2
}
```


## Challenges

### Challenge 1: Print Values and Types

Write a program that stores a product name (`string`), stock (`int`), price (`float64`), and availability status (`bool`). Print each variable's value and type.

<details>
<summary>Show solution</summary>

```go
package main

import "fmt"

func main() {
	product := "Go Book"
	stock := 12
	price := 99000.0
	available := true

	fmt.Printf("product=%v (%T)\n", product, product)
	fmt.Printf("stock=%v (%T)\n", stock, stock)
	fmt.Printf("price=%v (%T)\n", price, price)
	fmt.Printf("available=%v (%T)\n", available, available)
}
```

`%v` prints the value, while `%T` prints the type.

</details>

### Challenge 2: Fix the Type Conversion

The following code has an error. Fix it so it compiles and prints the correct total.

```go
package main

import "fmt"

func main() {
	items := 4
	price := 12.5
	total := items * price
	fmt.Println(total)
}
```

<details>
<summary>Show solution</summary>

The problem: `items` is an `int`, while `price` is a `float64`. Go requires an explicit conversion.

```go
package main

import "fmt"

func main() {
	items := 4
	price := 12.5
	total := float64(items) * price
	fmt.Println(total) // 50
}
```

</details>


## Summary

- Use `var` or `:=` to declare variables; `:=` works only inside functions.
- Go has zero values, so variables always start with a clear default.
- Numeric type conversions must be explicit.
- Use `const` for values that should not change.

Next: [Control Flow: If, Switch, and For](/en/blog/golang-dasar-03-control-flow).
