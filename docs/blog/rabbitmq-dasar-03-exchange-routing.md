---
title: "Exchange, Binding, dan Routing Key: Direct, Fanout, Topic, dan Headers"
---

# Exchange, Binding, dan Routing Key: Direct, Fanout, Topic, dan Headers

Di RabbitMQ, Producer **tidak pernah mengirim pesan langsung ke Queue** (pada bagian 02 tadi, `""` sebenarnya adalah *default direct exchange*). Memahami 4 tipe **Exchange** adalah kunci membangun arsitektur event-driven di mana satu event bisnis (seperti `order.created`) bisa memicu banyak layanan sekaligus secara independen.

## Perbandingan 4 Tipe Exchange

| Tipe Exchange | Cara Routing | Contoh Kasus Nyata |
|---|---|---|
| **Direct** | Mencocokkan `routing key` secara persis (`exact match`) | Task spesifik seperti `pdf.generate` atau `email.otp` |
| **Fanout** | Mengirim salinan pesan ke **semua** queue yang terikat (mengabaikan routing key) | Broadcast cache invalidation, live feed, atau audit log global |
| **Topic** | Mencocokkan pola `routing key` berbasis titik dengan wildcard `*` dan `#` | Event domain microservices (`order.created`, `order.paid`, `payment.failed`) |
| **Headers** | Mencocokkan atribut di `amqp.Table` header (`x-match: all/any`) | Routing kompleks berdasarkan metadata non-string seperti versi/region |

## Cara Kerja Wildcard pada Topic Exchange

Pada **Topic Exchange**, routing key dipisahkan dengan titik (misalnya `<domain>.<event>.<detail>`):

- `*` (bintang) cocok dengan **tepat satu kata**.
- `#` (pagar) cocok dengan **nol atau lebih kata**.

Contoh pola binding pada exchange `ecommerce.events`:

- Queue `inventory.events` diikat dengan `order.created` -> hanya menerima event pembuatan order.
- Queue `notification.events` diikat dengan `order.*` -> menerima `order.created`, `order.paid`, `order.cancelled`.
- Queue `audit.all` diikat dengan `#` -> merekam **seluruh** event dari domain apa pun untuk audit trail.

```text
                       +---> [ binding: order.created ] ---> Queue: inventory.events
Producer               |
(key: order.created) --+---> [ binding: order.* ]       ---> Queue: notification.events
  -> Topic Exchange    |
  (ecommerce.events)   +---> [ binding: # ]             ---> Queue: audit.all
```

Satu pesan yang dikirim Producer otomatis disalin oleh RabbitMQ ke tiga queue berbeda, sehingga tiap service bisa memproses dan melakukan scaling sendiri-sendiri!

## Implementasi Topic Exchange di Go

Deklarasi Topic Exchange, Queue, dan Binding:

```go
// 1. Deklarasi Topic Exchange yang durable
err := ch.ExchangeDeclare(
	"ecommerce.events", // nama exchange
	"topic",            // tipe: direct | fanout | topic | headers
	true,               // durable
	false,              // autoDelete
	false,              // internal
	false,              // noWait
	nil,
)
if err != nil {
	log.Fatalf("gagal declare exchange: %v", err)
}

// 2. Deklarasi queue milik service notifikasi
q, err := ch.QueueDeclare("notification.events", true, false, false, false, nil)
if err != nil {
	log.Fatalf("gagal declare queue: %v", err)
}

// 3. Ikat queue ke exchange dengan pattern routing key
err = ch.QueueBind(
	q.Name,             // nama queue
	"order.*",          // binding key pattern
	"ecommerce.events", // nama exchange
	false,
	nil,
)
if err != nil {
	log.Fatalf("gagal bind queue: %v", err)
}
```

Dan saat Producer mem-publish event:

```go
err = ch.PublishWithContext(
	ctx,
	"ecommerce.events", // exchange
	"order.created",    // routing key
	false,
	false,
	amqp.Publishing{
		DeliveryMode: amqp.Persistent,
		ContentType:  "application/json",
		Body:         payloadBytes,
	},
)
```

## Referensi Dokumentasi Resmi

- [RabbitMQ Tutorial: Publish/Subscribe (Fanout)](https://www.rabbitmq.com/tutorials/tutorial-three-go)
- [RabbitMQ Tutorial: Routing (Direct)](https://www.rabbitmq.com/tutorials/tutorial-four-go)
- [RabbitMQ Tutorial: Topics (Topic Exchange)](https://www.rabbitmq.com/tutorials/tutorial-five-go)

## Challenge

### Challenge 1: Prediksi Routing Key Topic Exchange

Jika sebuah Topic Exchange memiliki binding berikut:
- Queue A: `order.*`
- Queue B: `*.failed`
- Queue C: `order.#`

Ke queue mana saja pesan dengan routing key `order.payment.failed` dan `order.failed` akan dikirim?

<details>
<summary>Lihat solusi</summary>

- **`order.payment.failed`** (3 kata):
  - Queue A (`order.*`): tidak cocok (hanya 2 kata).
  - Queue B (`*.failed`): tidak cocok (hanya 2 kata).
  - Queue C (`order.#`): **cocok** (`#` mencakup `payment.failed`).
- **`order.failed`** (2 kata):
  - Queue A (`order.*`): **cocok**.
  - Queue B (`*.failed`): **cocok**.
  - Queue C (`order.#`): **cocok**.

</details>

### Challenge 2: Tambah Audit Queue yang Merekam Semua Event

Tambahkan deklarasi queue `audit.all` yang terikat ke `ecommerce.events` dengan binding key `#`.

<details>
<summary>Lihat solusi</summary>

```go
auditQ, err := ch.QueueDeclare("audit.all", true, false, false, false, nil)
if err != nil {
	return err
}
if err := ch.QueueBind(auditQ.Name, "#", "ecommerce.events", false, nil); err != nil {
	return err
}
```

</details>

## Ringkasan

- Exchange memisahkan producer dari queue tujuan sehingga topologi bisa berkembang tanpa mengubah kode producer.
- **Topic Exchange** adalah pilihan paling fleksibel untuk arsitektur event-driven memakai pola `<domain>.<event>` dengan wildcard `*` dan `#`.
- Satu event bisnis bisa diterima oleh beberapa queue independen sekaligus (misalnya Inventory, Notification, dan Audit).

Lanjut ke [Reliabilitas Pesan: Manual ACK, NACK, Prefetch (QoS), dan Publisher Confirms](/blog/rabbitmq-dasar-04-ack-qos-reliability).
