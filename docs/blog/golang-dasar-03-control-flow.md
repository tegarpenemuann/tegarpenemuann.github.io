---
title: "Control Flow: If, Switch, dan For"
---

# Control Flow: If, Switch, dan For

Control flow menentukan bagaimana program mengambil keputusan dan mengulang pekerjaan. Di Go, konstruksi utamanya sederhana: `if`, `switch`, dan `for`.

## If dan Else

Bentuk dasar `if` di Go tidak memakai tanda kurung di sekitar kondisi, tetapi kurung kurawal wajib:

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
		fmt.Println("Perlu belajar lagi")
	}
}
```

### Short Statement di If

Go mengizinkan statement pendek sebelum kondisi. Variabelnya hanya hidup di scope `if/else`:

```go
package main

import "fmt"

func main() {
	if length := len("golang"); length > 5 {
		fmt.Println("kata panjang, panjang:", length)
	} else {
		fmt.Println("kata pendek, panjang:", length)
	}
}
```

Pola ini sering dipakai saat mengecek error: `if err := doSomething(); err != nil { ... }`.


## Switch

`switch` di Go lebih bersih karena tidak perlu `break` di setiap case. Secara default, eksekusi berhenti setelah case cocok.

```go
package main

import "fmt"

func main() {
	day := "Sabtu"

	switch day {
	case "Senin", "Selasa", "Rabu", "Kamis", "Jumat":
		fmt.Println("Hari kerja")
	case "Sabtu", "Minggu":
		fmt.Println("Akhir pekan")
	default:
		fmt.Println("Hari tidak dikenal")
	}
}
```

`switch` juga bisa tanpa ekspresi, berguna untuk kondisi yang lebih kompleks:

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


## For: Satu-satunya Loop di Go

Go tidak punya `while` atau `do-while`. Semuanya memakai `for`.

### For Klasik

```go
for i := 0; i < 5; i++ {
	fmt.Println(i)
}
```

### Gaya While

```go
n := 1
for n < 100 {
	n *= 2
}
fmt.Println(n)
```

### Loop Tak Terbatas

```go
for {
	// berhenti dengan break, return, atau logika lain
	break
}
```


## Break dan Continue

- `break` menghentikan loop.
- `continue` lompat ke iterasi berikutnya.

```go
package main

import "fmt"

func main() {
	for i := 1; i <= 10; i++ {
		if i%2 == 0 {
			continue // lewati bilangan genap
		}
		if i > 7 {
			break
		}
		fmt.Println(i)
	}
}
```

Output: `1`, `3`, `5`, `7`.


## Challenge

### Challenge 1: FizzBuzz

Cetak angka dari 1 sampai `n`. Untuk kelipatan 3 cetak `Fizz`, kelipatan 5 cetak `Buzz`, dan kelipatan 3 dan 5 cetak `FizzBuzz`.

<details>
<summary>Lihat solusi</summary>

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

Pengecekan `i%15 == 0` diletakkan pertama agar kelipatan 3 dan 5 tidak tertangkap case sebelumnya.

</details>

### Challenge 2: Cek Bilangan Prima

Buat program yang mengecek apakah sebuah angka adalah bilangan prima. Uji dengan beberapa nilai, misalnya `2`, `17`, `20`.

<details>
<summary>Lihat solusi</summary>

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
			fmt.Printf("%d adalah prima\n", n)
		} else {
			fmt.Printf("%d bukan prima\n", n)
		}
	}
}
```

Loop hanya perlu berjalan sampai `i*i <= n` karena faktor berpasangan.

</details>


## Ringkasan

- `if` di Go bisa punya short statement sebelum kondisi.
- `switch` tidak butuh `break` manual untuk setiap case.
- `for` adalah satu-satunya konstruksi loop di Go.
- `break` dan `continue` mengontrol alur iterasi.

Lanjut ke [Fungsi, Multiple Return, dan Error](/blog/golang-dasar-04-fungsi-error).
