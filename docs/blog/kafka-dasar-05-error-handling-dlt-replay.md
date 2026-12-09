---
title: "Error Handling, Dead Letter Topic (DLT), Retry Topic, dan Event Replay"
---

# Error Handling, Dead Letter Topic (DLT), Retry Topic, dan Event Replay

Di Kafka, sebuah consumer membaca partition secara berurutan dari offset `0, 1, 2, ...`. Jika pesan di offset `50` korup (*poison pill*) dan consumer terus gagal tanpa meng-commit offset `50`, seluruh jutaan pesan di belakangnya (`51, 52, ...`) akan ikut **macet total**! Di bagian ini kita mempelajari pola **Retry + Dead Letter Topic (DLT)** serta kekuatan utama Kafka yang membedakannya dari broker lain: **Event Replay**.

## 1. Masalah Poison Pill dan Pola Dead Letter Topic (DLT)

Saat consumer menemui error pada satu pesan, klasifikasikan dulu jenis errornya:

- **Error Sementara (Transient Error)**: database timeout, network blip -> lakukan retry beberapa kali dengan jeda backoff (misal 3x percobaan atau kirim ke **Retry Topic**).
- **Error Permanen (Poison Pill)**: JSON korup, skema tidak valid, bisnis rule ditolak -> **jangan pernah memblokir partition!** Segera kirim pesan ke **Dead Letter Topic (`payments.transactions.dlt`)** lengkap dengan header error, lalu **commit offset** pesan asli agar antrean partition terus melaju!

```text
[ Topic: payments.transactions ]
          |
          v
    [ Consumer ] --(sukses)--> Commit Offset
          |
     (gagal 3x / poison pill)
          |
          v
  Publish ke [ payments.transactions.dlt ] (sertakan header error, topic, partition, offset)
          |
          v
    Commit Offset pesan asli (partition tidak macet!)
```

## 2. Helper Dead Letter Topic di Go

```go
package broker

import (
	"context"
	"strconv"
	"time"

	"github.com/segmentio/kafka-go"
)

func SendToDLT(
	ctx context.Context,
	dltWriter *kafka.Writer,
	original kafka.Message,
	reason string,
) error {
	headers := append([]kafka.Header{}, original.Headers...)
	headers = append(headers,
		kafka.Header{Key: "x-original-topic", Value: []byte(original.Topic)},
		kafka.Header{Key: "x-original-partition", Value: []byte(strconv.Itoa(original.Partition))},
		kafka.Header{Key: "x-original-offset", Value: []byte(strconv.FormatInt(original.Offset, 10))},
		kafka.Header{Key: "x-error-reason", Value: []byte(reason)},
		kafka.Header{Key: "x-failed-at", Value: []byte(time.Now().UTC().Format(time.RFC3339))},
	)

	return dltWriter.WriteMessages(ctx, kafka.Message{
		Key:     original.Key,
		Value:   original.Value,
		Headers: headers,
	})
}
```

> **Penting**: panggil `reader.CommitMessages(ctx, msg)` **hanya jika** `SendToDLT` mengembalikan `nil`! Jika penulisan ke DLT juga gagal, jangan commit offset agar pesan tidak hilang.

## 3. Event Replay: Memutar Ulang Sejarah Event di Kafka

Bayangkan tim menemukan bug kalkulasi di `analytics-group` yang terjadi selama 2 jam terakhir, atau tim baru saja merilis microservice **Loyalty Points** dan ingin menghitung poin dari seluruh transaksi sejak awal minggu.

Karena Kafka menyimpan log event secara persisten, kita cukup **mereset offset** Consumer Group tersebut (pastikan semua consumer di grup tersebut dihentikan dulu):

```bash
# 1. Reset offset ke pesan paling awal (earliest) - jalankan --dry-run dulu!
docker exec -it learn_kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:29092 \
  --group analytics-group \
  --topic payments.transactions \
  --reset-offsets --to-earliest --dry-run

# 2. Eksekusi reset sungguhan (--execute)
docker exec -it learn_kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:29092 \
  --group analytics-group \
  --topic payments.transactions \
  --reset-offsets --to-earliest --execute

# 3. Atau mundur tepat ke jam tertentu (--to-datetime)
docker exec -it learn_kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:29092 \
  --group analytics-group \
  --topic payments.transactions \
  --reset-offsets --to-datetime 2026-12-09T08:00:00.000 --execute
```

Begitu consumer `analytics-group` dinyalakan ulang, Kafka otomatis memutar ulang seluruh event dari titik offset baru! (Dan berkat **Idempotency** dari bagian 04, event yang sudah benar tidak akan terduplikasi).

## Referensi Dokumentasi Resmi

- [Kafka Consumer Group Operations (`--reset-offsets`)](https://kafka.apache.org/documentation/#basic_ops_consumer_group)
- [Uber Engineering: Reliable Reprocessing & Dead Letter Queues with Kafka](https://www.uber.com/blog/reliable-reprocessing/)

## Challenge

### Challenge 1: Kenapa `--reset-offsets` Gagal Jika Consumer Masih Berjalan?

Apa pesan yang muncul jika kamu menjalankan `kafka-consumer-groups.sh --reset-offsets --execute` saat worker di grup tersebut masih aktif, dan bagaimana cara mengatasinya?

<details>
<summary>Lihat solusi</summary>

Kafka menolak reset offset dengan error `Assignments can only be reset if the group ... is inactive` untuk mencegah konflik dengan commit offset aktif dari consumer yang sedang berjalan. Hentikan dulu seluruh instance consumer di grup tersebut, jalankan `--reset-offsets --execute`, lalu nyalakan consumer kembali.

</details>

### Challenge 2: Urutan Aman Saat Mengirim ke DLT

Di dalam consumer loop, mana urutan yang benar: (A) `CommitMessages` lalu `SendToDLT`, atau (B) `SendToDLT` lalu `CommitMessages`? Jelaskan alasannya.

<details>
<summary>Lihat solusi</summary>

Urutan yang benar adalah **(B) `SendToDLT` dulu, pastikan sukses (`err == nil`), baru `CommitMessages`**. Jika urutan dibalik dan proses crash setelah commit sebelum `SendToDLT`, pesan yang gagal tersebut akan lenyap permanen tanpa pernah masuk DLT.

</details>

## Ringkasan

- Jangan biarkan satu *poison pill* memblokir seluruh partition: kirim ke **Dead Letter Topic (DLT)** beserta metadata `topic`, `partition`, `offset`, dan alasan error, lalu commit offset.
- **Event Replay** (`--reset-offsets --to-earliest` atau `--to-datetime`) memungkinkan pemulihan bug dan onboarding service baru dari sejarah event Kafka.

Lanjut ke [Studi Kasus Nyata (Bagian 1): Arsitektur Streaming Transaksi Pembayaran dan Payment API Producer](/blog/kafka-dasar-06-studi-kasus-arsitektur-payment-producer).
