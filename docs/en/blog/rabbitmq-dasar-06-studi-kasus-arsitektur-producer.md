---
title: "Real-World Case Study (Part 1): E-Commerce Order System Architecture and Order API Producer"
---

# Real-World Case Study (Part 1): E-Commerce Order System Architecture and Order API Producer

Now we build a **real-world event-driven e-commerce order processing system** that brings together every concept from parts 01 through 05: a fast **Order API** (Go + Gin) that responds immediately to checkout requests, while stock reservation and invoice email delivery run asynchronously in two independent workers connected through RabbitMQ.

## Case Study System Architecture

```text
Client (POST /api/v1/orders)
        |
        v
[ Order API (Gin) ]  ---> Save order (status: PENDING) -> Return 202 Accepted (~5ms)
        |
        | Publish event "order.created" (Publisher Confirm + UUID MessageId)
        v
[ Topic Exchange: ecommerce.events ]
        |
        +---> [ Queue: inventory.order_created ]    ---> [ Inventory Worker (2 replicas) ]
        |                                                  - Check idempotency
        |                                                  - Reserve product stock
        |                                                  - Publish "order.stock_reserved"
        |
        +---> [ Queue: notification.order_created ] ---> [ Notification Worker ]
                    |                                      - Send confirmation email
                    +-- failed -> [ Retry Queue (TTL 5s) ]
                    +-- >= 3x  -> [ DLQ: notification.order_created.dlq ]
```

Why is this architecture widely used in production?

- User checkout stays fast (`202 Accepted`) even when an external SMTP server is slow or unavailable.
- Adding new downstream capabilities later (such as an **Analytics Worker** or **Loyalty Points Worker**) only requires binding a new queue to `order.created`, without touching the `Order API` code!
- `Inventory Worker` can scale to 2 or 5 replicas independently of `Notification Worker`.

## Case Study Project Structure

```text
ecommerce-rabbitmq/
├── cmd/
│   ├── order-api/main.go
│   ├── inventory-worker/main.go
│   └── notification-worker/main.go
├── internal/
│   ├── broker/
│   │   ├── connection.go     # Dial helper with retry during Docker startup
│   │   ├── topology.go       # Exchange, main/retry/DLQ queue declarations
│   │   └── publisher.go      # JSON publisher with Publisher Confirms
│   └── events/
│       └── order_events.go   # Shared event payload contracts across services
├── Dockerfile
├── docker-compose.yml
└── go.mod
```

Initialize the project:

```bash
mkdir ecommerce-rabbitmq
cd ecommerce-rabbitmq
go mod init github.com/username/ecommerce-rabbitmq
go get github.com/gin-gonic/gin
go get github.com/rabbitmq/amqp091-go
go get github.com/google/uuid
```

## Event Contracts (`internal/events/order_events.go`)

```go
package events

import "time"

const (
	RoutingOrderCreated       = "order.created"
	RoutingOrderStockReserved = "order.stock_reserved"
	RoutingOrderStockFailed   = "order.stock_failed"
)

type OrderCreatedEvent struct {
	EventID       string    `json:"event_id"`
	OrderID       string    `json:"order_id"`
	CustomerEmail string    `json:"customer_email"`
	ProductSKU    string    `json:"product_sku"`
	Quantity      int       `json:"quantity"`
	TotalAmount   int64     `json:"total_amount"`
	SimulateFail  bool      `json:"simulate_fail,omitempty"` // used to test retry & DLQ
	CreatedAt     time.Time `json:"created_at"`
}

type StockResultEvent struct {
	EventID string `json:"event_id"`
	OrderID string `json:"order_id"`
	SKU     string `json:"sku"`
	Status  string `json:"status"`
	Reason  string `json:"reason,omitempty"`
}
```

## Retryable Connection and Confirmed Publisher (`internal/broker/`)

`internal/broker/connection.go` ensures Go services wait gracefully if the RabbitMQ container is still finishing startup:

```go
package broker

import (
	"fmt"
	"log"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
)

func DialWithRetry(url string, maxAttempts int) (*amqp.Connection, error) {
	var conn *amqp.Connection
	var err error
	for i := 1; i <= maxAttempts; i++ {
		conn, err = amqp.Dial(url)
		if err == nil {
			return conn, nil
		}
		log.Printf("[Broker] connect attempt %d/%d failed: %v", i, maxAttempts, err)
		time.Sleep(2 * time.Second)
	}
	return nil, fmt.Errorf("failed to connect to RabbitMQ after %d attempts: %w", maxAttempts, err)
}
```

`internal/broker/publisher.go` uses a `sync.Mutex` so a single publisher channel is safe across concurrent Gin HTTP handlers while enforcing **Publisher Confirms**:

```go
package broker

import (
	"context"
	"encoding/json"
	"errors"
	"sync"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
)

type Publisher struct {
	mu       sync.Mutex
	ch       *amqp.Channel
	confirms <-chan amqp.Confirmation
}

func NewPublisher(conn *amqp.Connection) (*Publisher, error) {
	ch, err := conn.Channel()
	if err != nil {
		return nil, err
	}
	if err := ch.Confirm(false); err != nil {
		_ = ch.Close()
		return nil, err
	}
	confirms := ch.NotifyPublish(make(chan amqp.Confirmation, 16))
	return &Publisher{ch: ch, confirms: confirms}, nil
}

func (p *Publisher) PublishJSON(
	ctx context.Context,
	exchange string,
	routingKey string,
	messageID string,
	payload any,
) error {
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}

	p.mu.Lock()
	defer p.mu.Unlock()

	err = p.ch.PublishWithContext(
		ctx,
		exchange,
		routingKey,
		false,
		false,
		amqp.Publishing{
			DeliveryMode: amqp.Persistent,
			ContentType:  "application/json",
			MessageId:    messageID,
			Timestamp:    time.Now().UTC(),
			Body:         body,
		},
	)
	if err != nil {
		return err
	}

	select {
	case confirm, ok := <-p.confirms:
		if !ok || !confirm.Ack {
			return errors.New("broker failed to confirm message")
		}
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func (p *Publisher) Close() error {
	return p.ch.Close()
}
```

## Order API Producer (`cmd/order-api/main.go`)

```go
package main

import (
	"log"
	"net/http"
	"os"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/username/ecommerce-rabbitmq/internal/broker"
	"github.com/username/ecommerce-rabbitmq/internal/events"
)

type createOrderRequest struct {
	CustomerEmail string `json:"customer_email" binding:"required,email"`
	ProductSKU    string `json:"product_sku" binding:"required"`
	Quantity      int    `json:"quantity" binding:"required,min=1"`
	TotalAmount   int64  `json:"total_amount" binding:"required,min=1"`
	SimulateFail  bool   `json:"simulate_fail"`
}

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

	setupCh, err := conn.Channel()
	if err != nil {
		log.Fatal(err)
	}
	if err := broker.DeclareRetryableQueue(setupCh, "inventory.order_created", events.RoutingOrderCreated, 5000); err != nil {
		log.Fatal(err)
	}
	if err := broker.DeclareRetryableQueue(setupCh, "notification.order_created", events.RoutingOrderCreated, 5000); err != nil {
		log.Fatal(err)
	}
	_ = setupCh.Close()

	pub, err := broker.NewPublisher(conn)
	if err != nil {
		log.Fatal(err)
	}
	defer pub.Close()

	r := gin.Default()
	r.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})

	r.POST("/api/v1/orders", func(c *gin.Context) {
		var req createOrderRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		orderID := "ORD-" + uuid.NewString()[:8]
		eventID := uuid.NewString()
		evt := events.OrderCreatedEvent{
			EventID:       eventID,
			OrderID:       orderID,
			CustomerEmail: req.CustomerEmail,
			ProductSKU:    req.ProductSKU,
			Quantity:      req.Quantity,
			TotalAmount:   req.TotalAmount,
			SimulateFail:  req.SimulateFail,
			CreatedAt:     time.Now().UTC(),
		}

		if err := pub.PublishJSON(
			c.Request.Context(),
			broker.MainExchange,
			events.RoutingOrderCreated,
			eventID,
			evt,
		); err != nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"error": "failed to publish order event"})
			return
		}

		c.JSON(http.StatusAccepted, gin.H{
			"message":  "order accepted and being processed asynchronously",
			"order_id": orderID,
			"event_id": eventID,
			"status":   "PENDING",
		})
	})

	log.Println("[Order API] listening on :8080")
	log.Fatal(r.Run(":8080"))
}
```

## Official Documentation References

- [Gin Web Framework Documentation](https://gin-gonic.com/docs/)
- [RabbitMQ Publisher Confirms](https://www.rabbitmq.com/docs/confirms#publisher-confirms)

## Challenges

### Challenge 1: Submit Your First Order via `curl`

Start `Order API`, send a `POST /api/v1/orders` request, and verify in the RabbitMQ Management UI that the event lands in **both** `inventory.order_created` and `notification.order_created` at the same time!

<details>
<summary>Show solution</summary>

```bash
curl -X POST http://localhost:8080/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{
    "customer_email": "buyer@example.com",
    "product_sku": "LAPTOP-PRO-14",
    "quantity": 1,
    "total_amount": 18500000
  }'
```

Then inspect queues:

```bash
docker exec -it learn_rabbitmq rabbitmqctl list_queues name messages_ready
```

Both `inventory.order_created` and `notification.order_created` now hold `1` ready message each.

</details>

### Challenge 2: Why Return HTTP `202 Accepted` Instead of `200 OK`?

Explain the meaning of HTTP status `202 Accepted` in an event-driven architecture.

<details>
<summary>Show solution</summary>

`202 Accepted` indicates that the request is valid and has been accepted by the system, while downstream processing (stock reservation and invoice email delivery) runs asynchronously in the background.

</details>

## Summary

- `Order API` focuses strictly on validating checkout requests, publishing `order.created` with `Publisher Confirms`, and responding immediately with `202 Accepted`.
- One `order.created` event fans out automatically into both `inventory.order_created` and `notification.order_created` through the `ecommerce.events` Topic Exchange.
- `Publisher` guards its `*amqp.Channel` with `sync.Mutex` so concurrent Gin HTTP requests can publish safely.

Next: [Real-World Case Study (Part 2): Inventory Worker, Email Notification Worker, Idempotency, and DLQ](/en/blog/rabbitmq-dasar-07-studi-kasus-workers-dlq).
