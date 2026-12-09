---
title: "Reliabilitas Pesan: Manual ACK, NACK, Prefetch (QoS), dan Publisher Confirms"
---

# Reliabilitas Pesan: Manual ACK, NACK, Prefetch (QoS), dan Publisher Confirms

Di sistem produksi, pesan yang hilang (misalnya pembayaran sukses tapi order tidak pernah diproses) adalah bug fatal. Di bagian ini kita membahas empat pilar reliabilitas RabbitMQ: **Publisher Confirms** di sisi pengirim, **Manual ACK/NACK** dan **Prefetch (QoS)** di sisi penerima, serta **Idempotency** untuk menghadapi pengiriman ganda.

## 1. Publisher Confirms (Menjamin Broker Menerima Pesan)

Secara default, `ch.PublishWithContext(...)` hanya menulis byte ke socket TCP dan langsung return `nil` tanpa menunggu kepastian bahwa RabbitMQ benar-benar sudah menyimpan pesan tersebut. Aktifkan **Publisher Confirms** agar producer menunggu konfirmasi ACK langsung dari broker:

```go
if err := ch.Confirm(false); err != nil {
	return fmt.Errorf("gagal mengaktifkan confirm mode: %w", err)
}

confirms := ch.NotifyPublish(make(chan amqp.Confirmation, 1))

err := ch.PublishWithContext(
	ctx,
	"ecommerce.events",
	"order.created",
	false,
	false,
	amqp.Publishing{
		DeliveryMode: amqp.Persistent,
		ContentType:  "application/json",
		MessageId:    uuid.NewString(),
		Timestamp:    time.Now().UTC(),
		Body:         body,
	},
)
if err != nil {
	return err
}

select {
case confirm := <-confirms:
	if !confirm.Ack {
		return errors.New("broker menolak (NACK) pesan")
	}
case <-ctx.Done():
	return ctx.Err()
}
```

Dengan Publisher Confirms, jika broker sedang kehabisan disk/memori atau koneksi putus sebelum pesan tersimpan, producer langsung mengetahui kegagalan tersebut dan bisa menangani error secara eksplisit.

## 2. Manual ACK vs NACK dan Bahaya Requeue Tak Terbatas

Selalu set `autoAck: false` saat memanggil `ch.Consume(...)`:

- **`msg.Ack(false)`**: pesan berhasil diproses; RabbitMQ boleh menghapusnya dari queue.
- **`msg.Nack(false, true)`** (`requeue = true`): kembalikan pesan ke queue. **Hati-hati:** jika penyebab gagalnya permanen (misal JSON korup), `requeue = true` akan menyebabkan **infinite loop** yang menghabiskan CPU!
- **`msg.Nack(false, false)`** (`requeue = false`): tolak pesan tanpa mengembalikan ke queue asal; pesan akan dibuang atau otomatis dialihkan ke **Dead Letter Exchange (DLX)** (kita bahas detail di bagian 05!).

## 3. Fair Dispatch dengan Prefetch (`ch.Qos`)

Tanpa `Qos`, RabbitMQ mengirim pesan secara *round-robin* membabi buta. Jika Worker 1 mendapat pesan berat (5 detik) dan Worker 2 mendapat pesan ringan (100 ms), Worker 1 akan menumpuk banyak pesan `Unacked` sementara Worker 2 menganggur.

Atur `prefetchCount` dengan:

```go
// Maksimal 10 pesan unacked per consumer dalam satu waktu
if err := ch.Qos(10, 0, false); err != nil {
	log.Fatalf("gagal set QoS: %v", err)
}
```

- Nilai `1` cocok untuk tugas berat (video encoding, generate PDF).
- Nilai `10` sampai `50` biasanya optimal untuk I/O ringan (HTTP webhook, query DB cepat) agar throughput tetap tinggi.

## 4. At-Least-Once Delivery dan Idempotency

RabbitMQ menjamin **at-least-once delivery**, bukan *exactly-once*. Jika worker selesai memotong stok di database lalu crash 1 milidetik sebelum sempat mengirim `msg.Ack(false)`, RabbitMQ akan mengirim ulang pesan tersebut ke worker lain!

Solusinya: buat consumer bersifat **idempotent** dengan memanfaatkan `msg.MessageId` unik (UUID) yang dikirim producer:

```go
func handleOrderCreated(ctx context.Context, msg amqp.Delivery) error {
	if alreadyProcessed(ctx, msg.MessageId) {
		log.Printf("skip duplicate message_id=%s", msg.MessageId)
		return nil // tetap di-ACK agar tidak dikirim ulang lagi
	}

	// Proses bisnis + catat msg.MessageId dalam transaksi database yang sama
	return processOrderAndRecordID(ctx, msg.MessageId, msg.Body)
}
```

## Referensi Dokumentasi Resmi

- [RabbitMQ Reliability Guide](https://www.rabbitmq.com/docs/reliability)
- [Consumer Acknowledgements and Publisher Confirms](https://www.rabbitmq.com/docs/confirms)
- [Consumer Prefetch (QoS)](https://www.rabbitmq.com/docs/consumer-prefetch)

## Challenge

### Challenge 1: Bandingkan `Nack(false, true)` vs `Nack(false, false)`

Kapan sebaiknya consumer memanggil `Nack(false, false)` dibanding `Nack(false, true)` saat menerima pesan dengan JSON tidak valid?

<details>
<summary>Lihat solusi</summary>

Untuk JSON tidak valid (error permanen / poison message), wajib panggil **`msg.Nack(false, false)`** agar pesan tidak kembali ke queue utama dalam loop tak terbatas, melainkan diteruskan ke Dead Letter Queue (DLQ) untuk diinspeksi developer.

</details>

### Challenge 2: Rancang Tabel `processed_messages` untuk Idempotency

Tulis query SQL PostgreSQL sederhana untuk tabel `processed_messages` yang mencegah consumer memproses `message_id` yang sama dua kali.

<details>
<summary>Lihat solusi</summary>

```sql
CREATE TABLE IF NOT EXISTS processed_messages (
    message_id VARCHAR(64) PRIMARY KEY,
    consumer_name VARCHAR(100) NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

Saat consumer memproses pesan, lakukan `INSERT INTO processed_messages ... ON CONFLICT DO NOTHING` di dalam transaksi yang sama dengan perubahan bisnis; jika `RowsAffected == 0`, artinya pesan sudah pernah diproses.

</details>

## Ringkasan

- Aktifkan **Publisher Confirms** agar producer tahu pasti pesan sudah diterima broker.
- Gunakan **Manual ACK** (`autoAck: false`) dan **`ch.Qos(prefetchCount, 0, false)`** untuk reliabilitas dan pembagian beban yang adil.
- Selalu kirim `MessageId` unik dan terapkan **idempotency** di consumer untuk mengantisipasi pengiriman ulang (*at-least-once*).

Lanjut ke [Dead Letter Exchange (DLX), Dead Letter Queue (DLQ), dan Strategi Retry dengan TTL](/blog/rabbitmq-dasar-05-dlq-retry-ttl).
