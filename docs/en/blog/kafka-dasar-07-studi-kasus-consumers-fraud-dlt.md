---
title: "Real-World Case Study (Part 2): Ledger Consumer, Fraud Detection Consumer, Idempotency, and DLT"
---

# Real-World Case Study (Part 2): Ledger Consumer, Fraud Detection Consumer, Idempotency, and DLT

In this part we build two independent consumer microservices both subscribing to `payments.transactions`: **Ledger Consumer (`ledger-group`)** applying balance updates idempotently and routing poison payloads to the **Dead Letter Topic (`payments.transactions.dlt`)**, and **Fraud Detection Consumer (`fraud-group`)** spotting high-value or rapid burst transactions per `account_id` in real time and emitting alerts to `payments.fraud_alerts`.

## 1. Ledger Consumer (`cmd/ledger-consumer/main.go`)

Notice the complete reliability flow in Ledger Consumer:
1. Pull records with `FetchMessage(ctx)` (no auto-commit).
2. If JSON decoding fails or `evt.SimulateFail == true`, publish to **`payments.transactions.dlt`** with `x-original-offset` & `x-error-reason` headers, then commit the offset.
3. Check `processed[evt.EventID]` (**idempotency**; backed by a PostgreSQL transaction in production), update the account total, and call `CommitMessages(ctx, msg)`.

```go
package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"os"
	"os/signal"
	"strconv"
	"sync"
	"syscall"
	"time"

	skafka "github.com/segmentio/kafka-go"
	"github.com/username/payment-kafka-streaming/internal/events"
)

func main() {
	brokerAddr := os.Getenv("KAFKA_BROKER")
	if brokerAddr == "" {
		brokerAddr = "localhost:9092"
	}

	reader := skafka.NewReader(skafka.ReaderConfig{
		Brokers:     []string{brokerAddr},
		GroupID:     "ledger-group",
		Topic:       events.TopicPaymentsTransactions,
		StartOffset: skafka.FirstOffset,
		MinBytes:    1,
		MaxBytes:    10e6,
	})
	defer reader.Close()

	dltWriter := &skafka.Writer{
		Addr:         skafka.TCP(brokerAddr),
		Topic:        events.TopicPaymentsDLT,
		RequiredAcks: skafka.RequireAll,
	}
	defer dltWriter.Close()

	// Simulated ledger & idempotency store (use a PostgreSQL transaction in production)
	var mu sync.Mutex
	totals := map[string]int64{}
	processed := map[string]bool{}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	log.Println("[Ledger Consumer] listening on group=ledger-group")

	for {
		msg, err := reader.FetchMessage(ctx)
		if err != nil {
			if errors.Is(err, context.Canceled) {
				log.Println("[Ledger Consumer] shutting down cleanly.")
				return
			}
			log.Printf("[Ledger Consumer] fetch error: %v", err)
			time.Sleep(1 * time.Second)
			continue
		}

		var evt events.PaymentTransactionEvent
		if err := json.Unmarshal(msg.Value, &evt); err != nil {
			if dltErr := publishToDLT(ctx, dltWriter, msg, "invalid json: "+err.Error()); dltErr == nil {
				_ = reader.CommitMessages(ctx, msg)
			}
			continue
		}

		if evt.SimulateFail {
			log.Printf("[Ledger] event_id=%s failed permanently -> routing to DLT", evt.EventID)
			if dltErr := publishToDLT(ctx, dltWriter, msg, "simulated ledger validation error"); dltErr == nil {
				_ = reader.CommitMessages(ctx, msg)
			}
			continue
		}

		mu.Lock()
		if processed[evt.EventID] {
			mu.Unlock()
			log.Printf("[Ledger] skip duplicate event_id=%s", evt.EventID)
			_ = reader.CommitMessages(ctx, msg)
			continue
		}
		totals[evt.AccountID] += evt.Amount
		processed[evt.EventID] = true
		accTotal := totals[evt.AccountID]
		mu.Unlock()

		log.Printf("[Ledger] partition=%d offset=%d event=%s account=%s +%d (total=%d %s)",
			msg.Partition, msg.Offset, evt.EventID, evt.AccountID, evt.Amount, accTotal, evt.Currency)

		if err := reader.CommitMessages(ctx, msg); err != nil {
			log.Printf("[Ledger] failed to commit offset=%d: %v", msg.Offset, err)
		}
	}
}

func publishToDLT(ctx context.Context, w *skafka.Writer, msg skafka.Message, reason string) error {
	headers := append([]skafka.Header{}, msg.Headers...)
	headers = append(headers,
		skafka.Header{Key: "x-original-topic", Value: []byte(msg.Topic)},
		skafka.Header{Key: "x-original-partition", Value: []byte(strconv.Itoa(msg.Partition))},
		skafka.Header{Key: "x-original-offset", Value: []byte(strconv.FormatInt(msg.Offset, 10))},
		skafka.Header{Key: "x-error-reason", Value: []byte(reason)},
		skafka.Header{Key: "x-failed-at", Value: []byte(time.Now().UTC().Format(time.RFC3339))},
	)
	return w.WriteMessages(ctx, skafka.Message{
		Key:     msg.Key,
		Value:   msg.Value,
		Headers: headers,
	})
}
```

## 2. Fraud Detection Consumer (`cmd/fraud-consumer/main.go`)

Our second consumer joins **`GroupID: "fraud-group"`**, receiving the entire transaction stream concurrently without disturbing `ledger-group`. Because every event for a given `account_id` routes to the same partition, `fraud-consumer` evaluates two real-time stateful fraud rules accurately:
1. **High-Amount Rule**: single transaction >= `10,000,000`.
2. **Velocity Rule**: more than 3 transactions from the same `account_id` within 30 seconds.

```go
package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/google/uuid"
	skafka "github.com/segmentio/kafka-go"
	"github.com/username/payment-kafka-streaming/internal/events"
	kbroker "github.com/username/payment-kafka-streaming/internal/kafka"
)

const highAmountThreshold = int64(10_000_000)

func main() {
	brokerAddr := os.Getenv("KAFKA_BROKER")
	if brokerAddr == "" {
		brokerAddr = "localhost:9092"
	}

	reader := skafka.NewReader(skafka.ReaderConfig{
		Brokers:     []string{brokerAddr},
		GroupID:     "fraud-group",
		Topic:       events.TopicPaymentsTransactions,
		StartOffset: skafka.FirstOffset,
		MinBytes:    1,
		MaxBytes:    10e6,
	})
	defer reader.Close()

	alertProducer := kbroker.NewJSONProducer(brokerAddr, events.TopicPaymentsFraudAlerts)
	defer alertProducer.Close()

	// Recent transaction timestamps per account_id (stateful per partition!)
	recentTx := map[string][]time.Time{}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	log.Println("[Fraud Consumer] listening on group=fraud-group")

	for {
		msg, err := reader.FetchMessage(ctx)
		if err != nil {
			if errors.Is(err, context.Canceled) {
				log.Println("[Fraud Consumer] shutting down cleanly.")
				return
			}
			time.Sleep(1 * time.Second)
			continue
		}

		var evt events.PaymentTransactionEvent
		if err := json.Unmarshal(msg.Value, &evt); err != nil {
			_ = reader.CommitMessages(ctx, msg)
			continue
		}

		reason := evaluateFraudRules(recentTx, evt)
		if reason != "" {
			alert := events.FraudAlertEvent{
				AlertID:    "ALT-" + uuid.NewString()[:8],
				EventID:    evt.EventID,
				AccountID:  evt.AccountID,
				Amount:     evt.Amount,
				Reason:     reason,
				DetectedAt: time.Now().UTC(),
			}
			if err := alertProducer.Publish(ctx, evt.AccountID, alert); err != nil {
				log.Printf("[Fraud] failed to publish alert: %v", err)
				continue // do not commit so it retries
			}
			log.Printf("[Fraud ALERT!] account=%s event=%s amount=%d reason=%s",
				evt.AccountID, evt.EventID, evt.Amount, reason)
		}

		_ = reader.CommitMessages(ctx, msg)
	}
}

func evaluateFraudRules(recentTx map[string][]time.Time, evt events.PaymentTransactionEvent) string {
	now := time.Now().UTC()
	cutoff := now.Add(-30 * time.Second)

	kept := recentTx[evt.AccountID][:0]
	for _, ts := range recentTx[evt.AccountID] {
		if ts.After(cutoff) {
			kept = append(kept, ts)
		}
	}
	kept = append(kept, now)
	recentTx[evt.AccountID] = kept

	if evt.Amount >= highAmountThreshold {
		return "HIGH_AMOUNT_TRANSACTION"
	}
	if len(kept) > 3 {
		return "HIGH_VELOCITY_BURST"
	}
	return ""
}
```

## Official Documentation References

- [Kafka Stream Processing Concepts](https://kafka.apache.org/documentation/#streams)
- [`segmentio/kafka-go` Reader Documentation](https://pkg.go.dev/github.com/segmentio/kafka-go#Reader)

## Challenges

### Challenge 1: Trigger Both a Fraud Alert and a DLT Entry

Send 1 transaction of `15,000,000` (triggering `HIGH_AMOUNT_TRANSACTION`) and 1 transaction with `"simulate_fail": true` (triggering `payments.transactions.dlt`), then inspect both output topics in Kafka UI.

<details>
<summary>Show solution</summary>

```bash
# Triggers Fraud Alert
curl -X POST http://localhost:8080/api/v1/payments \
  -H "Content-Type: application/json" \
  -d '{"account_id":"ACC-999","merchant":"Luxury Store","amount":15000000,"currency":"IDR"}'

# Triggers Dead Letter Topic in Ledger Consumer
curl -X POST http://localhost:8080/api/v1/payments \
  -H "Content-Type: application/json" \
  -d '{"account_id":"ACC-999","merchant":"Bad Payload","amount":50000,"currency":"IDR","simulate_fail":true}'
```

In Kafka UI (`http://localhost:8090`), `payments.fraud_alerts` displays the `HIGH_AMOUNT_TRANSACTION` alert, while `payments.transactions.dlt` holds the failed message annotated with `x-error-reason`.

</details>

### Challenge 2: Why Does the Velocity Rule Stay Accurate Even at 3 Replicas?

Explain why tracking `recentTx` per `account_id` in each `fraud-consumer` replica's local memory remains accurate when scaling to 3 replicas.

<details>
<summary>Show solution</summary>

Because `Payment API` sets `Key = account_id`, every event for a given account lands in the **same partition**, and Kafka assigns each partition to **only one** replica inside `fraud-group`! (To survive container restarts or rebalances, back that sliding window with Redis as covered in the Redis series).

</details>

## Summary

- `ledger-group` and `fraud-group` consume `payments.transactions` independently with separate committed offsets.
- `ledger-consumer` protects partition throughput using a DLT (`payments.transactions.dlt`), idempotency, and manual commits.
- `fraud-consumer` flags high-amount and high-velocity patterns in real time and emits events to `payments.fraud_alerts`.

Next: [Running the Full Stack in Docker Compose, Consumer Lag Monitoring, and Production Best Practices](/en/blog/kafka-dasar-08-docker-compose-monitoring-produksi).
