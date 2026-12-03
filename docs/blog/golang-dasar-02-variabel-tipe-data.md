---
title: "Variabel, Tipe Data, dan Konstanta"
---

# Variabel, Tipe Data, dan Konstanta

Setelah program pertama berjalan, langkah berikutnya adalah memahami cara Go menyimpan data. Go adalah bahasa *statically typed*: tipe data diketahui saat kompilasi, sehingga banyak bug bisa tertangkap lebih awal.

## Deklarasi Variabel

Ada beberapa cara umum mendeklarasikan variabel.

### Dengan `var`

```go
package main

import "fmt"

func main() {
	var name string = "Gopher"
	var age int = 10
	fmt.Println(name, age)
}
```

Jika tipe bisa diinfer dari nilai, tipe bisa dihilangkan:

```go
var city = "Bandung"
```

### Short Declaration `:=`

Di dalam fungsi, kamu bisa memakai `:=`:

```go
language := "Go"
version := 1.22
isFun := true
```

`:=` hanya bisa dipakai di dalam fungsi, bukan di level package.


## Tipe Data Dasar

Tipe yang paling sering dipakai di awal:

| Tipe | Contoh | Keterangan |
|---|---|---|
| `string` | `"hello"` | Teks |
| `int` | `42` | Bilangan bulat |
| `float64` | `3.14` | Bilangan desimal |
| `bool` | `true` | Benar/salah |

Contoh:

```go
package main

import "fmt"

func main() {
	product := "Kopi"
	price := 25000
	rating := 4.8
	available := true

	fmt.Println(product, price, rating, available)
}
```


## Zero Value

Variabel yang dideklarasikan tanpa nilai awal mendapat **zero value**:

```go
package main

import "fmt"

func main() {
	var count int
	var name string
	var active bool
	var price float64

	fmt.Println(count)  // 0
	fmt.Println(name)   // "" (string kosong)
	fmt.Println(active) // false
	fmt.Println(price)  // 0
}
```

Ini berguna karena variabel di Go selalu punya nilai yang jelas.


## Konversi Tipe

Go tidak melakukan konversi numerik implisit. Kamu harus mengonversi secara eksplisit:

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

Jika kamu menulis `quantity * unitPrice` tanpa konversi, compiler akan error.


## Konstanta

Konstanta dideklarasikan dengan `const` dan nilainya tidak bisa berubah:

```go
package main

import "fmt"

const appName = "Belajar Go"
const maxRetry = 3

func main() {
	fmt.Println(appName, maxRetry)
}
```

Untuk sekumpulan konstanta berurutan, Go punya `iota`:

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


## Challenge

### Challenge 1: Cetak Nilai dan Tipe

Buat program yang menyimpan nama produk (`string`), stok (`int`), harga (`float64`), dan status tersedia (`bool`). Cetak nilai dan tipe setiap variabel.

<details>
<summary>Lihat solusi</summary>

```go
package main

import "fmt"

func main() {
	product := "Buku Go"
	stock := 12
	price := 99000.0
	available := true

	fmt.Printf("product=%v (%T)\n", product, product)
	fmt.Printf("stock=%v (%T)\n", stock, stock)
	fmt.Printf("price=%v (%T)\n", price, price)
	fmt.Printf("available=%v (%T)\n", available, available)
}
```

`%v` mencetak nilai, sedangkan `%T` mencetak tipe.

</details>

### Challenge 2: Perbaiki Konversi Tipe

Kode berikut error. Perbaiki supaya bisa dikompilasi dan mencetak total dengan benar.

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
<summary>Lihat solusi</summary>

Masalahnya: `items` bertipe `int`, `price` bertipe `float64`. Go butuh konversi eksplisit.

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


## Ringkasan

- Gunakan `var` atau `:=` untuk deklarasi variabel; `:=` hanya di dalam fungsi.
- Go punya zero value, jadi variabel selalu punya nilai awal yang jelas.
- Konversi tipe numerik harus eksplisit.
- `const` dipakai untuk nilai yang tidak berubah.

Lanjut ke [Control Flow: If, Switch, dan For](/blog/golang-dasar-03-control-flow).
