---
title: "Real-World Case Study (Part 1): Payment Transaction Streaming Architecture and Payment API Producer"
---

# Real-World Case Study (Part 1): Payment Transaction Streaming Architecture and Payment API Producer

Now we build a **real-world Payment Transaction & Real-Time Fraud Detection Streaming** system with **Apache Kafka (KRaft) + Go (Gin + `segmentio/kafka-go`)** in Docker Compose. One transaction stream on `payments.transactions` (3 partitions, keyed by `account_id`) is consumed concurrently by **two independent Consumer Groups**: `ledger-group` (idempotent balance ledger + DLT) and `fraud-group` (real-time high-amount and velocity fraud detection emitting to `payments.fraud_alerts`).

## Case Study System Architecture

```text
Client (POST /api/v1/payments)
        |
        v
[ Payment API (Gin :8080) ] ---> Validate & Publish (Key = account_id, acks=all) -> Return 202 Accepted
        |
        v
[ Topic: payments.transactions (3 Partitions) ]
        |
        +---> [ Consumer Group: ledger-group (2 replicas) ]
        |         - Manual Commit + Idempotency per event_id
        |         - Applies account balance updates in strict per-account order
        |         - Permanent failure / bad JSON -> [ Topic: payments.transactions.dlt ]
        |
        +---> [ Consumer Group: fraud-group ]
                  - Real-time stateful rules per account_id (high amount / rapid burst)
                  - Suspicious activity -> Publish to [ Topic: payments.fraud_alerts ]
```

Why does this design shine in production?

- Strict FIFO transaction ordering for `ACC-101` is guaranteed via `Key = account_id`.
- `fraud-group` evaluates suspicious patterns in real time without adding latency to `Payment API` and without interfering with `ledger-group` offsets.
- Adding a future **Analytics Consumer** or **Loyalty Points Consumer** simply creates a new `GroupID` subscribed to `payments.transactions` with zero changes to `Payment API`!

## Case Study Project Structure

```text
payment-kafka-streaming/
├── cmd/
│   ├── payment-api/main.go
│   ├── ledger-consumer/main.go
│   └── fraud-consumer/main.go
├── internal/
│   ├── events/
│   │   └── payment_events.go    # Shared event payload contracts & topic constants
│   └── kafka/
│       ├── admin.go             # Topic bootstrapper (3 partitions) on startup
│       └── producer.go          # kafka.Writer wrapper (Hash balancer + acks=all)
├── Dockerfile
├── docker-compose.yml
└── go.mod
```

Initialize the Go module:

```bash
mkdir payment-kafka-streaming
cd payment-kafka-streaming
go mod init github.com/username/payment-kafka-streaming
go get github.com/gin-gonic/gin
go get github.com/segmentio/kafka-go
go get github.com/google/uuid
```

## Event Contracts (`internal/events/payment_events.go`)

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
	SimulateFail bool      `json:"simulate_fail,omitempty"` // used to test DLT routing
	CreatedAt    time.Time `json:"created_at"`
}

type FraudAlertEvent struct {
	AlertID    string    `json:"alert_id"`
	EventID    string    `json:"event_id"`
	AccountID  string    `json:"account_id"`
	Amount     int64     `json:"amount"`
	Reason     string    `json:"reason"`
	DetectedAt time.Time `json:"detected_at"`
}
```

## Topic Bootstrapper and Producer Helper (`internal/kafka/`)

`internal/kafka/admin.go` ensures all case-study topics exist with the intended partition counts when containers boot:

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
		log.Printf("[Kafka Admin] connect attempt %d/15 failed: %v", i, err)
		time.Sleep(2 * time.Second)
	}
	if err != nil {
		return fmt.Errorf("failed to connect to broker %s: %w", brokerAddr, err)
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
			evt.AccountID, // Key = account_id to guarantee per-account ordering!
			evt,
			skafka.Header{Key: "event_id", Value: []byte(evt.EventID)},
		); err != nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"error": "failed to publish payment event"})
			return
		}

		c.JSON(http.StatusAccepted, gin.H{
			"message":  "transaction accepted for stream processing",
			"event_id": evt.EventID,
			"status":   "QUEUED",
		})
	})

	log.Println("[Payment API] listening on :8080")
	log.Fatal(r.Run(":8080"))
}
```

## Official Documentation References

- [Gin Web Framework Documentation](https://gin-gonic.com/docs/)
- [`segmentio/kafka-go` Writer Documentation](https://pkg.go.dev/github.com/segmentio/kafka-go#Writer)

## Challenges

### Challenge 1: Submit Your First Payments and Inspect Partitioning in Kafka UI

Start `Payment API`, submit 2 transactions for `ACC-101` via `curl`, and verify in Kafka UI (`http://localhost:8090`) that both `ACC-101` events land in the exact same partition!

<details>
<summary>Show solution</summary>

```bash
curl -X POST http://localhost:8080/api/v1/payments \
  -H "Content-Type: application/json" \
  -d '{"account_id":"ACC-101","merchant":"Electronics Store","amount":1500000,"currency":"IDR"}'

curl -X POST http://localhost:8080/api/v1/payments \
  -H "Content-Type: application/json" \
  -d '{"account_id":"ACC-101","merchant":"Coffee Roasters","amount":45000,"currency":"IDR"}'
```

Open Kafka UI -> **Topics** -> `payments.transactions` -> **Messages**: both `ACC-101` records share the identical `Partition` number with consecutive `Offset`s.

</details>

### Challenge 2: Why Key by `account_id` Instead of `event_id`?

Explain what happens to per-account transaction ordering if the producer uses a random UUID `evt.EventID` as the Kafka Message Key.

<details>
<summary>Show solution</summary>

Using a random `event_id` scatters `ACC-101`'s transactions randomly across Partitions 0, 1, and 2, allowing different workers to process a newer transaction before an older one! Keying by `account_id` enforces strict FIFO ordering per account.

</details>

## Summary

- `Payment API` publishes every transaction to `payments.transactions` keyed by `account_id` with `RequiredAcks: kafka.RequireAll`.
- Topics are provisioned explicitly with 3 partitions via `EnsureTopics` rather than relying on auto-creation.

Next: [Real-World Case Study (Part 2): Ledger Consumer, Fraud Detection Consumer, Idempotency, and DLT](/en/blog/kafka-dasar-07-studi-kasus-consumers-fraud-dlt).
