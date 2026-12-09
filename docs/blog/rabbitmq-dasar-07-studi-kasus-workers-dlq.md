---
title: "Studi Kasus Nyata (Bagian 2): Inventory Worker, Email Notification Worker, Idempotency, dan DLQ"
---

# Studi Kasus Nyata (Bagian 2): Inventory Worker, Email Notification Worker, Idempotency, dan DLQ

Di bagian ini kita membangun dua worker independen yang mengonsumsi event `order.created` dari `Order API`: **Inventory Worker** (dengan pengecekan idempotency dan publikasi event lanjutan `order.stock_reserved`) serta **Notification Worker** (dengan simulasi kegagalan SMTP, delayed retry TTL 5 detik, dan pemindahan ke **DLQ** setelah 3 kali gagal). Keduanya dilengkapi **graceful shutdown** agar pesan yang sedang dikerjakan selalu selesai di-ACK sebelum proses berhenti.

## 1. Inventory Worker (`cmd/inventory-worker/main.go`)

Inventory Worker memvalidasi stok produk, memastikan pesan yang sama (`msg.MessageId`) tidak memotong stok dua kali (**idempotency**), lalu mem-publish event hasil (`order.stock_reserved` atau `order.stock_failed`) kembali ke `ecommerce.events`:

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

	// Simulasi stok & idempotency store (di produksi pakai tabel PostgreSQL + transaksi)
	var mu sync.Mutex
	stock := map[string]int{
		"LAPTOP-PRO-14": 10,
		"KEYBOARD-MECH": 5,
	}
	processed := map[string]bool{}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	log.Println("[Inventory Worker] siap memproses event di", inventoryQueue)

	for {
		select {
		case <-ctx.Done():
			log.Println("[Inventory Worker] menerima sinyal berhenti, menutup dengan rapi...")
			return
		case msg, ok := <-msgs:
			if !ok {
				log.Println("[Inventory Worker] channel consumer tertutup")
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
		log.Printf("[Inventory] JSON korup, tolak tanpa requeue: %v", err)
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
		log.Printf("[Inventory] stok %s tersisa %d (order=%s)", evt.ProductSKU, stock[evt.ProductSKU], evt.OrderID)
	} else {
		processed[msg.MessageId] = true
		routingKey = events.RoutingOrderStockFailed
		result = events.StockResultEvent{
			EventID: uuid.NewString(),
			OrderID: evt.OrderID,
			SKU:     evt.ProductSKU,
			Status:  "OUT_OF_STOCK",
			Reason:  "stok tidak mencukupi",
		}
		log.Printf("[Inventory] stok %s habis untuk order=%s", evt.ProductSKU, evt.OrderID)
	}
	mu.Unlock()

	pubCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := pub.PublishJSON(pubCtx, broker.MainExchange, routingKey, result.EventID, result); err != nil {
		log.Printf("[Inventory] gagal publish event lanjutan: %v", err)
		_ = msg.Nack(false, false)
		return
	}

	_ = msg.Ack(false)
}
```

## 2. Notification Worker dengan Retry TTL & DLQ (`cmd/notification-worker/main.go`)

Notification Worker mensimulasikan pengiriman email invoice. Jika `evt.SimulateFail == true`, worker akan gagal, mengembalikan pesan ke **Retry Queue (delay 5 detik)**, dan setelah gagal 3 kali otomatis memindahkan pesan ke **Dead Letter Queue (`notification.order_created.dlq`)** lengkap dengan header alasan kegagalan:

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

	log.Println("[Notification Worker] siap mengirim notifikasi dari", notificationQueue)

	for {
		select {
		case <-ctx.Done():
			log.Println("[Notification Worker] berhenti dengan rapi...")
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
		_ = sendToDLQ(ctx, ch, msg, "json tidak valid: "+err.Error())
		_ = msg.Ack(false)
		return
	}

	retries := broker.RetryCount(msg.Headers)
	if err := sendOrderEmail(evt); err != nil {
		if retries >= maxRetries {
			log.Printf("[Notification] order=%s gagal %dx -> pindah ke DLQ", evt.OrderID, retries+1)
			_ = sendToDLQ(ctx, ch, msg, err.Error())
			_ = msg.Ack(false)
			return
		}
		log.Printf("[Notification] order=%s gagal (retry %d/%d), tunggu 5 detik: %v",
			evt.OrderID, retries+1, maxRetries, err)
		_ = msg.Nack(false, false)
		return
	}

	log.Printf("[Notification] email invoice terkirim ke %s (order=%s)", evt.CustomerEmail, evt.OrderID)
	_ = msg.Ack(false)
}

func sendOrderEmail(evt events.OrderCreatedEvent) error {
	time.Sleep(300 * time.Millisecond) // simulasi latensi SMTP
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

## Referensi Dokumentasi Resmi

- [RabbitMQ Consumers Documentation](https://www.rabbitmq.com/docs/consumers)
- [Dokumentasi Go `os/signal.NotifyContext`](https://pkg.go.dev/os/signal#NotifyContext)

## Challenge

### Challenge 1: Uji Skenario Retry 3x hingga Masuk DLQ

Kirim request `POST /api/v1/orders` dengan `"simulate_fail": true`, lalu pantau log `Notification Worker` dan jumlah pesan di `notification.order_created.dlq`.

<details>
<summary>Lihat solusi</summary>

```bash
curl -X POST http://localhost:8080/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{
    "customer_email": "gagal@example.com",
    "product_sku": "LAPTOP-PRO-14",
    "quantity": 1,
    "total_amount": 18500000,
    "simulate_fail": true
  }'
```

`Inventory Worker` tetap sukses memotong stok tanpa terganggu! Sementara `Notification Worker` akan mencoba ulang setiap 5 detik sebanyak 3 kali, lalu memindahkan pesan ke `notification.order_created.dlq` dengan header `x-error-reason: SMTP gateway timeout 504`.

</details>

### Challenge 2: Kenapa Tidak Boleh Menggunakan Channel yang Sama untuk Consume dan Publish Bersamaan?

Di `Inventory Worker`, mengapa kita membuat `pub, _ := broker.NewPublisher(conn)` (channel baru) alih-alih memakai channel consumer `ch` untuk mem-publish `order.stock_reserved`?

<details>
<summary>Lihat solusi</summary>

Pertama, `*amqp.Channel` tidak aman dipakai paralel antar goroutine. Kedua, memisahkan channel consumer dan channel publisher (bahkan memisahkan koneksi TCP di sistem high-throughput) mencegah mekanisme *flow control* RabbitMQ pada publisher ikut menahan delivery pesan ke consumer.

</details>

## Ringkasan

- `Inventory Worker` dan `Notification Worker` bekerja secara independen pada event `order.created` yang sama.
- Kegagalan di layanan email tidak pernah mengganggu pemesanan di `Order API` maupun reservasi stok di `Inventory Worker`.
- Graceful shutdown memakai `signal.NotifyContext` menjamin pesan yang sedang dikerjakan selesai di-ACK sebelum container dimatikan.

Lanjut ke [Menjalankan Full Stack di Docker Compose, Monitoring, dan Best Practices Produksi](/blog/rabbitmq-dasar-08-docker-compose-monitoring-produksi).
