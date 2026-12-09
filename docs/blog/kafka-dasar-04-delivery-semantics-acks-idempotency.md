---
title: "Delivery Semantics: At-Most-Once, At-Least-Once, acks=all, Manual Commit, dan Idempotency"
---

# Delivery Semantics: At-Most-Once, At-Least-Once, `acks=all`, Manual Commit, dan Idempotency

Di sistem transaksi finansial, kehilangan satu event pembayaran adalah bencana, begitu pula mendebit saldo pelanggan dua kali karena pesan terkirim ulang. Di bagian ini kita membedah 3 tingkat jaminan pengiriman (*delivery semantics*), konfigurasi `acks` di sisi Producer, manual offset commit, serta **Idempotent Consumer** agar sistem aman menghadapi crash dan pengiriman ulang.

## 1. Perbandingan 3 Delivery Semantics

| Semantik | Cara Kerja | Risiko | Cocok Untuk |
|---|---|---|---|
| **At-Most-Once** | Commit offset **sebelum** memproses pesan (`ReadMessage`) | Pesan bisa hilang jika worker crash saat proses | Metrik/log non-kritis (clickstream) |
| **At-Least-Once** | Proses pesan dulu, baru **commit offset** (`FetchMessage` + `CommitMessages`) | Pesan bisa terkirim **duplikat** bila crash tepat sebelum commit | Standar produksi (wajib dipasangkan dengan **Idempotency**!) |
| **Exactly-Once (EOS)** | Kafka Transactions (`read-process-write` antar topic Kafka) | Kompleks, hanya berlaku penuh di dalam ekosistem Kafka | Stream processing Kafka-to-Kafka |

Untuk integrasi Kafka ke database eksternal seperti PostgreSQL, kombinasi paling kokoh dan umum di industri adalah **At-Least-Once Delivery + Idempotent Consumer**!

## 2. Durabilitas Producer: `RequiredAcks` dan `min.insync.replicas`

Di cluster Kafka multi-broker (misalnya Replication Factor = 3):

- `kafka.RequireNone` (`acks=0`): fire-and-forget, tercepat tapi bisa kehilangan data jika broker mati.
- `kafka.RequireOne` (`acks=1`): menunggu Leader partition menulis ke log lokal; masih berisiko hilang jika Leader mati sebelum Follower menyalin.
- **`kafka.RequireAll` (`acks=-1` / `all`)**: menunggu Leader **dan seluruh In-Sync Replicas (ISR)** menyimpan pesan! Di produksi, pasangkan dengan `min.insync.replicas=2` di konfigurasi topic agar data dijamin tersimpan di minimal 2 mesin berbeda.

## 3. Manual Commit + Idempotent Consumer di Go

Bayangkan consumer berhasil menambah saldo di PostgreSQL, lalu 1 milidetik sebelum `reader.CommitMessages(ctx, msg)` dikirim, container mati mendadak. Saat consumer menyala kembali, Kafka mengirim ulang pesan dari offset terakhir yang belum di-commit!

Solusinya: simpan `event_id` unik di tabel `processed_events` **di dalam transaksi database yang sama** dengan perubahan saldo:

```sql
CREATE TABLE IF NOT EXISTS processed_events (
    event_id VARCHAR(64) PRIMARY KEY,
    consumer_group VARCHAR(64) NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

Dan di kode Go consumer:

```go
func processPaymentIdempotently(ctx context.Context, db *sql.DB, evt PaymentEvent) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	// 1. Cek & catat event_id secara atomik (ON CONFLICT DO NOTHING)
	res, err := tx.ExecContext(
		ctx,
		`INSERT INTO processed_events (event_id, consumer_group)
		 VALUES ($1, $2) ON CONFLICT (event_id) DO NOTHING`,
		evt.EventID, "ledger-group",
	)
	if err != nil {
		return err
	}

	rows, _ := res.RowsAffected()
	if rows == 0 {
		// Sudah pernah diproses sebelumnya! Skip bisnis logic dan commit offset dengan aman
		log.Printf("[Ledger] skip duplicate event_id=%s", evt.EventID)
		return tx.Commit()
	}

	// 2. Jalankan logika bisnis (catat mutasi saldo) di transaksi yang sama
	if _, err := tx.ExecContext(
		ctx,
		`INSERT INTO ledger_entries (event_id, account_id, amount, currency)
		 VALUES ($1, $2, $3, $4)`,
		evt.EventID, evt.AccountID, evt.Amount, evt.Currency,
	); err != nil {
		return err
	}

	return tx.Commit()
}
```

Dengan pola ini:
- Jika crash terjadi sebelum `tx.Commit()`, perubahan DB di-rollback dan Kafka mengirim ulang event -> diproses bersih sekali.
- Jika crash terjadi sesudah `tx.Commit()` tetapi sebelum `CommitMessages`, Kafka mengirim ulang event -> `RowsAffected == 0` -> langsung di-skip tanpa mendebit/mengkredit saldo dua kali!

## Referensi Dokumentasi Resmi

- [Kafka Message Delivery Semantics](https://kafka.apache.org/documentation/#semantics)
- [Kafka Producer Configs (`acks`, `enable.idempotence`)](https://kafka.apache.org/documentation/#producerconfigs)

## Challenge

### Challenge 1: Kenapa `INSERT processed_events` Harus di Dalam Transaksi DB yang Sama?

Apa yang terjadi jika kita memanggil `INSERT INTO processed_events` di luar transaksi (query terpisah) sebelum `INSERT INTO ledger_entries`?

<details>
<summary>Lihat solusi</summary>

Jika `processed_events` sudah ter-commit terlebih dahulu lalu `INSERT ledger_entries` gagal atau container crash, saat Kafka mengirim ulang pesan, consumer akan mengira event sudah pernah diproses dan men-skip-nya, sehingga saldo pelanggan tidak pernah tercatat! Menyatukan keduanya dalam satu transaksi SQL menjamin atomisitas (*all or nothing*).

</details>

### Challenge 2: Konfigurasi Producer Aman untuk Transaksi Keuangan

Kombinasi `RequiredAcks`, `ReplicationFactor`, dan `min.insync.replicas` apa yang direkomendasikan di cluster Kafka 3-broker agar transaksi tidak pernah hilang walau 1 broker mati mendadak?

<details>
<summary>Lihat solusi</summary>

- `ReplicationFactor = 3`
- `min.insync.replicas = 2`
- Producer `RequiredAcks = kafka.RequireAll` (`acks=all`)

Dengan pengaturan ini, setiap pesan dijamin tertulis di minimal 2 broker (Leader + 1 Follower), dan cluster tetap bisa menerima tulis meskipun 1 dari 3 broker sedang down/maintenance.

</details>

## Ringkasan

- Kombinasi **Producer `acks=all`**, **Consumer Manual Commit (`FetchMessage` + `CommitMessages`)**, dan **Idempotent Consumer** di dalam transaksi DB adalah fondasi sistem event streaming yang andal.
- Jangan pernah mengandalkan auto-commit untuk data kritis finansial atau order.

Lanjut ke [Error Handling, Dead Letter Topic (DLT), Retry Topic, dan Event Replay](/blog/kafka-dasar-05-error-handling-dlt-replay).
