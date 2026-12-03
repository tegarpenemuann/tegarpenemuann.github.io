---
title: "Pointers, Methods, and Interfaces"
---

# Pointers, Methods, and Interfaces

In this part, we cover three concepts that make Go code more expressive: **pointers** for sharing/mutating data, **methods** for attaching behavior to types, and **interfaces** for defining contracts.

## Pointers

A pointer stores the memory address of a value. The main operators in Go are:

- `&x`: takes the address of `x`.
- `*p`: accesses/mutates the value pointed to by `p`.

```go
package main

import "fmt"

func main() {
	x := 10
	p := &x

	fmt.Println(*p) // 10
	*p = 20
	fmt.Println(x)  // 20
}
```

Pointers are useful when you want a function or method to mutate the original value, or to avoid copying large data.


## Pointers in Functions

Without a pointer, arguments are copied:

```go
func addOne(n int) {
	n++
}
```

With a pointer, the original value changes:

```go
package main

import "fmt"

func addOne(n *int) {
	*n++
}

func main() {
	value := 10
	addOne(&value)
	fmt.Println(value) // 11
}
```


## Methods

A method is a function with a receiver.

```go
package main

import "fmt"

type Account struct {
	Owner   string
	Balance int
}

func (a *Account) Deposit(amount int) {
	a.Balance += amount
}

func (a Account) Summary() string {
	return fmt.Sprintf("%s has balance %d", a.Owner, a.Balance)
}

func main() {
	acc := Account{Owner: "Ani", Balance: 100}
	acc.Deposit(50)
	fmt.Println(acc.Summary())
}
```

Use a **pointer receiver** when the method needs to mutate state or when the struct is large. A value receiver works well for read-only methods.


## Interfaces

An interface defines behavior: a set of methods a type must have. In Go, interface implementation is **implicit**, so there is no `implements` keyword.

```go
package main

import "fmt"

type Speaker interface {
	Speak() string
}

type Person struct {
	Name string
}

func (p Person) Speak() string {
	return "Hi, I'm " + p.Name
}

type Robot struct {
	ID string
}

func (r Robot) Speak() string {
	return "Beep. I am robot " + r.ID
}

func announce(s Speaker) {
	fmt.Println(s.Speak())
}

func main() {
	announce(Person{Name: "Ani"})
	announce(Robot{ID: "R2"})
}
```

Interfaces make code flexible: `announce` doesn't care about the concrete type, as long as it has a `Speak()` method.


## Challenges

### Challenge 1: Pointer Receiver for Deposit

Create an `Account` struct with a `Balance int` field. Add a `Deposit(amount int)` method that increases the balance. Make sure the balance changes on the original object.

<details>
<summary>Show solution</summary>

```go
package main

import "fmt"

type Account struct {
	Owner   string
	Balance int
}

func (a *Account) Deposit(amount int) {
	if amount <= 0 {
		fmt.Println("deposit amount must be positive")
		return
	}
	a.Balance += amount
}

func main() {
	acc := Account{Owner: "Ani", Balance: 100}
	acc.Deposit(50)
	acc.Deposit(25)
	fmt.Println(acc.Balance) // 175
}
```

If the receiver is not a pointer (`func (a Account)`), the balance change happens only on a copy.

</details>

### Challenge 2: Speaker Interface

Define a `Speaker` interface with a `Speak() string` method. Create two different structs that implement it, then iterate over a `[]Speaker` slice.

<details>
<summary>Show solution</summary>

```go
package main

import "fmt"

type Speaker interface {
	Speak() string
}

type Person struct {
	Name string
}

func (p Person) Speak() string {
	return "Hi, I'm " + p.Name
}

type Dog struct {
	Name string
}

func (d Dog) Speak() string {
	return d.Name + " says: woof!"
}

func main() {
	speakers := []Speaker{
		Person{Name: "Ani"},
		Dog{Name: "Bobby"},
	}

	for _, s := range speakers {
		fmt.Println(s.Speak())
	}
}
```

Both types satisfy `Speaker` because they have a `Speak() string` method, with no explicit declaration.

</details>


## Summary

- Pointers (`&`, `*`) allow access to and mutation of the original value.
- Methods attach behavior to types; pointer receivers are used when state needs to change.
- Interfaces define behavior contracts and are implemented implicitly.
- Interfaces help you write flexible and testable code.

Next: [Goroutines, Channels, and WaitGroup](/en/blog/golang-dasar-07-goroutine-channel-waitgroup).
