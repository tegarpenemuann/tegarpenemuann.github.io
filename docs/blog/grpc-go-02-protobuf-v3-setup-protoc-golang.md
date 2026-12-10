---
title: "Menguasai Protocol Buffers (proto3), Instalasi protoc + Go Plugins, & Code Generation"
---

# Menguasai Protocol Buffers (`proto3`), Instalasi `protoc` + Go Plugins, & Code Generation

Di gRPC, **file `.proto` adalah kontrak resmi (Single Source of Truth)** antara server dan client. Memahami aturan `proto3`, khususnya **field numbers & backward compatibility**, sangat penting agar perubahan schema di masa depan tidak merusak aplikasi client versi lama!

## 1. Instalasi `protoc` & Plugin Go (`protoc-gen-go` & `protoc-gen-go-grpc`)

1. Install **Protocol Buffer Compiler (`protoc`)**:

```bash
# Windows (winget / choco)
winget install Google.Protobuf

# macOS (Homebrew)
brew install protobuf

# Ubuntu / Debian
sudo apt-get update && sudo apt-get install -y protobuf-compiler
```

2. Install kedua plugin resmi Go:

```bash
go install google.golang.org/protobuf/cmd/protoc-gen-go@latest
go install google.golang.org/grpc/cmd/protoc-gen-go-grpc@latest
```

Pastikan direktori `$(go env GOPATH)/bin` sudah masuk ke `PATH`, lalu verifikasi:

```bash
protoc --version
```

> **Alternatif modern**: banyak tim produksi juga memakai **`buf`** (`buf.build`) untuk linting `.proto`, deteksi *breaking changes* otomatis di CI, dan code generation tanpa perintah `protoc` panjang!

## 2. Menulis File Kontrak `proto/todo/v1/todo.proto`

Inisialisasi proyek Go dan buat file `proto/todo/v1/todo.proto`:

```bash
mkdir grpc-go-todo
cd grpc-go-todo
go mod init grpc-go-todo
go get google.golang.org/grpc google.golang.org/protobuf
```

```protobuf
syntax = "proto3";

package todo.v1;

// Package Go tempat kode hasil generate akan ditempatkan
option go_package = "grpc-go-todo/gen/todo/v1;todov1";

import "google/protobuf/timestamp.proto";

enum Priority {
  PRIORITY_UNSPECIFIED = 0; // Wajib ada nilai 0 sebagai default di proto3!
  PRIORITY_LOW = 1;
  PRIORITY_MEDIUM = 2;
  PRIORITY_HIGH = 3;
}

message Todo {
  string id = 1;
  string title = 2;
  bool completed = 3;
  Priority priority = 4;
  repeated string tags = 5;                // slice []string di Go
  map<string, string> metadata = 6;        // map[string]string di Go
  google.protobuf.Timestamp created_at = 7;

  // Field lama yang dihapus WAJIB di-reserve agar nomornya tidak dipakai ulang!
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
  // 1. Unary RPC
  rpc CreateTodo(CreateTodoRequest) returns (CreateTodoResponse);
  rpc GetTodo(GetTodoRequest) returns (GetTodoResponse);
  rpc ListTodos(ListTodosRequest) returns (ListTodosResponse);

  // 2. Server Streaming RPC
  rpc WatchTodos(ListTodosRequest) returns (stream Todo);
}
```

## 3. Aturan Emas Backward Compatibility di `proto3`!

Di Protobuf, yang dikirim lewat jaringan adalah **Field Number (`1`, `2`, `3`, ...)**, **BUKAN nama field**!
- **Boleh**: menambah field baru dengan nomor baru (misal `string notes = 9;`), atau mengganti nama field (client lama tetap membaca berdasarkan nomor tag!).
- **HARAM / Breaking Change**:
  1. Mengubah **nomor** field yang sudah dipakai di produksi.
  2. Mengubah **tipe data** tidak kompatibel (misal `string` menjadi `int32`).
  3. Menghapus field lalu **memakai ulang nomornya** untuk field lain -> selalu tandai nomor lama dengan **`reserved 8;`**!

> **Tips efisiensi biner**: Nomor field `1` sampai `15` hanya memakan **1 byte** di wire format (sedangkan `16` sampai `2047` memakan 2 byte). Berikan nomor `1-15` untuk field yang paling sering diisi!

## 4. Menjalankan Code Generation ke Kode Go

Jalankan 1 perintah `protoc` dari root proyek:

```bash
protoc \
  --go_out=. --go_opt=paths=source_relative \
  --go-grpc_out=. --go-grpc_opt=paths=source_relative \
  proto/todo/v1/todo.proto
```

Perintah tersebut otomatis menghasilkan 2 file Go:
1. `proto/todo/v1/todo.pb.go`: berisi semua struct `Todo`, `CreateTodoRequest`, enum `Priority`, serta fungsi marshal/unmarshal biner super cepat.
2. `proto/todo/v1/todo_grpc.pb.go`: berisi interface `TodoServiceServer`, `UnimplementedTodoServiceServer`, dan client stub `NewTodoServiceClient(conn)`.

## Referensi Dokumentasi Resmi

- [Protocol Buffers Language Guide (`proto3`)](https://protobuf.dev/programming-guides/proto3/)
- [gRPC Go Quick Start & Code Generation](https://grpc.io/docs/languages/go/quickstart/)

## Challenge

### Challenge 1: Kenapa Nilai Pertama pada `enum` di `proto3` Harus Bernilai `0` (`PRIORITY_UNSPECIFIED = 0`)?

Apa alasan teknis di balik aturan default value `0` pada `enum` di `proto3`?

<details>
<summary>Lihat solusi</summary>

Di `proto3`, setiap field yang tidak diisi secara otomatis memiliki **zero value** (`0` untuk angka/enum, `""` untuk string, `false` untuk bool). Jika nilai `0` diberikan pada `PRIORITY_LOW = 0`, server tidak akan bisa membedakan apakah client sengaja memilih `LOW` atau lupa mengisi field `priority`! Dengan memberi `PRIORITY_UNSPECIFIED = 0`, server bisa mendeteksi field yang belum diisi dan menerapkan nilai default bisnis atau mengembalikan error validasi.

</details>

### Challenge 2: Apa yang Terjadi Jika Kamu Memakai Ulang Nomor Field yang Pernah Dihapus?

Misalkan field `int32 discount_percent = 8;` dihapus bulan lalu, lalu hari ini kamu menulis `string coupon_code = 8;` tanpa `reserved 8;`. Apa akibatnya di produksi saat aplikasi mobile versi lama masih mengirim data?

<details>
<summary>Lihat solusi</summary>

Server baru akan menerima byte integer `discount_percent` dari aplikasi mobile lama pada tag `8` dan mencoba mem-parsingnya sebagai UTF-8 string `coupon_code` -> menyebabkan **data korup diam-diam atau error parsing**! Memasang `reserved 8;` membuat compiler `protoc` langsung menolak jika ada developer yang tidak sengaja memakai nomor `8` lagi.

</details>

## Ringkasan

- `proto3` mengidentifikasi field lewat **nomor tag biner**, bukan teks nama field.
- Selalu beri `*_UNSPECIFIED = 0` pada enum, taruh field tersering di nomor `1-15`, dan pakai `reserved` untuk nomor field yang dihapus.
- `protoc` + `protoc-gen-go` + `protoc-gen-go-grpc` men-generate struct pesan (`*.pb.go`) dan kontrak service/client (`*_grpc.pb.go`).

Lanjut ke [Praktek Golang Pertama: Membangun Unary gRPC Server & Client CRUD Todo Lengkap dengan Error Status & Deadlines](/blog/grpc-go-03-implementasi-unary-rpc-crud-golang).
