---
title: "Struct, Slice, dan Map"
---

# Struct, Slice, dan Map

Setelah memahami fungsi dan error, kita perlu struktur data untuk memodelkan informasi nyata. Di Go, tiga building block yang paling sering dipakai adalah **struct**, **slice**, dan **map**.

## Slice

Slice adalah koleksi dinamis di atas array. Dalam praktik sehari-hari, slice jauh lebih sering dipakai daripada array.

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

Hal penting tentang slice:

- `len(slice)`: jumlah elemen.
- `cap(slice)`: kapasitas backing array.
- `append`: menambah elemen; bisa mengalokasikan array baru saat kapasitas habis.
- `make([]int, 0, 5)`: membuat slice dengan length 0 dan capacity 5.

Slicing membuat view baru atas data yang sama:

```go
nums := []int{1, 2, 3, 4, 5}
part := nums[1:4] // [2 3 4]
```

Hati-hati: slice bisa berbagi backing array, jadi mengubah elemen bisa memengaruhi slice lain.


## Map

Map menyimpan pasangan key-value.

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

Saat mengambil nilai, gunakan comma-ok untuk mengecek apakah key ada:

```go
score, ok := scores["Deni"]
if ok {
	fmt.Println("nilai:", score)
} else {
	fmt.Println("data tidak ditemukan")
}
```

Ini penting karena mengakses key yang tidak ada mengembalikan zero value.


## Struct

Struct mengelompokkan field-field terkait menjadi satu tipe.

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

Struct cocok untuk merepresentasikan entitas seperti user, produk, order, atau konfigurasi.


## For Range

`for range` adalah cara idiomatis untuk iterasi slice dan map:

```go
nums := []int{10, 20, 30}
for i, v := range nums {
	fmt.Println(i, v)
}

for key, value := range scores {
	fmt.Println(key, value)
}
```

Jika tidak butuh index/key, pakai `_`.


## Challenge

### Challenge 1: Rata-rata Nilai

Buat fungsi `average(nums []int) float64` yang mengembalikan rata-rata. Jika slice kosong, kembalikan `0`.

<details>
<summary>Lihat solusi</summary>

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
	fmt.Println(average(values)) // 85
	fmt.Println(average([]int{})) // 0
}
```

Konversi ke `float64` diperlukan agar pembagian menghasilkan desimal.

</details>

### Challenge 2: Struct dan Map Lookup

Buat struct `User` dengan field `ID` dan `Name`. Simpan beberapa user dalam `map[string]User`, lalu buat fungsi untuk mencari user berdasarkan ID.

<details>
<summary>Lihat solusi</summary>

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
		fmt.Println("ditemukan:", user.Name)
	} else {
		fmt.Println("user tidak ditemukan")
	}

	if _, ok := findUser(users, "u9"); !ok {
		fmt.Println("u9 tidak ada")
	}
}
```

Pola comma-ok membuat pengecekan key map menjadi aman dan jelas.

</details>


## Ringkasan

- **Slice** adalah koleksi dinamis; pakai `append`, `len`, dan `make`.
- **Map** menyimpan key-value; cek keberadaan key dengan comma-ok.
- **Struct** memodelkan data nyata dengan field bernama.
- `for range` adalah cara idiomatis untuk iterasi koleksi.

Lanjut ke [Pointer, Method, dan Interface](/blog/golang-dasar-06-method-interface-pointer).
