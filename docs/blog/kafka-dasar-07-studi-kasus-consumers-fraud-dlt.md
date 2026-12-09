---
title: "Studi Kasus Nyata (Bagian 2): Ledger Consumer, Fraud Detection Consumer, Idempotency, dan DLT"
---

# Studi Kasus Nyata (Bagian 2): Ledger Consumer, Fraud Detection Consumer, Idempotency, dan DLT

Di bagian ini kita membangun dua microservice consumer independen yang sama-sama membaca topic `payments.transactions`: **Ledger Consumer (`ledger-group`)** yang mencatat mutasi saldo secara idempotent dan meneruskan pesan rusak ke **Dead Letter Topic (`payments.transactions.dlt`)**, serta **Fraud Detection Consumer (`fraud-group`)** yang mendeteksi transaksi nominal tinggi atau burst cepat per `account_id` lalu menerbitkan peringatan real-time ke topic `payments.fraud_alerts`.

## 1. Ledger Consumer (`cmd/ledger-consumer/main.go`)

Perhatikan alur reliabilitas penuh pada Ledger Consumer:
1. Ambil pesan memakai `FetchMessage(ctx)` (tanpa auto-commit).
2. Jika JSON rusak atau `evt.SimulateFail == true`, kirim ke **`payments.transactions.dlt`** lengkap dengan header `x-original-offset` & `x-error-reason`, lalu commit offset.
3. Cek `processed[evt.EventID]` (**idempotency**; di produksi simpan di tabel PostgreSQL dalam satu transaksi SQL), catat saldo per akun, lalu panggil `CommitMessages(ctx, msg)`.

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

	// Simulasi ledger & idempotency store (di produksi pakai transaksi PostgreSQL)
	var mu sync.Mutex
	totals := map[string]int64{}
	processed := map[string]bool{}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	log.Println("[Ledger Consumer] aktif pada group=ledger-group")

	for {
		msg, err := reader.FetchMessage(ctx)
		if err != nil {
			if errors.Is(err, context.Canceled) {
				log.Println("[Ledger Consumer] berhenti dengan rapi.")
				return
			}
			log.Printf("[Ledger Consumer] error fetch: %v", err)
			time.Sleep(1 * time.Second)
			continue
		}

		var evt events.PaymentTransactionEvent
		if err := json.Unmarshal(msg.Value, &evt); err != nil {
			if dltErr := publishToDLT(ctx, dltWriter, msg, "json tidak valid: "+err.Error()); dltErr == nil {
				_ = reader.CommitMessages(ctx, msg)
			}
			continue
		}

		if evt.SimulateFail {
			log.Printf("[Ledger] event_id=%s gagal permanen -> kirim ke DLT", evt.EventID)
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
			log.Printf("[Ledger] gagal commit offset=%d: %v", msg.Offset, err)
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

Consumer kedua ini memakai **`GroupID: "fraud-group"`**, sehingga menerima seluruh transaksi secara paralel tanpa mengganggu `ledger-group`. Karena semua transaksi satu `account_id` masuk ke partition yang sama, `fraud-consumer` bisa mendeteksi dua pola penipuan secara stateful dan akurat:
1. **High-Amount Rule**: transaksi di atas `Rp 10.000.000`.
2. **Velocity Rule**: lebih dari 3 transaksi dari `account_id` yang sama dalam jendela 30 detik.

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

	// Riwayat timestamp transaksi per account_id (stateful per partition!)
	recentTx := map[string][]time.Time{}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	log.Println("[Fraud Consumer] aktif pada group=fraud-group")

	for {
		msg, err := reader.FetchMessage(ctx)
		if err != nil {
			if errors.Is(err, context.Canceled) {
				log.Println("[Fraud Consumer] berhenti dengan rapi.")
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
				log.Printf("[Fraud] gagal publish alert: %v", err)
				continue // jangan commit agar bisa dicoba lagi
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

## Referensi Dokumentasi Resmi

- [Kafka Stream Processing Concepts](https://kafka.apache.org/documentation/#streams)
- [`segmentio/kafka-go` Reader Documentation](https://pkg.go.dev/github.com/segmentio/kafka-go#Reader)

## Challenge

### Challenge 1: Uji Trigger Fraud Alert dan DLT Sekaligus

Kirim 1 transaksi nominal `15.000.000` (memicu `HIGH_AMOUNT_TRANSACTION`) dan 1 transaksi dengan `"simulate_fail": true` (memicu `payments.transactions.dlt`), lalu periksa kedua topic hasilnya di Kafka UI.

<details>
<summary>Lihat solusi</summary>

```bash
# Memicu Fraud Alert
curl -X POST http://localhost:8080/api/v1/payments \
  -H "Content-Type: application/json" \
  -d '{"account_id":"ACC-999","merchant":"Luxury Store","amount":15000000,"currency":"IDR"}'

# Memicu Dead Letter Topic di Ledger Consumer
curl -X POST http://localhost:8080/api/v1/payments \
  -H "Content-Type: application/json" \
  -d '{"account_id":"ACC-999","merchant":"Bad Payload","amount":50000,"currency":"IDR","simulate_fail":true}'
```

Di Kafka UI (`http://localhost:8090`), topic `payments.fraud_alerts` akan berisi event `HIGH_AMOUNT_TRANSACTION`, sementara topic `payments.transactions.dlt` berisi pesan gagal lengkap dengan header `x-error-reason`.

</details>

### Challenge 2: Kenapa Velocity Rule di `fraud-consumer` Tetap Akurat Meski Di-Scale ke 3 Replika?

Jelaskan mengapa menyimpan `recentTx` per `account_id` di memori masing-masing replika `fraud-consumer` tetap akurat saat kita menjalankan 3 replika consumer.

<details>
<summary>Lihat solusi</summary>

Karena `Payment API` menggunakan `Key = account_id`, seluruh transaksi milik satu akun pasti masuk ke **satu partition yang sama**, dan Kafka menjamin satu partition hanya dibaca oleh **satu** replika di dalam `fraud-group`! (Untuk ketahanan saat container restart atau rebalance, state jendela waktu tersebut bisa dipindahkan ke Redis Sliding Window seperti di seri Redis).

</details>

## Ringkasan

- `ledger-group` dan `fraud-group` membaca topic `payments.transactions` yang sama secara independen dengan offset terpisah.
- `ledger-consumer` melindungi aliran partition memakai DLT (`payments.transactions.dlt`) + idempotency + manual commit.
- `fraud-consumer` mendeteksi transaksi nominal tinggi maupun burst cepat secara real-time dan mem-publish ke `payments.fraud_alerts`.

Lanjut ke [Menjalankan Full Stack di Docker Compose, Consumer Lag Monitoring, dan Best Practices Produksi](/blog/kafka-dasar-08-docker-compose-monitoring-produksi).
