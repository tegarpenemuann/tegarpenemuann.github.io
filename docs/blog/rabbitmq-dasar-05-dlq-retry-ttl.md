---
title: "Dead Letter Exchange (DLX), Dead Letter Queue (DLQ), dan Strategi Retry dengan TTL"
---

# Dead Letter Exchange (DLX), Dead Letter Queue (DLQ), dan Strategi Retry dengan TTL

Apa yang harus dilakukan jika worker gagal mengirim email karena server SMTP sedang timeout selama 15 detik? Jika langsung `Nack(false, true)`, pesan akan diulang ribuan kali dalam 1 detik! Jika langsung dibuang, email pelanggan hilang! Di bagian ini kita membangun pola standar industri di RabbitMQ: **Delayed Retry Queue menggunakan TTL + Dead Letter Exchange (DLX) + Dead Letter Queue (DLQ)**.

## Cara Kerja DLX dan Delayed Retry

Sebuah pesan otomatis dikirim ke **Dead Letter Exchange (DLX)** ketika:

1. Consumer memanggil `msg.Nack(false, false)` atau `msg.Reject(false)`.
2. Masa hidup pesan (**TTL / Time-To-Live**) habis di dalam queue.
3. Kapasitas maksimal queue (`x-max-length`) terlampaui.

Kita memanfaatkan perilaku (1) dan (2) untuk membentuk alur retry otomatis tanpa memblokir consumer:

```text
1. Pesan masuk Main Queue (notification.order_created)
        |
   (Worker gagal sementara -> Nack(requeue=false))
        |
        v
2. DLX mengarahkan ke Retry Queue (notification.retry, TTL = 5 detik)
        |
   (Setelah 5 detik TTL habis -> dead-letter balik ke Main Exchange)
        |
        v
3. Kembali ke Main Queue (retry ke-2, ke-3)
        |
   (Jika sudah gagal >= 3 kali -> Worker publish ke DLQ lalu Ack)
        |
        v
4. Dead Letter Queue (notification.dlq) untuk investigasi / replay manual
```

## Implementasi Topologi Main + Retry + DLQ di Go

Deklarasi antrean dengan argumen `x-dead-letter-exchange` dan `x-message-ttl`:

```go
package broker

import amqp "github.com/rabbitmq/amqp091-go"

const (
	MainExchange  = "ecommerce.events"
	RetryExchange = "ecommerce.retry"
	DLXExchange   = "ecommerce.dlx"
)

func DeclareRetryableQueue(
	ch *amqp.Channel,
	queueName string,
	routingKey string,
	retryTTLms int32,
) error {
	// 1. Pastikan Main, Retry, dan DLX Exchange tersedia
	for _, ex := range []struct{ name, kind string }{
		{MainExchange, "topic"},
		{RetryExchange, "direct"},
		{DLXExchange, "direct"},
	} {
		if err := ch.ExchangeDeclare(ex.name, ex.kind, true, false, false, false, nil); err != nil {
			return err
		}
	}

	retryQueue := queueName + ".retry"
	dlqQueue := queueName + ".dlq"

	// 2. Main Queue: jika Nack(false, false), kirim ke RetryExchange
	if _, err := ch.QueueDeclare(queueName, true, false, false, false, amqp.Table{
		"x-dead-letter-exchange":    RetryExchange,
		"x-dead-letter-routing-key": retryQueue,
	}); err != nil {
		return err
	}
	if err := ch.QueueBind(queueName, routingKey, MainExchange, false, nil); err != nil {
		return err
	}

	// 3. Retry Queue: tahan selama retryTTLms, lalu kembalikan ke MainExchange
	if _, err := ch.QueueDeclare(retryQueue, true, false, false, false, amqp.Table{
		"x-message-ttl":             retryTTLms,
		"x-dead-letter-exchange":    MainExchange,
		"x-dead-letter-routing-key": routingKey,
	}); err != nil {
		return err
	}
	if err := ch.QueueBind(retryQueue, retryQueue, RetryExchange, false, nil); err != nil {
		return err
	}

	// 4. Dead Letter Queue (parkiran akhir pesan gagal permanen)
	if _, err := ch.QueueDeclare(dlqQueue, true, false, false, false, nil); err != nil {
		return err
	}
	return ch.QueueBind(dlqQueue, dlqQueue, DLXExchange, false, nil)
}
```

## Menghitung Jumlah Retry dari Header `x-death`

Setiap kali RabbitMQ memindahkan pesan lewat DLX, broker otomatis menambahkan informasi riwayat ke header **`x-death`**. Kita cukup membaca angka `count` untuk membatasi retry maksimal (misal 3 kali):

```go
func RetryCount(headers amqp.Table) int64 {
	if headers == nil {
		return 0
	}
	deaths, ok := headers["x-death"].([]any)
	if !ok || len(deaths) == 0 {
		return 0
	}
	first, ok := deaths[0].(amqp.Table)
	if !ok {
		return 0
	}
	switch v := first["count"].(type) {
	case int64:
		return v
	case int32:
		return int64(v)
	case int:
		return int64(v)
	default:
		return 0
	}
}
```

Di dalam consumer:

```go
if err := processMessage(msg); err != nil {
	retries := broker.RetryCount(msg.Headers)
	if retries >= 3 {
		// Kirim ke DLQ permanen agar tidak mengulang selamanya
		_ = publishToDLQ(ctx, ch, queueName+".dlq", msg, err.Error())
		_ = msg.Ack(false)
		return
	}
	// Masuk ke Retry Queue dengan delay TTL
	_ = msg.Nack(false, false)
	return
}
_ = msg.Ack(false)
```

## Referensi Dokumentasi Resmi

- [RabbitMQ Dead Letter Exchanges (DLX)](https://www.rabbitmq.com/docs/dlx)
- [RabbitMQ Time-To-Live (TTL)](https://www.rabbitmq.com/docs/ttl)

## Challenge

### Challenge 1: Inspeksi Header `x-death` di Management UI

Bayangkan sebuah pesan gagal 2 kali di `notification.order_created` lalu masuk ke `notification.order_created.retry`. Berapa nilai `count` di `x-death` saat pesan kembali ketiga kalinya ke worker?

<details>
<summary>Lihat solusi</summary>

Nilainya adalah `2` (karena pesan sudah 2 kali di-dead-letter dari `notification.order_created`). Jika percobaan ke-3 gagal lagi, ia akan di-dead-letter ke-3 kalinya (`count == 3`), dan pada percobaan berikutnya kondisi `retries >= 3` terpenuhi sehingga pesan dipindahkan ke DLQ.

</details>

### Challenge 2: Kenapa Tidak Boleh Mengubah Argumen Queue yang Sudah Ada?

Apa yang terjadi jika kamu sudah mendeklarasikan queue `email.jobs` tanpa `x-dead-letter-exchange`, lalu mengubah kode untuk menambahkan `x-dead-letter-exchange` tanpa menghapus queue lama?

<details>
<summary>Lihat solusi</summary>

RabbitMQ akan mengembalikan error `PRECONDITION_FAILED - inequivalent arg 'x-dead-letter-exchange' for queue 'email.jobs'` karena argumen queue bersifat immutable. Di development, hapus queue lama via Management UI atau `rabbitmqctl` lalu jalankan ulang; di produksi, gunakan **RabbitMQ Policy** agar DLX/TTL bisa diubah tanpa menghapus queue.

</details>

## Ringkasan

- DLX + Retry Queue dengan `x-message-ttl` memungkinkan delayed retry otomatis tanpa menahan worker dengan `time.Sleep`.
- Header `x-death` melacak berapa kali pesan sudah gagal sehingga kita bisa membatasinya (misal maks 3 retry) sebelum memindahkannya ke **Dead Letter Queue (DLQ)**.
- Pesan di DLQ bisa diinspeksi, diperbaiki bug-nya, lalu di-replay kembali ke Main Exchange.

Lanjut ke [Studi Kasus Nyata (Bagian 1): Arsitektur Sistem Order E-Commerce dan Order API Producer](/blog/rabbitmq-dasar-06-studi-kasus-arsitektur-producer).
