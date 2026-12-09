---
title: "Delivery Semantics: At-Most-Once, At-Least-Once, acks=all, Manual Commit, and Idempotency"
---

# Delivery Semantics: At-Most-Once, At-Least-Once, `acks=all`, Manual Commit, and Idempotency

In financial systems, losing a single payment event is unacceptable, and debiting a customer twice due to redelivery is just as bad. In this part we examine Kafka's 3 delivery semantics, producer `acks` durability, manual offset commits, and **Idempotent Consumers** to stay safe across crashes and redeliveries.

## 1. Comparing the 3 Delivery Semantics

| Semantic | Mechanism | Trade-off | Best Fit |
|---|---|---|---|
| **At-Most-Once** | Commit offset **before** processing (`ReadMessage`) | Events can be lost if a worker crashes mid-processing | Non-critical metrics/clickstream logs |
| **At-Least-Once** | Process first, then **commit offset** (`FetchMessage` + `CommitMessages`) | Events can be delivered **twice** if a crash happens right before commit | Production standard (pair with **Idempotency**!) |
| **Exactly-Once (EOS)** | Kafka Transactions (`read-process-write` across Kafka topics) | Higher complexity; applies strictly within Kafka-to-Kafka pipelines | Kafka-to-Kafka stream processing |

Whenever Kafka writes into an external database like PostgreSQL, the battle-tested industry pattern is **At-Least-Once Delivery + Idempotent Consumer**!

## 2. Producer Durability: `RequiredAcks` and `min.insync.replicas`

In a multi-broker Kafka cluster (e.g. Replication Factor = 3):

- `kafka.RequireNone` (`acks=0`): fire-and-forget; fastest, but data is lost if the broker fails.
- `kafka.RequireOne` (`acks=1`): waits for the partition Leader to write locally; still risks loss if the Leader dies before Followers replicate.
- **`kafka.RequireAll` (`acks=-1` / `all`)**: waits for the Leader **and all In-Sync Replicas (ISR)** to persist the record! In production, pair this with topic config `min.insync.replicas=2` so every acknowledged write lives on at least 2 distinct brokers.

## 3. Manual Commit + Idempotent Consumer in Go

Suppose a consumer credits a balance in PostgreSQL and crashes 1 millisecond before calling `reader.CommitMessages(ctx, msg)`. When the consumer restarts, Kafka redelivers that uncommitted offset!

The fix: record the unique `event_id` in a `processed_events` table **inside the exact same database transaction** as the ledger write:

```sql
CREATE TABLE IF NOT EXISTS processed_events (
    event_id VARCHAR(64) PRIMARY KEY,
    consumer_group VARCHAR(64) NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

In your Go consumer:

```go
func processPaymentIdempotently(ctx context.Context, db *sql.DB, evt PaymentEvent) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	// 1. Atomically record event_id (ON CONFLICT DO NOTHING)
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
		// Already processed! Skip business write and safely commit offset
		log.Printf("[Ledger] skip duplicate event_id=%s", evt.EventID)
		return tx.Commit()
	}

	// 2. Execute business write inside the same SQL transaction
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

With this pattern:
- Crash before `tx.Commit()`: DB rolls back and Kafka redelivers -> processed cleanly once.
- Crash after `tx.Commit()` but before `CommitMessages`: Kafka redelivers -> `RowsAffected == 0` -> skipped safely without double-charging!

## Official Documentation References

- [Kafka Message Delivery Semantics](https://kafka.apache.org/documentation/#semantics)
- [Kafka Producer Configs (`acks`, `enable.idempotence`)](https://kafka.apache.org/documentation/#producerconfigs)

## Challenges

### Challenge 1: Why Must `INSERT processed_events` Share the Same SQL Transaction?

What goes wrong if you execute `INSERT INTO processed_events` outside the transaction before `INSERT INTO ledger_entries`?

<details>
<summary>Show solution</summary>

If `processed_events` commits first and `INSERT ledger_entries` then fails or crashes, Kafka redelivers the event, the consumer sees `event_id` already present in `processed_events`, and skips it permanently so the balance entry is never written! Putting both writes in one SQL transaction ensures *all-or-nothing* atomicity.

</details>

### Challenge 2: Safe Producer & Broker Settings for Financial Transactions

What combination of `RequiredAcks`, `ReplicationFactor`, and `min.insync.replicas` is recommended in a 3-broker Kafka cluster so zero transactions are lost even if 1 broker goes down?

<details>
<summary>Show solution</summary>

- `ReplicationFactor = 3`
- `min.insync.replicas = 2`
- Producer `RequiredAcks = kafka.RequireAll` (`acks=all`)

Every acknowledged write is guaranteed on at least 2 brokers (Leader + 1 Follower), and the cluster stays writable while 1 of the 3 brokers undergoes failure or maintenance.

</details>

## Summary

- Combining **Producer `acks=all`**, **Consumer Manual Commit (`FetchMessage` + `CommitMessages`)**, and an **Idempotent Consumer** inside one DB transaction forms a rock-solid streaming pipeline.
- Never rely on auto-commit for financial or order-critical events.

Next: [Error Handling, Dead Letter Topics (DLT), Retry Topics, and Event Replay](/en/blog/kafka-dasar-05-error-handling-dlt-replay).
