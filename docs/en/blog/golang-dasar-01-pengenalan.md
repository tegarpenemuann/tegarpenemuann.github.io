---
title: "Getting Started with Go: Install, Modules, and Your First Program"
---

# Getting Started with Go: Install, Modules, and Your First Program

Go (or Golang) is an open-source programming language designed to be simple, fast to compile, and comfortable for building backend services, CLIs, and distributed systems. In this first part of the series, we'll set up Go and run our first program.

## Why Go?

A few reasons Go is popular:

- **Simple**: the syntax is small, readable, and easy for teams to maintain.
- **Fast**: quick compilation and runtime performance close to lower-level languages.
- **Built-in concurrency**: goroutines and channels are core parts of the language.
- **Great tooling**: `go fmt`, `go test`, `go mod`, and more come out of the box.


## Install and Check the Version

Download Go from [go.dev/dl](https://go.dev/dl/) and install it for your operating system. Then verify the installation:

```bash
go version
```

Example output:

```text
go version go1.22.0 windows/amd64
```

If the `go` command is not found, make sure Go's `bin` directory is in your `PATH`.


## Creating a Module

Modern Go uses **modules** to manage dependencies. Create a project folder and initialize a module:

```bash
mkdir hello-go
cd hello-go
go mod init example.com/hello-go
```

That command creates a `go.mod` file:

```go
module example.com/hello-go

go 1.22.0
```

Module names usually match a repository path, such as `github.com/username/project`. For local learning, `example.com/hello-go` is fine.


## Your First Program

Create a `main.go` file:

```go
package main

import "fmt"

func main() {
	fmt.Println("Hello, Go!")
}
```

Quick breakdown:

- `package main`: marks this as an executable program.
- `import "fmt"`: uses the standard formatting and I/O package.
- `func main()`: the program entry point.
- `fmt.Println`: prints text to the screen.


## Run and Build

Run directly during development:

```bash
go run .
```

Build a binary:

```bash
go build -o hello
./hello
```

On Windows, the binary is usually named `hello.exe`.


## Formatting Code with `go fmt`

Go has an official code style. Run:

```bash
go fmt ./...
```

Make it a habit before committing so your code stays consistent.


## Challenges

### Challenge 1: Intro Program

Write a Go program that prints three lines:

1. Your name
2. Why you are learning Go
3. What you want to build with Go

<details>
<summary>Show solution</summary>

```go
package main

import "fmt"

func main() {
	fmt.Println("Name: Tegar")
	fmt.Println("Reason: I want to build fast and maintainable backends.")
	fmt.Println("Goal: Build a REST API with Go.")
}
```

Run it with:

```bash
go run .
```

</details>

### Challenge 2: Module and Run

Create a new project folder named `latihan-go`, initialize a module named `example.com/latihan-go`, and write a program that prints `Go practice successful!`.

<details>
<summary>Show solution</summary>

Terminal commands:

```bash
mkdir latihan-go
cd latihan-go
go mod init example.com/latihan-go
```

`main.go` contents:

```go
package main

import "fmt"

func main() {
	fmt.Println("Go practice successful!")
}
```

Run it:

```bash
go run .
```

Expected output:

```text
Go practice successful!
```

</details>


## Summary

- Go is easy to install and comes with strong built-in tooling.
- An executable Go program uses `package main` and `func main()`.
- `go mod init` creates a module, `go run` runs code, and `go build` creates a binary.

Next: [Variables, Types, and Constants](/en/blog/golang-dasar-02-variabel-tipe-data).
