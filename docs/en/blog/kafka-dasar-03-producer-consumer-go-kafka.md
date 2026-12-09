---
title: "Kafka Producers and Consumers with Go (segmentio/kafka-go)"
---

# Kafka Producers and Consumers with Go (`segmentio/kafka-go`)

In the Go ecosystem, **`github.com/segmentio/kafka-go`** is a popular pure-Go Kafka client with zero C library (`librdkafka`/CGO) dependencies, making cross-compilation and multi-stage Alpine Docker builds effortless (for extreme throughput needs, also check out `github.com/twmb/franz-go`). In this part we build a keyed **Producer** (`kafka.Writer`) and a **Consumer Group Worker** (`kafka.Reader`) with graceful shutdown.

## Setting Up the Go Project

```bash
mkdir learn-kafka-go
cd learn-kafka-go
go mod init github.com/username/learn-kafka-go
go get github.com/segmentio/kafka-go
```

## Building a Keyed Producer (`cmd/producer/main.go`)

Configure `Balancer: &kafka.Hash{}` so every message with the same `Key` (`ACC-101`, `ACC-205`) always routes to the same partition:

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
		Balancer:     &kafka.Hash{},       // deterministic partition routing by Key
		RequiredAcks: kafka.RequireAll,    // wait for all in-sync replicas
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
		log.Fatalf("failed to publish messages to Kafka: %v", err)
	}
	log.Printf("[Producer] successfully published %d payment events", len(msgs))
}
```

## Building a Consumer Group Worker (`cmd/consumer/main.go`)

Use `kafka.NewReader` with `GroupID` plus `signal.NotifyContext` so the consumer cleanly leaves the group and releases partitions on `Ctrl+C` / `SIGTERM`:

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
		StartOffset: kafka.FirstOffset, // applies only when a new group starts with no committed offset
		MinBytes:    1,
		MaxBytes:    10e6, // 10MB
	})
	defer reader.Close()

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	log.Printf("[Consumer %s] listening on payments.transactions...", groupID)

	for {
		msg, err := reader.FetchMessage(ctx)
		if err != nil {
			if errors.Is(err, context.Canceled) {
				log.Println("[Consumer] shutting down cleanly.")
				return
			}
			log.Printf("[Consumer] error fetching message: %v", err)
			continue
		}

		log.Printf("[Consumer %s] partition=%d offset=%d key=%s value=%s",
			groupID, msg.Partition, msg.Offset, string(msg.Key), string(msg.Value))

		// Commit offset explicitly only after processing succeeds
		if err := reader.CommitMessages(ctx, msg); err != nil {
			log.Printf("[Consumer] failed to commit offset %d: %v", msg.Offset, err)
		}
	}
}
```

Test **multi-consumer-group fan-out** by running two distinct groups side by side:

```bash
# Terminal 1 (Group 1: Ledger)
KAFKA_GROUP_ID=ledger-group go run ./cmd/consumer

# Terminal 2 (Group 2: Fraud)
KAFKA_GROUP_ID=fraud-group go run ./cmd/consumer

# Terminal 3 (Publish events)
go run ./cmd/producer
```

Both groups receive all 3 events independently, and `evt-1` + `evt-2` (`ACC-101`) arrive in order on the exact same partition!

## Official Documentation References

- [`github.com/segmentio/kafka-go` Package Reference](https://pkg.go.dev/github.com/segmentio/kafka-go)
- [`segmentio/kafka-go` Repository](https://github.com/segmentio/kafka-go)

## Challenges

### Challenge 1: Scale 2 Workers Inside the Same Consumer Group

Start 2 terminals both running `KAFKA_GROUP_ID=ledger-group`, publish events for multiple `AccountID`s, and observe how partitions split across both workers.

<details>
<summary>Show solution</summary>

```bash
# Terminal 1
KAFKA_GROUP_ID=ledger-group go run ./cmd/consumer

# Terminal 2
KAFKA_GROUP_ID=ledger-group go run ./cmd/consumer

# Terminal 3
go run ./cmd/producer
```

Each worker processes distinct partitions (no single event is processed twice by two workers inside `ledger-group`).

</details>

### Challenge 2: Why Use `FetchMessage` + `CommitMessages` Instead of `ReadMessage`?

Explain the difference between `reader.ReadMessage(ctx)` and `reader.FetchMessage(ctx)` + `reader.CommitMessages(ctx, msg)` in `kafka-go`.

<details>
<summary>Show solution</summary>

`ReadMessage` automatically marks the offset as committed as soon as the message is fetched, even if your process crashes mid-handling (**at-most-once**, risking lost events). In contrast, `FetchMessage` does not auto-commit, letting you call `CommitMessages` **after** database persistence succeeds (**at-least-once delivery**).

</details>

## Summary

- `segmentio/kafka-go` is a pure-Go client with no CGO overhead, ideal for static Alpine Docker builds.
- Set `Balancer: &kafka.Hash{}` and populate `Message.Key` to preserve per-entity partition ordering.
- Pair `FetchMessage` + `CommitMessages` with `signal.NotifyContext` for reliable processing and graceful shutdown.

Next: [Delivery Semantics: At-Most-Once, At-Least-Once, `acks=all`, Manual Commit, and Idempotency](/en/blog/kafka-dasar-04-delivery-semantics-acks-idempotency).
