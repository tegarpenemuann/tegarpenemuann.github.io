---
title: "Studi Kasus Nyata (Bagian 1): Arsitektur Sistem Order E-Commerce dan Order API Producer"
---

# Studi Kasus Nyata (Bagian 1): Arsitektur Sistem Order E-Commerce dan Order API Producer

Sekarang kita membangun **studi kasus nyata sistem pemrosesan order e-commerce berbasis event** yang menyatukan seluruh konsep dari bagian 01 sampai 05: satu **Order API** (Go + Gin) yang sangat cepat membalas checkout user, sementara pekerjaan reservasi stok dan pengiriman email invoice dikerjakan secara asinkron oleh dua worker independen lewat RabbitMQ.

## Arsitektur Sistem Studi Kasus

```text
Client (POST /api/v1/orders)
        |
        v
[ Order API (Gin) ]  ---> Simpan order (status: PENDING) -> Balas 202 Accepted (~5ms)
        |
        | Publish event "order.created" (Publisher Confirm + UUID MessageId)
        v
[ Topic Exchange: ecommerce.events ]
        |
        +---> [ Queue: inventory.order_created ]    ---> [ Inventory Worker (2 replika) ]
        |                                                  - Cek idempotency
        |                                                  - Reservasi stok produk
        |                                                  - Publish "order.stock_reserved"
        |
        +---> [ Queue: notification.order_created ] ---> [ Notification Worker ]
                    |                                      - Kirim email konfirmasi
                    +-- gagal -> [ Retry Queue (TTL 5s) ]
                    +-- >= 3x -> [ DLQ: notification.order_created.dlq ]
```

Kenapa arsitektur ini nyata dan dipakai luas di industri?

- Checkout user tetap cepat (`202 Accepted`) bahkan saat server email SMTP lambat atau down.
- Menambah fitur baru di masa depan (misalnya **Analytics Worker** atau **Loyalty Points Worker**) cukup menambahkan queue baru yang bind ke `order.created`, tanpa menyentuh kode `Order API`!
- `Inventory Worker` bisa di-scale menjadi 2 atau 5 replika secara terpisah dari `Notification Worker`.

## Struktur Proyek Studi Kasus

```text
ecommerce-rabbitmq/
├── cmd/
│   ├── order-api/main.go
│   ├── inventory-worker/main.go
│   └── notification-worker/main.go
├── internal/
│   ├── broker/
│   │   ├── connection.go     # Helper dial dengan retry saat startup Docker
│   │   ├── topology.go       # Deklarasi exchange, main/retry/DLQ queue
│   │   └── publisher.go      # Publish JSON dengan Publisher Confirm
│   └── events/
│       └── order_events.go   # Kontrak payload event antar service
├── Dockerfile
├── docker-compose.yml
└── go.mod
```

Inisialisasi proyek:

```bash
mkdir ecommerce-rabbitmq
cd ecommerce-rabbitmq
go mod init github.com/username/ecommerce-rabbitmq
go get github.com/gin-gonic/gin
go get github.com/rabbitmq/amqp091-go
go get github.com/google/uuid
```

## Kontrak Event (`internal/events/order_events.go`)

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
	SimulateFail  bool      `json:"simulate_fail,omitempty"` // untuk uji coba retry & DLQ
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

## Koneksi Retry dan Publisher dengan Confirms (`internal/broker/`)

`internal/broker/connection.go` memastikan service Go menunggu dengan sabar bila container RabbitMQ masih booting beberapa detik:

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
		log.Printf("[Broker] percobaan konek %d/%d gagal: %v", i, maxAttempts, err)
		time.Sleep(2 * time.Second)
	}
	return nil, fmt.Errorf("gagal konek RabbitMQ setelah %d percobaan: %w", maxAttempts, err)
}
```

`internal/broker/publisher.go` menggunakan `sync.Mutex` agar satu channel publisher aman dipakai bersamaan oleh banyak goroutine handler Gin sekaligus memakai **Publisher Confirms**:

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
			return errors.New("broker gagal mengonfirmasi pesan")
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
			c.JSON(http.StatusServiceUnavailable, gin.H{"error": "gagal mengirim event order"})
			return
		}

		c.JSON(http.StatusAccepted, gin.H{
			"message":  "order diterima dan sedang diproses asinkron",
			"order_id": orderID,
			"event_id": eventID,
			"status":   "PENDING",
		})
	})

	log.Println("[Order API] berjalan di :8080")
	log.Fatal(r.Run(":8080"))
}
```

## Referensi Dokumentasi Resmi

- [Dokumentasi Resmi Gin Web Framework](https://gin-gonic.com/docs/)
- [RabbitMQ Publisher Confirms](https://www.rabbitmq.com/docs/confirms#publisher-confirms)

## Challenge

### Challenge 1: Uji Kirim Order Pertama Lewat `curl`

Jalankan `Order API`, kirim satu request `POST /api/v1/orders`, lalu cek di RabbitMQ Management UI bahwa pesan muncul di **kedua** queue (`inventory.order_created` dan `notification.order_created`) sekaligus!

<details>
<summary>Lihat solusi</summary>

```bash
curl -X POST http://localhost:8080/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{
    "customer_email": "pembeli@example.com",
    "product_sku": "LAPTOP-PRO-14",
    "quantity": 1,
    "total_amount": 18500000
  }'
```

Lalu cek queue:

```bash
docker exec -it learn_rabbitmq rabbitmqctl list_queues name messages_ready
```

Baik `inventory.order_created` maupun `notification.order_created` masing-masing memiliki `1` pesan siap konsumsi.

</details>

### Challenge 2: Kenapa HTTP Response Memakai `202 Accepted` Bukan `200 OK`?

Jelaskan makna status HTTP `202 Accepted` pada arsitektur event-driven.

<details>
<summary>Lihat solusi</summary>

`202 Accepted` menandakan bahwa request sudah valid dan diterima oleh sistem, tetapi pemrosesan lanjutan (reservasi stok dan pengiriman email invoice) berjalan secara asinkron di background.

</details>

## Ringkasan

- `Order API` hanya fokus memvalidasi checkout dan menerbitkan event `order.created` dengan `Publisher Confirms`, lalu langsung membalas `202 Accepted`.
- Satu event `order.created` otomatis bercabang ke queue `inventory.order_created` dan `notification.order_created` lewat Topic Exchange `ecommerce.events`.
- `Publisher` melindungi `*amqp.Channel` dengan `sync.Mutex` agar aman dipakai oleh request HTTP paralel di Gin.

Lanjut ke [Studi Kasus Nyata (Bagian 2): Inventory Worker, Email Notification Worker, Idempotency, dan DLQ](/blog/rabbitmq-dasar-07-studi-kasus-workers-dlq).
