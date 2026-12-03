---
title: "Goroutine, Channel, dan WaitGroup"
---

# Goroutine, Channel, dan WaitGroup

Konkurensi adalah salah satu kekuatan utama Go. Dengan goroutine, channel, dan `sync.WaitGroup`, kita bisa menjalankan pekerjaan secara konkuren, mengoordinasikan hasilnya, dan menunggu semuanya selesai dengan benar.

## Konkurensi vs Paralelisme

- **Konkurensi**: menyusun program agar banyak tugas bisa maju secara bergantian.
- **Paralelisme**: banyak tugas benar-benar berjalan di waktu yang sama pada core berbeda.

Go membuat konkurensi terasa ringan lewat goroutine. Runtime Go yang menjadwalkan goroutine ke thread OS.


## Goroutine

Goroutine dimulai dengan keyword `go`:

```go
package main

import (
	"fmt"
	"time"
)

func main() {
	go fmt.Println("jalan di goroutine")
	fmt.Println("jalan di main")

	time.Sleep(100 * time.Millisecond)
}
```

Masalahnya, `time.Sleep` bukan cara yang andal untuk menunggu goroutine. Jika main selesai lebih dulu, goroutine bisa ikut berhenti.


## WaitGroup

`sync.WaitGroup` dipakai untuk menunggu sekumpulan goroutine selesai.

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var wg sync.WaitGroup

	for i := 1; i <= 3; i++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			fmt.Println("worker", id)
		}(i)
	}

	wg.Wait()
	fmt.Println("semua selesai")
}
```

Aturan penting:

- `Add(n)` sebelum goroutine mulai.
- `Done()` dipanggil saat goroutine selesai (biasanya dengan `defer`).
- `Wait()` memblokir sampai counter kembali ke nol.


## Channel

Channel adalah saluran komunikasi antar goroutine.

```go
package main

import "fmt"

func main() {
	ch := make(chan string)

	go func() {
		ch <- "halo dari goroutine"
	}()

	msg := <-ch
	fmt.Println(msg)
}
```

- `ch <- value` mengirim data.
- `value := <-ch` menerima data.
- Channel unbuffered memblokir sampai ada pengirim dan penerima.
- Channel buffered punya kapasitas: `make(chan int, 2)`.


## Menutup Channel dan Range

Pengirim bisa menutup channel saat tidak ada data lagi. Penerima bisa memakai `range`:

```go
package main

import "fmt"

func main() {
	jobs := make(chan int)

	go func() {
		for i := 1; i <= 3; i++ {
			jobs <- i
		}
		close(jobs)
	}()

	for job := range jobs {
		fmt.Println("terima job", job)
	}
}
```

Hanya pengirim yang seharusnya menutup channel. Jangan menutup channel dari sisi penerima.


## Pola Worker Sederhana

Gabungkan goroutine, channel, dan WaitGroup:

```go
package main

import (
	"fmt"
	"sync"
)

func worker(id int, jobs <-chan int, wg *sync.WaitGroup) {
	defer wg.Done()
	for job := range jobs {
		fmt.Printf("worker %d memproses job %d\n", id, job)
	}
}

func main() {
	jobs := make(chan int)
	var wg sync.WaitGroup

	for w := 1; w <= 2; w++ {
		wg.Add(1)
		go worker(w, jobs, &wg)
	}

	for j := 1; j <= 5; j++ {
		jobs <- j
	}
	close(jobs)

	wg.Wait()
}
```


## Challenge

### Challenge 1: Menunggu Goroutine dengan WaitGroup

Jalankan 5 goroutine yang masing-masing mencetak ID-nya. Pastikan program utama menunggu semua goroutine selesai sebelum mencetak `selesai`.

<details>
<summary>Lihat solusi</summary>

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var wg sync.WaitGroup

	for i := 1; i <= 5; i++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			fmt.Printf("goroutine %d selesai\n", id)
		}(i)
	}

	wg.Wait()
	fmt.Println("selesai")
}
```

Passing `i` sebagai parameter `id` penting agar tiap goroutine mendapat nilai yang benar.

</details>

### Challenge 2: Worker Mengirim Hasil Lewat Channel

Buat goroutine yang menghitung kuadrat angka 1..5 dan mengirim hasilnya ke channel. Kumpulkan semua hasil di `main`.

<details>
<summary>Lihat solusi</summary>

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	results := make(chan int)
	var wg sync.WaitGroup

	for i := 1; i <= 5; i++ {
		wg.Add(1)
		go func(n int) {
			defer wg.Done()
			results <- n * n
		}(i)
	}

	go func() {
		wg.Wait()
		close(results)
	}()

	for r := range results {
		fmt.Println("hasil:", r)
	}
}
```

Goroutine penutup menunggu `wg.Wait()` lalu `close(results)`, sehingga loop `range` di `main` bisa selesai.

</details>


## Ringkasan

- Goroutine menjalankan fungsi secara konkuren dengan keyword `go`.
- `sync.WaitGroup` adalah cara aman menunggu goroutine selesai.
- Channel dipakai untuk mengirim data antar goroutine.
- Tutup channel dari sisi pengirim saat data sudah habis.

Lanjut ke [Mutex, Race Condition, dan Ticker](/blog/golang-dasar-08-mutex-ticker).
