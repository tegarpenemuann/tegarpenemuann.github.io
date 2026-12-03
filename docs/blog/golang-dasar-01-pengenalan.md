---
title: "Pengenalan Go: Instalasi, Module, dan Program Pertama"
---

# Pengenalan Go: Instalasi, Module, dan Program Pertama

Go (atau Golang) adalah bahasa pemrograman open source yang dirancang untuk sederhana, cepat dikompilasi, dan nyaman dipakai membangun layanan backend, CLI, hingga sistem terdistribusi. Di bagian pertama seri ini, kita menyiapkan lingkungan Go dan menjalankan program pertama.

## Kenapa Go?

Beberapa alasan Go populer:

- **Sederhana**: sintaksnya kecil, mudah dibaca, dan mudah dirawat tim.
- **Cepat**: kompilasi cepat dan performa runtime mendekati bahasa low-level.
- **Konkurensi bawaan**: goroutine dan channel jadi bagian inti bahasa.
- **Tooling bagus**: `go fmt`, `go test`, `go mod`, dan lainnya sudah tersedia.


## Instalasi dan Cek Versi

Unduh Go dari [go.dev/dl](https://go.dev/dl/), lalu instal sesuai sistem operasi kamu. Setelah itu, cek instalasinya:

```bash
go version
```

Contoh output:

```text
go version go1.22.0 windows/amd64
```

Jika perintah `go` tidak ditemukan, pastikan direktori `bin` Go ada di `PATH`.


## Membuat Module

Go modern menggunakan **module** untuk mengelola dependensi. Buat folder proyek, lalu inisialisasi module:

```bash
mkdir hello-go
cd hello-go
go mod init example.com/hello-go
```

Perintah itu membuat file `go.mod`:

```go
module example.com/hello-go

go 1.22.0
```

Nama module biasanya berupa path repository, misalnya `github.com/username/project`. Untuk belajar lokal, `example.com/hello-go` sudah cukup.


## Program Pertama

Buat file `main.go`:

```go
package main

import "fmt"

func main() {
	fmt.Println("Halo, Go!")
}
```

Penjelasan singkat:

- `package main`: menandakan ini program yang bisa dijalankan.
- `import "fmt"`: memakai package standar untuk format/input-output.
- `func main()`: titik masuk program.
- `fmt.Println`: mencetak teks ke layar.


## Menjalankan dan Build

Jalankan langsung saat development:

```bash
go run .
```

Build menjadi binary:

```bash
go build -o hello
./hello
```

Di Windows, binary biasanya bernama `hello.exe`.


## Merapikan Kode dengan `go fmt`

Go punya gaya format resmi. Jalankan:

```bash
go fmt ./...
```

Biasakan menjalankan ini sebelum commit agar kode konsisten.


## Challenge

### Challenge 1: Program Perkenalan

Buat program Go yang mencetak tiga baris:

1. Nama kamu
2. Alasan belajar Go
3. Target yang ingin kamu buat dengan Go

<details>
<summary>Lihat solusi</summary>

```go
package main

import "fmt"

func main() {
	fmt.Println("Nama: Tegar")
	fmt.Println("Alasan: Saya ingin membangun backend yang cepat dan mudah dirawat.")
	fmt.Println("Target: Membuat REST API dengan Go.")
}
```

Jalankan dengan:

```bash
go run .
```

</details>

### Challenge 2: Module dan Run

Buat folder proyek baru bernama `latihan-go`, inisialisasi module `example.com/latihan-go`, lalu buat program yang mencetak `Latihan Go berhasil!`.

<details>
<summary>Lihat solusi</summary>

Perintah terminal:

```bash
mkdir latihan-go
cd latihan-go
go mod init example.com/latihan-go
```

Isi `main.go`:

```go
package main

import "fmt"

func main() {
	fmt.Println("Latihan Go berhasil!")
}
```

Jalankan:

```bash
go run .
```

Output yang diharapkan:

```text
Latihan Go berhasil!
```

</details>


## Ringkasan

- Go mudah diinstal dan punya tooling bawaan yang kuat.
- Program Go yang bisa dijalankan memakai `package main` dan `func main()`.
- `go mod init` membuat module, `go run` menjalankan kode, `go build` membuat binary.

Lanjut ke [Variabel, Tipe Data, dan Konstanta](/blog/golang-dasar-02-variabel-tipe-data).
