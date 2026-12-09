---
title: "Producer, Consumer, dan Work Queue dengan Go (amqp091-go)"
---

# Producer, Consumer, dan Work Queue dengan Go (amqp091-go)

Setelah RabbitMQ aktif di Docker Compose, sekarang kita menulis kode **Producer** dan **Consumer** memakai client resmi Go **`github.com/rabbitmq/amqp091-go`**, lalu mempraktikkan pola **Work Queue (Competing Consumers)** untuk mendistribusikan pekerjaan berat ke beberapa worker secara paralel.

## Setup Proyek Go dan Client `amqp091-go`

Buat folder proyek dan pasang library resmi RabbitMQ untuk Go:

```bash
mkdir learn-rabbitmq-go
cd learn-rabbitmq-go
go mod init github.com/username/learn-rabbitmq-go
go get github.com/rabbitmq/amqp091-go
```

Catatan arsitektur koneksi:

- **Connection (`*amqp.Connection`)**: koneksi TCP ke RabbitMQ (cukup satu per proses/service, hindari membuka koneksi baru per request HTTP!).
- **Channel (`*amqp.Channel`)**: saluran ringan di dalam koneksi TCP. Ingat bahwa satu `*amqp.Channel` **tidak thread-safe** jika dipakai bersamaan oleh banyak goroutine; gunakan channel terpisah per goroutine/worker atau sinkronisasi mutex saat publish.

## Membuat Producer (`cmd/producer/main.go`)

Producer ini mendeklarasikan queue `email.jobs` yang **durable** (`durable: true`) dan mengirim pesan dengan `DeliveryMode: amqp.Persistent` agar pesan tidak hilang bila container RabbitMQ di-restart:

```go
package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
)

func main() {
	url := os.Getenv("RABBITMQ_URL")
	if url == "" {
		url = "amqp://admin:secret123@localhost:5672/"
	}

	conn, err := amqp.Dial(url)
	if err != nil {
		log.Fatalf("gagal konek RabbitMQ: %v", err)
	}
	defer conn.Close()

	ch, err := conn.Channel()
	if err != nil {
		log.Fatalf("gagal membuka channel: %v", err)
	}
	defer ch.Close()

	q, err := ch.QueueDeclare(
		"email.jobs", // name
		true,         // durable: bertahan saat broker restart
		false,        // autoDelete
		false,        // exclusive
		false,        // noWait
		nil,          // args
	)
	if err != nil {
		log.Fatalf("gagal declare queue: %v", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	for i := 1; i <= 10; i++ {
		body := fmt.Sprintf(`{"job_id": %d, "to": "user%d@example.com"}`, i, i)
		err = ch.PublishWithContext(
			ctx,
			"",     // default exchange
			q.Name, // routing key = nama queue
			false,  // mandatory
			false,  // immediate
			amqp.Publishing{
				DeliveryMode: amqp.Persistent,
				ContentType:  "application/json",
				Body:         []byte(body),
			},
		)
		if err != nil {
			log.Fatalf("gagal publish job %d: %v", i, err)
		}
		log.Printf("[Producer] terkirim: %s", body)
	}
}
```

## Membuat Consumer / Work Queue (`cmd/worker/main.go`)

Sekarang jalankan dua terminal worker sekaligus untuk melihat RabbitMQ membagi 10 job secara merata antar worker (pola **Competing Consumers**):

```go
package main

import (
	"log"
	"os"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
)

func main() {
	url := os.Getenv("RABBITMQ_URL")
	if url == "" {
		url = "amqp://admin:secret123@localhost:5672/"
	}

	conn, err := amqp.Dial(url)
	if err != nil {
		log.Fatalf("gagal konek RabbitMQ: %v", err)
	}
	defer conn.Close()

	ch, err := conn.Channel()
	if err != nil {
		log.Fatalf("gagal membuka channel: %v", err)
	}
	defer ch.Close()

	q, err := ch.QueueDeclare("email.jobs", true, false, false, false, nil)
	if err != nil {
		log.Fatalf("gagal declare queue: %v", err)
	}

	// Fair dispatch: kirim 1 pesan dulu ke worker sampai selesai di-ACK
	if err := ch.Qos(1, 0, false); err != nil {
		log.Fatalf("gagal set QoS: %v", err)
	}

	msgs, err := ch.Consume(
		q.Name,
		"",    // consumer tag otomatis
		false, // autoAck = false (manual ACK!)
		false, // exclusive
		false, // noLocal
		false, // noWait
		nil,
	)
	if err != nil {
		log.Fatalf("gagal mendaftarkan consumer: %v", err)
	}

	log.Println("[Worker] menunggu job di email.jobs...")
	for msg := range msgs {
		log.Printf("[Worker] memproses: %s", string(msg.Body))
		time.Sleep(1 * time.Second) // simulasi kirim email
		log.Printf("[Worker] selesai: %s", string(msg.Body))
		_ = msg.Ack(false)
	}
}
```

Jalankan dua worker di dua terminal berbeda, lalu jalankan producer di terminal ketiga:

```bash
# Terminal 1
go run ./cmd/worker

# Terminal 2
go run ./cmd/worker

# Terminal 3
go run ./cmd/producer
```

Perhatikan bagaimana 10 pesan diproses dalam ~5 detik alih-alih 10 detik karena terbagi merata ke dua worker!

## Referensi Dokumentasi Resmi

- [RabbitMQ Tutorial: Work Queues (Go)](https://www.rabbitmq.com/tutorials/tutorial-two-go)
- [Dokumentasi `github.com/rabbitmq/amqp091-go`](https://pkg.go.dev/github.com/rabbitmq/amqp091-go)

## Challenge

### Challenge 1: Uji Ketahanan Pesan Saat RabbitMQ Restart

Matikan semua worker, jalankan `go run ./cmd/producer` sehingga 10 pesan menumpuk di `email.jobs`, restart container dengan `docker compose restart rabbitmq`, lalu cek apakah 10 pesan masih ada di queue.

<details>
<summary>Lihat solusi</summary>

```bash
go run ./cmd/producer
docker compose restart rabbitmq
docker exec -it learn_rabbitmq rabbitmqctl list_queues name messages_ready
```

Karena queue `durable: true` dan pesan memakai `DeliveryMode: amqp.Persistent`, seluruh 10 pesan tetap tersimpan setelah container restart.

</details>

### Challenge 2: Simulasi Worker Crash di Tengah Pekerjaan

Jalankan 2 worker, jalankan producer, lalu segera tekan `Ctrl+C` pada Worker 1 saat sedang memproses pesan. Amati apa yang terjadi pada pesan tersebut.

<details>
<summary>Lihat solusi</summary>

Karena kita memakai `autoAck: false` (manual ACK), pesan yang belum sempat di-`Ack(false)` oleh Worker 1 langsung dideteksi putus oleh RabbitMQ dan otomatis dikirim ulang (redelivered) ke Worker 2 sehingga tidak ada satupun job yang hilang.

</details>

## Ringkasan

- `amqp091-go` adalah client Go resmi untuk RabbitMQ.
- Kombinasi `durable: true` pada queue dan `amqp.Persistent` pada pesan menjaga antrean bertahan saat broker restart.
- Pola Work Queue (banyak worker pada satu queue + `Qos(1)` + manual `Ack`) memudahkan scaling horizontal proses background.

Lanjut ke [Exchange, Binding, dan Routing Key: Direct, Fanout, Topic, dan Headers](/blog/rabbitmq-dasar-03-exchange-routing).
