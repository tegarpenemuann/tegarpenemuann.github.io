---
title: "Fungsi, Multiple Return, dan Error"
---

# Fungsi, Multiple Return, dan Error

Fungsi membantu memecah program menjadi bagian kecil yang bisa diuji dan dipakai ulang. Di Go, fungsi juga menjadi pusat penanganan error: alih-alih exception, banyak fungsi mengembalikan nilai error secara eksplisit.

## Deklarasi Fungsi

```go
package main

import "fmt"

func greet(name string) string {
	return "Halo, " + name
}

func main() {
	message := greet("Gopher")
	fmt.Println(message)
}
```

Bagian penting:

- `name string`: parameter dan tipenya.
- `string` setelah parameter: tipe return.
- `return`: mengembalikan nilai.

Jika parameter berurutan punya tipe sama, bisa ditulis ringkas: `func add(a, b int) int`.


## Multiple Return

Go bisa mengembalikan lebih dari satu nilai. Ini sangat umum untuk pola `result, err`.

```go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	n, err := strconv.Atoi("42")
	if err != nil {
		fmt.Println("gagal konversi:", err)
		return
	}
	fmt.Println("angka:", n)
}
```

Kamu juga bisa membuat fungsi sendiri dengan multiple return:

```go
func divide(a, b float64) (float64, error) {
	if b == 0 {
		return 0, fmt.Errorf("tidak bisa membagi dengan nol")
	}
	return a / b, nil
}
```


## Error Handling

Di Go, error adalah nilai. Konvensi umumnya:

1. Kembalikan `error` sebagai nilai terakhir.
2. Cek dengan `if err != nil`.
3. Tangani, bungkus, atau kembalikan error.

```go
package main

import (
	"errors"
	"fmt"
)

func findUser(id int) (string, error) {
	if id <= 0 {
		return "", errors.New("id harus lebih besar dari 0")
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

Gunakan `errors.New` untuk pesan error sederhana, atau `fmt.Errorf` saat perlu format. Saat membungkus error, pakai `%w`:

```go
return fmt.Errorf("gagal memuat user: %w", err)
```


## Variadic Function

Variadic function menerima jumlah argumen yang fleksibel:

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

Di dalam fungsi, `nums` bertipe `[]int`.


## Challenge

### Challenge 1: Fungsi Pembagian Aman

Buat fungsi `divide(a, b float64) (float64, error)`. Jika `b` nol, kembalikan error. Panggil fungsi dengan kasus normal dan kasus error.

<details>
<summary>Lihat solusi</summary>

```go
package main

import (
	"fmt"
)

func divide(a, b float64) (float64, error) {
	if b == 0 {
		return 0, fmt.Errorf("tidak bisa membagi %.2f dengan nol", a)
	}
	return a / b, nil
}

func main() {
	result, err := divide(10, 2)
	if err != nil {
		fmt.Println("error:", err)
	} else {
		fmt.Println("hasil:", result)
	}

	result, err = divide(10, 0)
	if err != nil {
		fmt.Println("error:", err)
	} else {
		fmt.Println("hasil:", result)
	}
}
```

Pola ini penting: selalu cek `err` sebelum memakai `result`.

</details>

### Challenge 2: Variadic Sum

Buat fungsi `sum(nums ...int) int` yang mengembalikan total semua angka. Coba panggil dengan 2, 4, dan 0 argumen.

<details>
<summary>Lihat solusi</summary>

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

Saat dipanggil tanpa argumen, `nums` adalah slice kosong dan loop tidak berjalan, sehingga hasilnya `0`.

</details>


## Ringkasan

- Fungsi membuat kode lebih modular dan mudah diuji.
- Multiple return biasa dipakai untuk mengembalikan hasil dan `error`.
- Tangani error secara eksplisit dengan `if err != nil`.
- Variadic function menerima jumlah argumen variabel sebagai slice.

Lanjut ke [Struct, Slice, dan Map](/blog/golang-dasar-05-struct-slice-map).
