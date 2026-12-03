---
title: "Pointer, Method, dan Interface"
---

# Pointer, Method, dan Interface

Di bagian ini kita belajar tiga konsep yang membuat kode Go lebih ekspresif: **pointer** untuk berbagi/mengubah data, **method** untuk menempelkan perilaku ke tipe, dan **interface** untuk mendefinisikan kontrak.

## Pointer

Pointer menyimpan alamat memori sebuah nilai. Di Go, operator utamanya:

- `&x`: mengambil alamat `x`.
- `*p`: mengakses/mengubah nilai yang ditunjuk pointer `p`.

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

Pointer berguna saat kamu ingin fungsi atau method mengubah nilai asli, atau menghindari salin data besar.


## Pointer di Fungsi

Tanpa pointer, argumen disalin:

```go
func addOne(n int) {
	n++
}
```

Dengan pointer, nilai asli berubah:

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


## Method

Method adalah fungsi yang punya receiver.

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
	return fmt.Sprintf("%s memiliki saldo %d", a.Owner, a.Balance)
}

func main() {
	acc := Account{Owner: "Ani", Balance: 100}
	acc.Deposit(50)
	fmt.Println(acc.Summary())
}
```

Gunakan **pointer receiver** saat method perlu mengubah state atau saat struct besar. Value receiver cocok untuk method yang hanya membaca.


## Interface

Interface mendefinisikan perilaku: sekumpulan method yang harus dimiliki sebuah tipe. Di Go, implementasi interface bersifat **implisit**, jadi tidak perlu kata kunci `implements`.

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
	return "Halo, saya " + p.Name
}

type Robot struct {
	ID string
}

func (r Robot) Speak() string {
	return "Beep. Saya robot " + r.ID
}

func announce(s Speaker) {
	fmt.Println(s.Speak())
}

func main() {
	announce(Person{Name: "Ani"})
	announce(Robot{ID: "R2"})
}
```

Interface membuat kode fleksibel: `announce` tidak peduli tipe konkretnya, selama punya method `Speak()`.


## Challenge

### Challenge 1: Pointer Receiver untuk Deposit

Buat struct `Account` dengan field `Balance int`. Buat method `Deposit(amount int)` yang menambah saldo. Pastikan saldo berubah di object asli.

<details>
<summary>Lihat solusi</summary>

```go
package main

import "fmt"

type Account struct {
	Owner   string
	Balance int
}

func (a *Account) Deposit(amount int) {
	if amount <= 0 {
		fmt.Println("jumlah deposit harus positif")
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

Jika receiver bukan pointer (`func (a Account)`), perubahan saldo hanya terjadi pada salinan.

</details>

### Challenge 2: Interface Speaker

Buat interface `Speaker` dengan method `Speak() string`. Buat dua struct berbeda yang mengimplementasikannya, lalu iterasi slice `[]Speaker`.

<details>
<summary>Lihat solusi</summary>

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
	return "Halo, saya " + p.Name
}

type Dog struct {
	Name string
}

func (d Dog) Speak() string {
	return d.Name + " berkata: guk!"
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

Kedua tipe memenuhi `Speaker` karena punya method `Speak() string`, tanpa deklarasi eksplisit.

</details>


## Ringkasan

- Pointer (`&`, `*`) memungkinkan akses dan perubahan nilai asli.
- Method menempelkan perilaku ke tipe; pointer receiver dipakai saat state perlu berubah.
- Interface mendefinisikan kontrak perilaku dan diimplementasikan secara implisit.
- Interface membantu menulis kode yang fleksibel dan mudah diuji.

Lanjut ke [Goroutine, Channel, dan WaitGroup](/blog/golang-dasar-07-goroutine-channel-waitgroup).
