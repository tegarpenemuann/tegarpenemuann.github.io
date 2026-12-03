---
title: "Structs, Slices, and Maps"
---

# Structs, Slices, and Maps

After understanding functions and errors, we need data structures to model real information. In Go, three of the most common building blocks are **structs**, **slices**, and **maps**.

## Slices

A slice is a dynamic collection built on top of an array. In everyday Go, slices are used much more often than arrays.

```go
package main

import "fmt"

func main() {
	numbers := []int{10, 20, 30}
	numbers = append(numbers, 40)

	fmt.Println(numbers)      // [10 20 30 40]
	fmt.Println(len(numbers)) // 4
}
```

Important slice facts:

- `len(slice)`: number of elements.
- `cap(slice)`: capacity of the backing array.
- `append`: adds elements; it may allocate a new backing array when capacity is exceeded.
- `make([]int, 0, 5)`: creates a slice with length 0 and capacity 5.

Slicing creates a new view over the same data:

```go
nums := []int{1, 2, 3, 4, 5}
part := nums[1:4] // [2 3 4]
```

Be careful: slices can share a backing array, so changing an element can affect other slices.


## Maps

A map stores key-value pairs.

```go
package main

import "fmt"

func main() {
	scores := map[string]int{
		"Ani": 90,
		"Budi": 85,
	}

	scores["Citra"] = 88
	fmt.Println(scores["Ani"])
}
```

When reading a value, use the comma-ok idiom to check whether the key exists:

```go
score, ok := scores["Deni"]
if ok {
	fmt.Println("score:", score)
} else {
	fmt.Println("data not found")
}
```

This matters because accessing a missing key returns the zero value.


## Structs

A struct groups related fields into a single type.

```go
package main

import "fmt"

type User struct {
	ID    string
	Name  string
	Email string
	Age   int
}

func main() {
	u := User{
		ID:    "u1",
		Name:  "Ani",
		Email: "ani@example.com",
		Age:   25,
	}

	fmt.Println(u.Name)
	u.Age = 26
}
```

Structs are great for representing entities like users, products, orders, or configuration.


## For Range

`for range` is the idiomatic way to iterate over slices and maps:

```go
nums := []int{10, 20, 30}
for i, v := range nums {
	fmt.Println(i, v)
}

for key, value := range scores {
	fmt.Println(key, value)
}
```

Use `_` when you don't need the index/key.


## Challenges

### Challenge 1: Average Score

Write an `average(nums []int) float64` function that returns the average. If the slice is empty, return `0`.

<details>
<summary>Show solution</summary>

```go
package main

import "fmt"

func average(nums []int) float64 {
	if len(nums) == 0 {
		return 0
	}

	total := 0
	for _, n := range nums {
		total += n
	}

	return float64(total) / float64(len(nums))
}

func main() {
	values := []int{80, 90, 75, 95}
	fmt.Println(average(values))  // 85
	fmt.Println(average([]int{})) // 0
}
```

Converting to `float64` is necessary so the division produces a decimal result.

</details>

### Challenge 2: Struct and Map Lookup

Create a `User` struct with `ID` and `Name` fields. Store several users in a `map[string]User`, then write a function to find a user by ID.

<details>
<summary>Show solution</summary>

```go
package main

import "fmt"

type User struct {
	ID   string
	Name string
}

func findUser(users map[string]User, id string) (User, bool) {
	user, ok := users[id]
	return user, ok
}

func main() {
	users := map[string]User{
		"u1": {ID: "u1", Name: "Ani"},
		"u2": {ID: "u2", Name: "Budi"},
	}

	if user, ok := findUser(users, "u2"); ok {
		fmt.Println("found:", user.Name)
	} else {
		fmt.Println("user not found")
	}

	if _, ok := findUser(users, "u9"); !ok {
		fmt.Println("u9 does not exist")
	}
}
```

The comma-ok pattern makes map key checks safe and clear.

</details>


## Summary

- **Slices** are dynamic collections; use `append`, `len`, and `make`.
- **Maps** store key-value pairs; check key existence with comma-ok.
- **Structs** model real data with named fields.
- `for range` is the idiomatic way to iterate over collections.

Next: [Pointers, Methods, and Interfaces](/en/blog/golang-dasar-06-method-interface-pointer).
