---
title: "Mutex, Race Condition, dan Ticker"
---

# Mutex, Race Condition, dan Ticker

Saat banyak goroutine mengakses data yang sama, kita perlu sinkronisasi. Di bagian ini kita membahas **race condition**, cara mengamankannya dengan `sync.Mutex`, dan cara menjalankan tugas berkala dengan `time.Ticker`.

## Race Condition

Race condition terjadi saat dua goroutine atau lebih mengakses data yang sama, dan setidaknya satu di antaranya menulis, tanpa sinkronisasi yang benar.

Contoh counter yang bermasalah:

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var wg sync.WaitGroup
	counter := 0

	for i := 0; i < 1000; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			counter++ // race condition
		}()
	}

	wg.Wait()
	fmt.Println(counter) // bisa kurang dari 1000
}
```

Hasilnya bisa berbeda-beda karena `counter++` bukan operasi atomik: ada baca, tambah, lalu tulis.


## Mendeteksi Race dengan `-race`

Go punya race detector bawaan:

```bash
go run -race .
```

Alat ini sangat berguna saat development. Ia tidak menggantikan desain yang benar, tapi membantu menemukan data race lebih awal.


## Sync Mutex

`sync.Mutex` memastikan hanya satu goroutine yang masuk ke *critical section* pada satu waktu.

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var wg sync.WaitGroup
	var mu sync.Mutex
	counter := 0

	for i := 0; i < 1000; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			mu.Lock()
			counter++
			mu.Unlock()
		}()
	}

	wg.Wait()
	fmt.Println(counter) // 1000
}
```

Pola umum: `mu.Lock()` sebelum akses shared state, `defer mu.Unlock()` setelahnya. Pastikan lock dan unlock seimbang.

### Mutex vs Channel

Aturan praktis:

- Pakai **channel** saat kamu ingin mengomunikasikan data/ownership antar goroutine.
- Pakai **mutex** saat kamu ingin melindungi state bersama yang diakses banyak goroutine.

Keduanya bukan saingan mutlak; pilih yang membuat intent kode paling jelas.


## Ticker

`time.Ticker` mengirim event berkala lewat channel `C`.

```go
package main

import (
	"fmt"
	"time"
)

func main() {
	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()

	for i := 0; i < 3; i++ {
		t := <-ticker.C
		fmt.Println("tick pada", t.Format("15:04:05.000"))
	}
}
```

Hal penting:

- `time.NewTicker(d)` membuat ticker periodik.
- `ticker.C` adalah channel yang menerima waktu tick.
- `Stop()` penting untuk melepas resource saat ticker tidak dipakai lagi.


## Pola Ticker dengan Done Channel

Di aplikasi nyata, ticker biasanya berjalan sampai ada sinyal berhenti. Pola umumnya memakai `select`:

```go
package main

import (
	"fmt"
	"time"
)

func main() {
	ticker := time.NewTicker(300 * time.Millisecond)
	defer ticker.Stop()
	done := make(chan bool)

	go func() {
		time.Sleep(1 * time.Second)
		done <- true
	}()

	for {
		select {
		case <-done:
			fmt.Println("berhenti")
			return
		case t := <-ticker.C:
			fmt.Println("tick", t.Format("15:04:05.000"))
		}
	}
}
```

`select` menunggu salah satu channel siap. Ini membuat ticker bisa berhenti dengan rapi.


## Challenge

### Challenge 1: Amankan Counter dengan Mutex

Perbaiki program berikut agar hasil akhirnya selalu `1000`.

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var wg sync.WaitGroup
	counter := 0

	for i := 0; i < 1000; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			counter++
		}()
	}

	wg.Wait()
	fmt.Println(counter)
}
```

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
	var mu sync.Mutex
	counter := 0

	for i := 0; i < 1000; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			mu.Lock()
			counter++
			mu.Unlock()
		}()
	}

	wg.Wait()
	fmt.Println(counter) // 1000
}
```

`mu.Lock()` dan `mu.Unlock()` melindungi critical section sehingga hanya satu goroutine yang mengubah `counter` pada satu waktu. Kamu bisa cek versi bermasalah dengan `go run -race .`.

</details>

### Challenge 2: Ticker dengan Batas Tick

Buat program yang mencetak `tick` setiap 200ms, lalu berhenti setelah 5 tick. Pastikan ticker di-stop.

<details>
<summary>Lihat solusi</summary>

```go
package main

import (
	"fmt"
	"time"
)

func main() {
	ticker := time.NewTicker(200 * time.Millisecond)
	defer ticker.Stop()

	ticks := 0
	for range ticker.C {
		ticks++
		fmt.Println("tick", ticks)
		if ticks == 5 {
			fmt.Println("selesai")
			return
		}
	}
}
```

Alternatif dengan `select` dan channel `done` juga bagus, terutama saat ada lebih dari satu sumber event. Kuncinya: selalu `Stop()` ticker saat selesai.

</details>


## Ringkasan

- Race condition terjadi saat goroutine mengakses shared state tanpa sinkronisasi.
- `go run -race` membantu mendeteksi data race.
- `sync.Mutex` melindungi critical section; gunakan `Lock/Unlock` secara seimbang.
- `time.Ticker` menghasilkan event berkala; selalu `Stop()` dan gunakan `select` bila perlu berhenti rapi.

Sekarang pondasi bahasa dan concurrency Go sudah lengkap. Lanjut praktik membangun proyek nyata di [Setup Proyek Go Clean Architecture, Viper, dan PostgreSQL Docker](/blog/golang-clean-api-01-setup-clean-arch).
