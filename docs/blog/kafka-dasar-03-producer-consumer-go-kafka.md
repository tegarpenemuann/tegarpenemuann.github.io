---
title: "Producer dan Consumer Kafka dengan Go (segmentio/kafka-go)"
---

# Producer dan Consumer Kafka dengan Go (`segmentio/kafka-go`)

Di ekosistem Go, **`github.com/segmentio/kafka-go`** adalah library pure-Go yang sangat populer karena tidak bergantung pada library C (`librdkafka`/CGO), sehingga build biner lintas platform dan multi-stage Docker Alpine berjalan mulus (untuk kebutuhan throughput ekstrem, kamu juga bisa melirik `github.com/twmb/franz-go`). Di bagian ini kita menulis **Producer** (`kafka.Writer`) dengan partition key hashing dan **Consumer Group Worker** (`kafka.Reader`) dengan graceful shutdown.

## Setup Proyek Go

```bash
mkdir learn-kafka-go
cd learn-kafka-go
go mod init github.com/username/learn-kafka-go
go get github.com/segmentio/kafka-go
```

## Membuat Producer dengan Key Hashing (`cmd/producer/main.go`)

Atur `Balancer: &kafka.Hash{}` agar setiap pesan dengan `Key` yang sama (`ACC-101`, `ACC-205`) selalu diarahkan ke partition yang sama:

```go
package main

import (
	"context"
	"encoding/json"
	"log"
	"os"
	"time"

	"github.com/segmentio/kafka-go"
)

type PaymentEvent struct {
	EventID   string    `json:"event_id"`
	AccountID string    `json:"account_id"`
	Amount    int64     `json:"amount"`
	Currency  string    `json:"currency"`
	CreatedAt time.Time `json:"created_at"`
}

func main() {
	broker := os.Getenv("KAFKA_BROKER")
	if broker == "" {
		broker = "localhost:9092"
	}

	writer := &kafka.Writer{
		Addr:         kafka.TCP(broker),
		Topic:        "payments.transactions",
		Balancer:     &kafka.Hash{},       // kunci konsistensi partition berbasis Key
		RequiredAcks: kafka.RequireAll,    // tunggu konfirmasi seluruh in-sync replicas
		BatchTimeout: 10 * time.Millisecond,
	}
	defer writer.Close()

	events := []PaymentEvent{
		{EventID: "evt-1", AccountID: "ACC-101", Amount: 250000, Currency: "IDR", CreatedAt: time.Now().UTC()},
		{EventID: "evt-2", AccountID: "ACC-101", Amount: 100000, Currency: "IDR", CreatedAt: time.Now().UTC()},
		{EventID: "evt-3", AccountID: "ACC-205", Amount: 500000, Currency: "IDR", CreatedAt: time.Now().UTC()},
	}

	msgs := make([]kafka.Message, 0, len(events))
	for _, evt := range events {
		payload, err := json.Marshal(evt)
		if err != nil {
			log.Fatal(err)
		}
		msgs = append(msgs, kafka.Message{
			Key:   []byte(evt.AccountID),
			Value: payload,
			Headers: []kafka.Header{
				{Key: "event_type", Value: []byte("payment.created")},
			},
		})
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := writer.WriteMessages(ctx, msgs...); err != nil {
		log.Fatalf("gagal mengirim pesan ke Kafka: %v", err)
	}
	log.Printf("[Producer] berhasil mengirim %d event pembayaran", len(msgs))
}
```

## Membuat Consumer Group Worker (`cmd/consumer/main.go`)

Gunakan `kafka.NewReader` dengan `GroupID`, serta `signal.NotifyContext` agar consumer menutup sesi dan melepas partition secara rapi saat menerima `Ctrl+C` / `SIGTERM`:

```go
package main

import (
	"context"
	"errors"
	"log"
	"os"
	"os/signal"
	"syscall"

	"github.com/segmentio/kafka-go"
)

func main() {
	broker := os.Getenv("KAFKA_BROKER")
	if broker == "" {
		broker = "localhost:9092"
	}

	groupID := os.Getenv("KAFKA_GROUP_ID")
	if groupID == "" {
		groupID = "ledger-group"
	}

	reader := kafka.NewReader(kafka.ReaderConfig{
		Brokers:     []string{broker},
		GroupID:     groupID,
		Topic:       "payments.transactions",
		StartOffset: kafka.FirstOffset, // hanya berlaku saat group baru pertama kali aktif
		MinBytes:    1,
		MaxBytes:    10e6, // 10MB
	})
	defer reader.Close()

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	log.Printf("[Consumer %s] menunggu event di payments.transactions...", groupID)

	for {
		msg, err := reader.FetchMessage(ctx)
		if err != nil {
			if errors.Is(err, context.Canceled) {
				log.Println("[Consumer] berhenti dengan rapi.")
				return
			}
			log.Printf("[Consumer] error membaca pesan: %v", err)
			continue
		}

		log.Printf("[Consumer %s] partition=%d offset=%d key=%s value=%s",
			groupID, msg.Partition, msg.Offset, string(msg.Key), string(msg.Value))

		// Commit offset secara eksplisit setelah proses sukses
		if err := reader.CommitMessages(ctx, msg); err != nil {
			log.Printf("[Consumer] gagal commit offset %d: %v", msg.Offset, err)
		}
	}
}
```

Uji kekuatan **multi consumer group** dengan menjalankan dua grup berbeda secara bersamaan:

```bash
# Terminal 1 (Grup 1: Ledger)
KAFKA_GROUP_ID=ledger-group go run ./cmd/consumer

# Terminal 2 (Grup 2: Fraud)
KAFKA_GROUP_ID=fraud-group go run ./cmd/consumer

# Terminal 3 (Kirim event)
go run ./cmd/producer
```

Keduanya menerima seluruh 3 event secara independen, dan `evt-1` + `evt-2` (`ACC-101`) masuk ke partition yang sama persis!

## Referensi Dokumentasi Resmi

- [Dokumentasi `github.com/segmentio/kafka-go`](https://pkg.go.dev/github.com/segmentio/kafka-go)
- [Repository `segmentio/kafka-go`](https://github.com/segmentio/kafka-go)

## Challenge

### Challenge 1: Uji Scaling 2 Worker dalam Grup yang Sama

Jalankan 2 terminal dengan `KAFKA_GROUP_ID=ledger-group` secara bersamaan, kirim pesan dengan beberapa `AccountID` berbeda, lalu amati bagaimana partition terbagi di antara kedua worker.

<details>
<summary>Lihat solusi</summary>

```bash
# Terminal 1
KAFKA_GROUP_ID=ledger-group go run ./cmd/consumer

# Terminal 2
KAFKA_GROUP_ID=ledger-group go run ./cmd/consumer

# Terminal 3
go run ./cmd/producer
```

Setiap worker akan memproses partition yang berbeda (tidak pernah ada satu event yang diproses dua kali oleh dua worker dalam grup `ledger-group` yang sama).

</details>

### Challenge 2: Kenapa Kita Memakai `FetchMessage` + `CommitMessages` Bukan `ReadMessage`?

Jelaskan perbedaan antara `reader.ReadMessage(ctx)` dan pasangan `reader.FetchMessage(ctx)` + `reader.CommitMessages(ctx, msg)` pada `kafka-go`.

<details>
<summary>Lihat solusi</summary>

`ReadMessage` langsung menandai offset sebagai committed saat pesan diambil, bahkan jika aplikasi crash di tengah pemrosesan (berisiko **at-most-once** / kehilangan data). Sebaliknya, `FetchMessage` mengambil pesan tanpa auto-commit, sehingga kita baru memanggil `CommitMessages` **setelah** simpan database selesai (**at-least-once delivery**).

</details>

## Ringkasan

- `segmentio/kafka-go` adalah client pure-Go tanpa CGO yang mudah dibuild di Docker Alpine.
- Pasang `Balancer: &kafka.Hash{}` dan isi `Message.Key` agar event per entitas selalu berurutan dalam partition yang sama.
- Gunakan `FetchMessage` + `CommitMessages` dan `signal.NotifyContext` untuk pemrosesan yang andal dan graceful shutdown.

Lanjut ke [Delivery Semantics: At-Most-Once, At-Least-Once, `acks=all`, Manual Commit, dan Idempotency](/blog/kafka-dasar-04-delivery-semantics-acks-idempotency).
