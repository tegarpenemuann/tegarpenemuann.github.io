---
title: "Message Reliability: Manual ACK, NACK, Prefetch (QoS), and Publisher Confirms"
---

# Message Reliability: Manual ACK, NACK, Prefetch (QoS), and Publisher Confirms

In production systems, losing a message (for example, a payment succeeds but the order is never processed) is a critical bug. In this part we cover the four pillars of RabbitMQ reliability: **Publisher Confirms** on the producer side, **Manual ACK/NACK** and **Prefetch (QoS)** on the consumer side, plus **Idempotency** to handle duplicate deliveries safely.

## 1. Publisher Confirms (Guaranteeing Broker Receipt)

By default, `ch.PublishWithContext(...)` only writes bytes to the TCP socket and immediately returns `nil` without waiting for RabbitMQ to confirm that the message was accepted and stored. Enable **Publisher Confirms** so the producer waits for an explicit broker ACK:

```go
if err := ch.Confirm(false); err != nil {
	return fmt.Errorf("failed to enable confirm mode: %w", err)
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
		return errors.New("broker rejected (NACK) the message")
	}
case <-ctx.Done():
	return ctx.Err()
}
```

With Publisher Confirms enabled, if the broker runs out of disk/memory or the connection drops before persisting the message, the producer immediately detects the failure and handles it explicitly.

## 2. Manual ACK vs NACK and the Danger of Infinite Requeue Loops

Always set `autoAck: false` when calling `ch.Consume(...)`:

- **`msg.Ack(false)`**: processing succeeded; RabbitMQ may remove the message from the queue.
- **`msg.Nack(false, true)`** (`requeue = true`): return the message to the queue. **Be careful:** if the failure is permanent (such as malformed JSON), `requeue = true` causes an **infinite loop** that burns CPU!
- **`msg.Nack(false, false)`** (`requeue = false`): reject the message without returning it to the source queue; it is discarded or automatically routed to a **Dead Letter Exchange (DLX)** (covered in detail in part 05!).

## 3. Fair Dispatch with Prefetch (`ch.Qos`)

Without `Qos`, RabbitMQ dispatches messages blindly in round-robin order. If Worker 1 receives slow jobs (5 seconds) and Worker 2 receives fast jobs (100 ms), Worker 1 piles up `Unacked` messages while Worker 2 sits idle.

Configure `prefetchCount` with:

```go
// Maximum of 10 unacked messages per consumer at any time
if err := ch.Qos(10, 0, false); err != nil {
	log.Fatalf("failed to set QoS: %v", err)
}
```

- A value of `1` fits heavy CPU/long tasks (video encoding, PDF generation).
- Values between `10` and `50` usually work best for light I/O tasks (HTTP webhooks, quick DB queries) to keep throughput high.

## 4. At-Least-Once Delivery and Idempotency

RabbitMQ guarantees **at-least-once delivery**, not *exactly-once*. If a worker deducts stock in the database and crashes 1 millisecond before sending `msg.Ack(false)`, RabbitMQ redelivers that message to another worker!

The solution is making every consumer **idempotent** using the unique `msg.MessageId` (UUID) set by the producer:

```go
func handleOrderCreated(ctx context.Context, msg amqp.Delivery) error {
	if alreadyProcessed(ctx, msg.MessageId) {
		log.Printf("skip duplicate message_id=%s", msg.MessageId)
		return nil // still ACK so it is not redelivered again
	}

	// Run business logic + record msg.MessageId in the same database transaction
	return processOrderAndRecordID(ctx, msg.MessageId, msg.Body)
}
```

## Official Documentation References

- [RabbitMQ Reliability Guide](https://www.rabbitmq.com/docs/reliability)
- [Consumer Acknowledgements and Publisher Confirms](https://www.rabbitmq.com/docs/confirms)
- [Consumer Prefetch (QoS)](https://www.rabbitmq.com/docs/consumer-prefetch)

## Challenges

### Challenge 1: Compare `Nack(false, true)` vs `Nack(false, false)`

When a consumer receives a message with invalid JSON, should it call `Nack(false, false)` or `Nack(false, true)`?

<details>
<summary>Show solution</summary>

For invalid JSON (a permanent error / poison message), always call **`msg.Nack(false, false)`** so the message does not loop infinitely in the main queue, and instead moves to a Dead Letter Queue (DLQ) for inspection.

</details>

### Challenge 2: Design a `processed_messages` Table for Idempotency

Write a PostgreSQL DDL statement for a `processed_messages` table that prevents a consumer from processing the same `message_id` twice.

<details>
<summary>Show solution</summary>

```sql
CREATE TABLE IF NOT EXISTS processed_messages (
    message_id VARCHAR(64) PRIMARY KEY,
    consumer_name VARCHAR(100) NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

When processing a message, execute `INSERT INTO processed_messages ... ON CONFLICT DO NOTHING` inside the same transaction as your business write; if `RowsAffected == 0`, the message was already processed.

</details>

## Summary

- Enable **Publisher Confirms** so producers know for sure the broker received the message.
- Use **Manual ACK** (`autoAck: false`) and **`ch.Qos(prefetchCount, 0, false)`** for reliability and fair load distribution.
- Always attach a unique `MessageId` and enforce **idempotency** in consumers to handle *at-least-once* redeliveries safely.

Next: [Dead Letter Exchanges (DLX), Dead Letter Queues (DLQ), and TTL Retry Strategies](/en/blog/rabbitmq-dasar-05-dlq-retry-ttl).
