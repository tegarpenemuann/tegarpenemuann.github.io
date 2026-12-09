---
title: "Real-World Case Study (Part 2): Inventory Worker, Email Notification Worker, Idempotency, and DLQ"
---

# Real-World Case Study (Part 2): Inventory Worker, Email Notification Worker, Idempotency, and DLQ

In this part we implement two independent workers consuming the `order.created` event published by `Order API`: **Inventory Worker** (with idempotency checks and follow-up event publishing for `order.stock_reserved`) and **Notification Worker** (with simulated SMTP timeouts, a 5-second TTL delayed retry queue, and automatic routing to the **DLQ** after 3 failures). Both implement **graceful shutdown** so in-flight messages finish and get acknowledged before exit.

## 1. Inventory Worker (`cmd/inventory-worker/main.go`)

Inventory Worker checks product stock, guarantees the same message (`msg.MessageId`) never deducts stock twice (**idempotency**), and publishes a follow-up event (`order.stock_reserved` or `order.stock_failed`) back to `ecommerce.events`:

```go
package main

import (
	"context"
	"encoding/json"
	"log"
	"os"
	"os/signal"
	"sync"
	"syscall"
	"time"

	"github.com/google/uuid"
	amqp "github.com/rabbitmq/amqp091-go"
	"github.com/username/ecommerce-rabbitmq/internal/broker"
	"github.com/username/ecommerce-rabbitmq/internal/events"
)

const inventoryQueue = "inventory.order_created"

func main() {
	rabbitURL := os.Getenv("RABBITMQ_URL")
	if rabbitURL == "" {
		rabbitURL = "amqp://admin:secret123@localhost:5672/"
	}

	conn, err := broker.DialWithRetry(rabbitURL, 15)
	if err != nil {
		log.Fatal(err)
	}
	defer conn.Close()

	ch, err := conn.Channel()
	if err != nil {
		log.Fatal(err)
	}
	defer ch.Close()

	if err := broker.DeclareRetryableQueue(ch, inventoryQueue, events.RoutingOrderCreated, 5000); err != nil {
		log.Fatal(err)
	}
	if err := ch.Qos(5, 0, false); err != nil {
		log.Fatal(err)
	}

	pub, err := broker.NewPublisher(conn)
	if err != nil {
		log.Fatal(err)
	}
	defer pub.Close()

	msgs, err := ch.Consume(inventoryQueue, "", false, false, false, false, nil)
	if err != nil {
		log.Fatal(err)
	}

	// Simulated stock & idempotency store (in production use a PostgreSQL table + transaction)
	var mu sync.Mutex
	stock := map[string]int{
		"LAPTOP-PRO-14": 10,
		"KEYBOARD-MECH": 5,
	}
	processed := map[string]bool{}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	log.Println("[Inventory Worker] ready to process events on", inventoryQueue)

	for {
		select {
		case <-ctx.Done():
			log.Println("[Inventory Worker] received shutdown signal, exiting cleanly...")
			return
		case msg, ok := <-msgs:
			if !ok {
				log.Println("[Inventory Worker] consumer channel closed")
				return
			}
			handleInventoryMessage(ctx, pub, &mu, stock, processed, msg)
		}
	}
}

func handleInventoryMessage(
	ctx context.Context,
	pub *broker.Publisher,
	mu *sync.Mutex,
	stock map[string]int,
	processed map[string]bool,
	msg amqp.Delivery,
) {
	var evt events.OrderCreatedEvent
	if err := json.Unmarshal(msg.Body, &evt); err != nil {
		log.Printf("[Inventory] malformed JSON, rejecting without requeue: %v", err)
		_ = msg.Nack(false, false)
		return
	}

	mu.Lock()
	if processed[msg.MessageId] {
		mu.Unlock()
		log.Printf("[Inventory] skip duplicate event_id=%s order=%s", msg.MessageId, evt.OrderID)
		_ = msg.Ack(false)
		return
	}

	available := stock[evt.ProductSKU]
	var routingKey string
	var result events.StockResultEvent

	if available >= evt.Quantity {
		stock[evt.ProductSKU] = available - evt.Quantity
		processed[msg.MessageId] = true
		routingKey = events.RoutingOrderStockReserved
		result = events.StockResultEvent{
			EventID: uuid.NewString(),
			OrderID: evt.OrderID,
			SKU:     evt.ProductSKU,
			Status:  "RESERVED",
		}
		log.Printf("[Inventory] stock %s remaining %d (order=%s)", evt.ProductSKU, stock[evt.ProductSKU], evt.OrderID)
	} else {
		processed[msg.MessageId] = true
		routingKey = events.RoutingOrderStockFailed
		result = events.StockResultEvent{
			EventID: uuid.NewString(),
			OrderID: evt.OrderID,
			SKU:     evt.ProductSKU,
			Status:  "OUT_OF_STOCK",
			Reason:  "insufficient stock",
		}
		log.Printf("[Inventory] stock %s depleted for order=%s", evt.ProductSKU, evt.OrderID)
	}
	mu.Unlock()

	pubCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := pub.PublishJSON(pubCtx, broker.MainExchange, routingKey, result.EventID, result); err != nil {
		log.Printf("[Inventory] failed to publish follow-up event: %v", err)
		_ = msg.Nack(false, false)
		return
	}

	_ = msg.Ack(false)
}
```

## 2. Notification Worker with TTL Retry & DLQ (`cmd/notification-worker/main.go`)

Notification Worker simulates sending an invoice email. When `evt.SimulateFail == true`, the worker fails, routes the message into the **Retry Queue (5-second delay)**, and after 3 failed retries moves it to the **Dead Letter Queue (`notification.order_created.dlq`)** annotated with error headers:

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

	amqp "github.com/rabbitmq/amqp091-go"
	"github.com/username/ecommerce-rabbitmq/internal/broker"
	"github.com/username/ecommerce-rabbitmq/internal/events"
)

const (
	notificationQueue = "notification.order_created"
	maxRetries        = 3
)

func main() {
	rabbitURL := os.Getenv("RABBITMQ_URL")
	if rabbitURL == "" {
		rabbitURL = "amqp://admin:secret123@localhost:5672/"
	}

	conn, err := broker.DialWithRetry(rabbitURL, 15)
	if err != nil {
		log.Fatal(err)
	}
	defer conn.Close()

	ch, err := conn.Channel()
	if err != nil {
		log.Fatal(err)
	}
	defer ch.Close()

	if err := broker.DeclareRetryableQueue(ch, notificationQueue, events.RoutingOrderCreated, 5000); err != nil {
		log.Fatal(err)
	}
	if err := ch.Qos(5, 0, false); err != nil {
		log.Fatal(err)
	}

	msgs, err := ch.Consume(notificationQueue, "", false, false, false, false, nil)
	if err != nil {
		log.Fatal(err)
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	log.Println("[Notification Worker] ready to send notifications from", notificationQueue)

	for {
		select {
		case <-ctx.Done():
			log.Println("[Notification Worker] shutting down cleanly...")
			return
		case msg, ok := <-msgs:
			if !ok {
				return
			}
			handleNotification(ctx, ch, msg)
		}
	}
}

func handleNotification(ctx context.Context, ch *amqp.Channel, msg amqp.Delivery) {
	var evt events.OrderCreatedEvent
	if err := json.Unmarshal(msg.Body, &evt); err != nil {
		_ = sendToDLQ(ctx, ch, msg, "invalid json: "+err.Error())
		_ = msg.Ack(false)
		return
	}

	retries := broker.RetryCount(msg.Headers)
	if err := sendOrderEmail(evt); err != nil {
		if retries >= maxRetries {
			log.Printf("[Notification] order=%s failed %dx -> moving to DLQ", evt.OrderID, retries+1)
			_ = sendToDLQ(ctx, ch, msg, err.Error())
			_ = msg.Ack(false)
			return
		}
		log.Printf("[Notification] order=%s failed (retry %d/%d), waiting 5s: %v",
			evt.OrderID, retries+1, maxRetries, err)
		_ = msg.Nack(false, false)
		return
	}

	log.Printf("[Notification] invoice email sent to %s (order=%s)", evt.CustomerEmail, evt.OrderID)
	_ = msg.Ack(false)
}

func sendOrderEmail(evt events.OrderCreatedEvent) error {
	time.Sleep(300 * time.Millisecond) // simulate SMTP latency
	if evt.SimulateFail {
		return errors.New("SMTP gateway timeout 504")
	}
	return nil
}

func sendToDLQ(ctx context.Context, ch *amqp.Channel, msg amqp.Delivery, reason string) error {
	dlqKey := notificationQueue + ".dlq"
	headers := amqp.Table{
		"x-error-reason": reason,
		"x-failed-at":    time.Now().UTC().Format(time.RFC3339),
	}
	pubCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	return ch.PublishWithContext(
		pubCtx,
		broker.DLXExchange,
		dlqKey,
		false,
		false,
		amqp.Publishing{
			DeliveryMode: amqp.Persistent,
			ContentType:  msg.ContentType,
			MessageId:    msg.MessageId,
			Headers:      headers,
			Body:         msg.Body,
		},
	)
}
```

## Official Documentation References

- [RabbitMQ Consumers Documentation](https://www.rabbitmq.com/docs/consumers)
- [Go `os/signal.NotifyContext` Documentation](https://pkg.go.dev/os/signal#NotifyContext)

## Challenges

### Challenge 1: Test the 3x Retry to DLQ Flow

Send a `POST /api/v1/orders` request with `"simulate_fail": true`, then watch the `Notification Worker` logs and the message count in `notification.order_created.dlq`.

<details>
<summary>Show solution</summary>

```bash
curl -X POST http://localhost:8080/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{
    "customer_email": "fail@example.com",
    "product_sku": "LAPTOP-PRO-14",
    "quantity": 1,
    "total_amount": 18500000,
    "simulate_fail": true
  }'
```

`Inventory Worker` still reserves stock without any interruption! Meanwhile, `Notification Worker` retries every 5 seconds up to 3 times and then moves the message into `notification.order_created.dlq` with `x-error-reason: SMTP gateway timeout 504`.

</details>

### Challenge 2: Why Shouldn't You Share One Channel for Both Consuming and Publishing?

In `Inventory Worker`, why did we create `pub, _ := broker.NewPublisher(conn)` (a separate channel) instead of reusing the consumer channel `ch` to publish `order.stock_reserved`?

<details>
<summary>Show solution</summary>

First, `*amqp.Channel` is not safe for concurrent access across goroutines. Second, separating consumer and publisher channels (and even separating TCP connections in high-throughput systems) prevents RabbitMQ publisher flow control from stalling consumer message delivery.

</details>

## Summary

- `Inventory Worker` and `Notification Worker` operate independently on the same `order.created` event.
- Failures in the email provider never disrupt checkout in `Order API` or stock reservation in `Inventory Worker`.
- Graceful shutdown with `signal.NotifyContext` guarantees in-flight messages finish and get acknowledged before the container stops.

Next: [Running the Full Stack in Docker Compose, Monitoring, and Production Best Practices](/en/blog/rabbitmq-dasar-08-docker-compose-monitoring-produksi).
