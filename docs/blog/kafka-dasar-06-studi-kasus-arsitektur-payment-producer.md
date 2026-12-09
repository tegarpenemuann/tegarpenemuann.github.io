---
title: "Studi Kasus Nyata (Bagian 1): Arsitektur Streaming Transaksi Pembayaran dan Payment API Producer"
---

# Studi Kasus Nyata (Bagian 1): Arsitektur Streaming Transaksi Pembayaran dan Payment API Producer

Sekarang kita membangun **studi kasus nyata sistem Payment Transaction & Real-Time Fraud Detection Streaming** menggunakan **Apache Kafka (KRaft) + Go (Gin + `segmentio/kafka-go`)** di Docker Compose. Satu aliran transaksi di topic `payments.transactions` (3 partition, di-key dengan `account_id`) akan dibaca secara paralel oleh **dua Consumer Group independen**: `ledger-group` (pencatatan mutasi saldo idempotent + DLT) dan `fraud-group` (deteksi transaksi mencurigakan secara real-time yang menerbitkan alert ke topic `payments.fraud_alerts`).

## Arsitektur Sistem Studi Kasus

```text
Client (POST /api/v1/payments)
        |
        v
[ Payment API (Gin :8080) ] ---> Validasi & Publish (Key = account_id, acks=all) -> Balas 202 Accepted
        |
        v
[ Topic: payments.transactions (3 Partitions) ]
        |
        +---> [ Consumer Group: ledger-group (2 replika) ]
        |         - Manual Commit + Idempotency per event_id
        |         - Mencatat mutasi saldo secara berurutan per account_id
        |         - Gagal / JSON rusak -> [ Topic: payments.transactions.dlt ]
        |
        +---> [ Consumer Group: fraud-group ]
                  - Analisis real-time per account_id (nominal tinggi / frekuensi cepat)
                  - Jika mencurigakan -> Publish ke [ Topic: payments.fraud_alerts ]
```

Kenapa arsitektur ini sangat kuat di dunia nyata?

- Urutan mutasi saldo untuk `ACC-101` selalu terjaga ketat karena memakai `Key = account_id`.
- `fraud-group` bekerja real-time tanpa memperlambat response checkout di `Payment API` dan tanpa mengganggu offset `ledger-group`.
- Bila besok tim menambah **Analytics Consumer** atau **Loyalty Points Consumer**, tinggal buat `GroupID` baru ke topic `payments.transactions` tanpa mengubah satu baris pun di `Payment API`!

## Struktur Proyek Studi Kasus

```text
payment-kafka-streaming/
├── cmd/
│   ├── payment-api/main.go
│   ├── ledger-consumer/main.go
│   └── fraud-consumer/main.go
├── internal/
│   ├── events/
│   │   └── payment_events.go    # Kontrak payload event & nama topic
│   └── kafka/
│       ├── admin.go             # Auto-bootstrap topic (3 partitions) saat startup
│       └── producer.go          # Wrapper kafka.Writer (Hash balancer + acks=all)
├── Dockerfile
├── docker-compose.yml
└── go.mod
```

Inisialisasi modul Go:

```bash
mkdir payment-kafka-streaming
cd payment-kafka-streaming
go mod init github.com/username/payment-kafka-streaming
go get github.com/gin-gonic/gin
go get github.com/segmentio/kafka-go
go get github.com/google/uuid
```

## Kontrak Event (`internal/events/payment_events.go`)

```go
package events

import "time"

const (
	TopicPaymentsTransactions = "payments.transactions"
	TopicPaymentsDLT          = "payments.transactions.dlt"
	TopicPaymentsFraudAlerts  = "payments.fraud_alerts"
)

type PaymentTransactionEvent struct {
	EventID      string    `json:"event_id"`
	AccountID    string    `json:"account_id"`
	Merchant     string    `json:"merchant"`
	Amount       int64     `json:"amount"`
	Currency     string    `json:"currency"`
	SimulateFail bool      `json:"simulate_fail,omitempty"` // untuk uji DLT
	CreatedAt    time.Time `json:"created_at"`
}

type FraudAlertEvent struct {
	AlertID   string    `json:"alert_id"`
	EventID   string    `json:"event_id"`
	AccountID string    `json:"account_id"`
	Amount    int64     `json:"amount"`
	Reason    string    `json:"reason"`
	DetectedAt time.Time `json:"detected_at"`
}
```

## Bootstrap Topic dan Producer Helper (`internal/kafka/`)

`internal/kafka/admin.go` memastikan seluruh topic studi kasus tersedia dengan jumlah partition yang benar saat container menyala:

```go
package kafka

import (
	"fmt"
	"log"
	"net"
	"strconv"
	"time"

	skafka "github.com/segmentio/kafka-go"
)

func EnsureTopics(brokerAddr string, specs []skafka.TopicConfig) error {
	var conn *skafka.Conn
	var err error
	for i := 1; i <= 15; i++ {
		conn, err = skafka.Dial("tcp", brokerAddr)
		if err == nil {
			break
		}
		log.Printf("[Kafka Admin] percobaan konek %d/15 gagal: %v", i, err)
		time.Sleep(2 * time.Second)
	}
	if err != nil {
		return fmt.Errorf("gagal konek ke broker %s: %w", brokerAddr, err)
	}
	defer conn.Close()

	controller, err := conn.Controller()
	if err != nil {
		return err
	}
	ctrlConn, err := skafka.Dial("tcp", net.JoinHostPort(controller.Host, strconv.Itoa(controller.Port)))
	if err != nil {
		return err
	}
	defer ctrlConn.Close()

	return ctrlConn.CreateTopics(specs...)
}
```

`internal/kafka/producer.go`:

```go
package kafka

import (
	"context"
	"encoding/json"
	"time"

	skafka "github.com/segmentio/kafka-go"
)

type JSONProducer struct {
	writer *skafka.Writer
}

func NewJSONProducer(brokerAddr, topic string) *JSONProducer {
	return &JSONProducer{
		writer: &skafka.Writer{
			Addr:         skafka.TCP(brokerAddr),
			Topic:        topic,
			Balancer:     &skafka.Hash{},
			RequiredAcks: skafka.RequireAll,
			BatchTimeout: 10 * time.Millisecond,
		},
	}
}

func (p *JSONProducer) Publish(
	ctx context.Context,
	key string,
	payload any,
	headers ...skafka.Header,
) error {
	raw, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	return p.writer.WriteMessages(ctx, skafka.Message{
		Key:     []byte(key),
		Value:   raw,
		Headers: headers,
	})
}

func (p *JSONProducer) Close() error {
	return p.writer.Close()
}
```

## Payment API Producer (`cmd/payment-api/main.go`)

```go
package main

import (
	"log"
	"net/http"
	"os"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	skafka "github.com/segmentio/kafka-go"
	"github.com/username/payment-kafka-streaming/internal/events"
	kbroker "github.com/username/payment-kafka-streaming/internal/kafka"
)

type createPaymentRequest struct {
	AccountID    string `json:"account_id" binding:"required"`
	Merchant     string `json:"merchant" binding:"required"`
	Amount       int64  `json:"amount" binding:"required,min=1"`
	Currency     string `json:"currency" binding:"required"`
	SimulateFail bool   `json:"simulate_fail"`
}

func main() {
	brokerAddr := os.Getenv("KAFKA_BROKER")
	if brokerAddr == "" {
		brokerAddr = "localhost:9092"
	}

	if err := kbroker.EnsureTopics(brokerAddr, []skafka.TopicConfig{
		{Topic: events.TopicPaymentsTransactions, NumPartitions: 3, ReplicationFactor: 1},
		{Topic: events.TopicPaymentsDLT, NumPartitions: 1, ReplicationFactor: 1},
		{Topic: events.TopicPaymentsFraudAlerts, NumPartitions: 3, ReplicationFactor: 1},
	}); err != nil {
		log.Fatal(err)
	}

	producer := kbroker.NewJSONProducer(brokerAddr, events.TopicPaymentsTransactions)
	defer producer.Close()

	r := gin.Default()
	r.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})

	r.POST("/api/v1/payments", func(c *gin.Context) {
		var req createPaymentRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		evt := events.PaymentTransactionEvent{
			EventID:      "PAY-" + uuid.NewString()[:8],
			AccountID:    req.AccountID,
			Merchant:     req.Merchant,
			Amount:       req.Amount,
			Currency:     req.Currency,
			SimulateFail: req.SimulateFail,
			CreatedAt:    time.Now().UTC(),
		}

		if err := producer.Publish(
			c.Request.Context(),
			evt.AccountID, // Key = account_id agar urutan transaksi per akun terjaga!
			evt,
			skafka.Header{Key: "event_id", Value: []byte(evt.EventID)},
		); err != nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"error": "gagal mengirim event pembayaran"})
			return
		}

		c.JSON(http.StatusAccepted, gin.H{
			"message":  "transaksi diterima dan sedang diproses stream",
			"event_id": evt.EventID,
			"status":   "QUEUED",
		})
	})

	log.Println("[Payment API] berjalan di :8080")
	log.Fatal(r.Run(":8080"))
}
```

## Referensi Dokumentasi Resmi

- [Gin Web Framework Documentation](https://gin-gonic.com/docs/)
- [`segmentio/kafka-go` Writer Documentation](https://pkg.go.dev/github.com/segmentio/kafka-go#Writer)

## Challenge

### Challenge 1: Kirim Transaksi Pertama dan Cek di Kafka UI

Jalankan `Payment API`, kirim 2 transaksi untuk `ACC-101` dan 1 transaksi untuk `ACC-205` via `curl`, lalu periksa di Kafka UI (`http://localhost:8090`) bahwa kedua transaksi `ACC-101` mendarat di nomor partition yang sama!

<details>
<summary>Lihat solusi</summary>

```bash
curl -X POST http://localhost:8080/api/v1/payments \
  -H "Content-Type: application/json" \
  -d '{"account_id":"ACC-101","merchant":"Toko Elektronik","amount":1500000,"currency":"IDR"}'

curl -X POST http://localhost:8080/api/v1/payments \
  -H "Content-Type: application/json" \
  -d '{"account_id":"ACC-101","merchant":"Kopi Nusantara","amount":45000,"currency":"IDR"}'
```

Buka Kafka UI -> **Topics** -> `payments.transactions` -> **Messages**: perhatikan kolom `Partition` kedua pesan `ACC-101` identik dengan `Offset` yang berurutan.

</details>

### Challenge 2: Kenapa `Key` Memakai `account_id` Bukan `event_id`?

Jelaskan apa yang terjadi pada urutan transaksi satu akun jika producer memakai `evt.EventID` (UUID acak) sebagai Kafka Message Key.

<details>
<summary>Lihat solusi</summary>

Jika memakai `event_id` acak sebagai Key, transaksi-transaksi milik `ACC-101` akan tersebar ke Partition 0, 1, dan 2 secara acak dan diproses secara paralel oleh worker berbeda, sehingga transaksi yang lebih baru bisa saja selesai diproses sebelum transaksi sebelumnya! Memakai `account_id` menjamin urutan FIFO ketat per akun.

</details>

## Ringkasan

- `Payment API` menerbitkan setiap transaksi ke topic `payments.transactions` dengan `Key = account_id` dan `RequiredAcks: kafka.RequireAll`.
- Topic di-bootstrap secara eksplisit (3 partition) lewat `EnsureTopics` tanpa mengandalkan auto-create.

Lanjut ke [Studi Kasus Nyata (Bagian 2): Ledger Consumer, Fraud Detection Consumer, Idempotency, dan DLT](/blog/kafka-dasar-07-studi-kasus-consumers-fraud-dlt).
