---
title: "Mastering Protocol Buffers (proto3), Installing protoc + Go Plugins, & Code Generation"
---

# Mastering Protocol Buffers (`proto3`), Installing `protoc` + Go Plugins, & Code Generation

In gRPC, your **`.proto` file is the official contract (Single Source of Truth)** shared by servers and clients. Mastering `proto3` syntax and **field-number backward compatibility rules** ensures schema evolutions never break older deployed clients!

## 1. Installing `protoc` & Go Plugins (`protoc-gen-go` & `protoc-gen-go-grpc`)

1. Install the **Protocol Buffer Compiler (`protoc`)**:

```bash
# Windows (winget)
winget install Google.Protobuf

# macOS (Homebrew)
brew install protobuf

# Ubuntu / Debian
sudo apt-get update && sudo apt-get install -y protobuf-compiler
```

2. Install the two official Go plugins:

```bash
go install google.golang.org/protobuf/cmd/protoc-gen-go@latest
go install google.golang.org/grpc/cmd/protoc-gen-go-grpc@latest
```

Ensure `$(go env GOPATH)/bin` is on your `PATH`, then verify:

```bash
protoc --version
```

> **Modern alternative**: many teams also adopt **`buf`** (`buf.build`) for `.proto` linting, CI breaking-change detection, and zero-boilerplate code generation!

## 2. Writing the Contract File `proto/todo/v1/todo.proto`

Initialize your Go project and create `proto/todo/v1/todo.proto`:

```bash
mkdir grpc-go-todo
cd grpc-go-todo
go mod init grpc-go-todo
go get google.golang.org/grpc google.golang.org/protobuf
```

```protobuf
syntax = "proto3";

package todo.v1;

// Target Go import path and package name for generated code
option go_package = "grpc-go-todo/gen/todo/v1;todov1";

import "google/protobuf/timestamp.proto";

enum Priority {
  PRIORITY_UNSPECIFIED = 0; // Required 0 default value in proto3!
  PRIORITY_LOW = 1;
  PRIORITY_MEDIUM = 2;
  PRIORITY_HIGH = 3;
}

message Todo {
  string id = 1;
  string title = 2;
  bool completed = 3;
  Priority priority = 4;
  repeated string tags = 5;                // Go []string
  map<string, string> metadata = 6;        // Go map[string]string
  google.protobuf.Timestamp created_at = 7;

  // ALWAYS reserve deleted field numbers so nobody reuses them!
  reserved 8;
  reserved "legacy_note";
}

message CreateTodoRequest {
  string title = 1;
  Priority priority = 2;
  repeated string tags = 3;
}

message CreateTodoResponse {
  Todo todo = 1;
}

message GetTodoRequest {
  string id = 1;
}

message GetTodoResponse {
  Todo todo = 1;
}

message ListTodosRequest {
  bool only_completed = 1;
}

message ListTodosResponse {
  repeated Todo todos = 1;
}

service TodoService {
  // 1. Unary RPCs
  rpc CreateTodo(CreateTodoRequest) returns (CreateTodoResponse);
  rpc GetTodo(GetTodoRequest) returns (GetTodoResponse);
  rpc ListTodos(ListTodosRequest) returns (ListTodosResponse);

  // 2. Server Streaming RPC
  rpc WatchTodos(ListTodosRequest) returns (stream Todo);
}
```

## 3. Golden Backward-Compatibility Rules in `proto3`!

On the wire, Protobuf transmits **Field Numbers (`1`, `2`, `3`, ...)**, **NEVER field names**!
- **Safe**: adding new fields with unused numbers (e.g. `string notes = 9;`), or renaming a field (older clients still decode by tag number!).
- **FORBIDDEN / Breaking**:
  1. Changing an existing field's **number**.
  2. Changing a field's **wire-incompatible type** (e.g. `string` -> `int32`).
  3. Deleting a field and **reusing its number** -> always lock deleted numbers with **`reserved 8;`**!

> **Wire-size optimization**: field numbers `1` through `15` take only **1 byte** on the wire (`16` through `2047` take 2 bytes). Assign `1-15` to your most frequently populated fields!

## 4. Generating Go Code with `protoc`

Run from the project root:

```bash
protoc \
  --go_out=. --go_opt=paths=source_relative \
  --go-grpc_out=. --go-grpc_opt=paths=source_relative \
  proto/todo/v1/todo.proto
```

This outputs two Go files:
1. `proto/todo/v1/todo.pb.go`: message structs (`Todo`, `CreateTodoRequest`), enums, and fast binary marshalers.
2. `proto/todo/v1/todo_grpc.pb.go`: `TodoServiceServer` interface, `UnimplementedTodoServiceServer`, and `NewTodoServiceClient(conn)`.

## Official Documentation References

- [Protocol Buffers Language Guide (`proto3`)](https://protobuf.dev/programming-guides/proto3/)
- [gRPC Go Quick Start & Code Generation](https://grpc.io/docs/languages/go/quickstart/)

## Challenges

### Challenge 1: Why Must Every `proto3` `enum` Start with a `0` Value (`PRIORITY_UNSPECIFIED = 0`)?

What problem arises if you assign `PRIORITY_LOW = 0` instead?

<details>
<summary>Show solution</summary>

In `proto3`, omitted fields default to their **zero value** (`0` for enums/ints, `""` for strings, `false` for bools). Assigning `PRIORITY_LOW = 0` makes it impossible for the server to distinguish "client explicitly chose LOW" from "client forgot to send priority"! Using `PRIORITY_UNSPECIFIED = 0` keeps unset values unambiguously detectable.

</details>

### Challenge 2: What Happens If You Reuse a Previously Deleted Field Number?

Suppose `int32 discount_percent = 8;` was deleted last month, and today someone adds `string coupon_code = 8;` without `reserved 8;`. What fails in production?

<details>
<summary>Show solution</summary>

Older deployed clients still send integer bytes under tag `8`, which the new server attempts to parse as a UTF-8 string `coupon_code`, triggering **silent corruption or decode errors**! Declaring `reserved 8;` causes `protoc` to fail compilation if anyone accidentally reuses tag `8`.

</details>

## Summary

- `proto3` identifies fields strictly by **binary tag numbers**, not names.
- Always include `*_UNSPECIFIED = 0` on enums, place hot fields in tags `1-15`, and lock retired tags with `reserved`.
- `protoc` + `protoc-gen-go` + `protoc-gen-go-grpc` generate both message structs (`*.pb.go`) and gRPC stubs (`*_grpc.pb.go`).

Next: [First Golang Practice: Building a Full Unary gRPC Server & Client with Status Codes & Deadlines](/en/blog/grpc-go-03-implementasi-unary-rpc-crud-golang).
