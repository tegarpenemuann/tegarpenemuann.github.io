---
title: "Error Handling, Dead Letter Topics (DLT), Retry Topics, and Event Replay"
---

# Error Handling, Dead Letter Topics (DLT), Retry Topics, and Event Replay

In Kafka, consumers read each partition sequentially by offset (`0, 1, 2, ...`). If offset `50` contains a malformed payload (*poison pill*) and the consumer loops forever without committing offset `50`, millions of valid events behind it (`51, 52, ...`) stall completely! In this part we cover **Retry + Dead Letter Topics (DLT)** alongside Kafka's superpower: **Event Replay**.

## 1. The Poison Pill Problem and Dead Letter Topics (DLT)

Whenever a consumer hits an error, distinguish two categories:

- **Transient Errors**: database timeout, brief network glitch -> retry a bounded number of times with backoff (or route to a **Retry Topic**).
- **Permanent Errors (Poison Pill)**: corrupt JSON, schema violation, invalid business payload -> **never block the partition!** Publish the record to a **Dead Letter Topic (`payments.transactions.dlt`)** annotated with error headers, then **commit the original offset** so the partition keeps moving!

```text
[ Topic: payments.transactions ]
          |
          v
    [ Consumer ] --(success)--> Commit Offset
          |
     (failed 3x / poison pill)
          |
          v
  Publish to [ payments.transactions.dlt ] (attach error, topic, partition, offset headers)
          |
          v
    Commit original offset (partition stays unblocked!)
```

## 2. Dead Letter Topic Helper in Go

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

> **Critical**: call `reader.CommitMessages(ctx, msg)` **only after** `SendToDLT` returns `nil`! If publishing to the DLT itself fails, do not commit so the event is never lost.

## 3. Event Replay: Rewinding Time in Kafka

Imagine your team discovers a calculation bug in `analytics-group` over the past 2 hours, or launches a brand-new **Loyalty Points** microservice that needs to backfill points from the start of the week.

Because Kafka retains immutable event logs, you simply **reset the Consumer Group's offsets** (stop all consumers in that group first):

```bash
# 1. Preview reset to the earliest offset (--dry-run first!)
docker exec -it learn_kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:29092 \
  --group analytics-group \
  --topic payments.transactions \
  --reset-offsets --to-earliest --dry-run

# 2. Apply the offset reset (--execute)
docker exec -it learn_kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:29092 \
  --group analytics-group \
  --topic payments.transactions \
  --reset-offsets --to-earliest --execute

# 3. Or rewind to an exact UTC timestamp (--to-datetime)
docker exec -it learn_kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:29092 \
  --group analytics-group \
  --topic payments.transactions \
  --reset-offsets --to-datetime 2026-12-09T08:00:00.000 --execute
```

Once `analytics-group` restarts, Kafka replays every historical event from the new offset! (And thanks to **Idempotency** from part 04, already-correct records are never duplicated).

## Official Documentation References

- [Kafka Consumer Group Operations (`--reset-offsets`)](https://kafka.apache.org/documentation/#basic_ops_consumer_group)
- [Uber Engineering: Reliable Reprocessing & Dead Letter Queues with Kafka](https://www.uber.com/blog/reliable-reprocessing/)

## Challenges

### Challenge 1: Why Does `--reset-offsets` Fail If Consumers Are Still Running?

What error appears if you run `kafka-consumer-groups.sh --reset-offsets --execute` while workers in that group are active, and how do you fix it?

<details>
<summary>Show solution</summary>

Kafka rejects the reset with `Assignments can only be reset if the group ... is inactive` to prevent races against live consumer offset commits. Stop all consumer instances in that group first, execute `--reset-offsets --execute`, then start them back up.

</details>

### Challenge 2: Safe Ordering When Routing to a DLT

Inside a consumer loop, which order is safe: (A) `CommitMessages` then `SendToDLT`, or (B) `SendToDLT` then `CommitMessages`? Explain why.

<details>
<summary>Show solution</summary>

**(B) `SendToDLT` first, verify `err == nil`, then `CommitMessages`**. Reversing the order risks crashing between commit and DLT write, causing the failed message to vanish permanently without reaching the DLT.

</details>

## Summary

- Never allow one poison pill to halt an entire partition: route it to a **Dead Letter Topic (DLT)** with `topic`, `partition`, `offset`, and error headers, then commit.
- **Event Replay** (`--reset-offsets --to-earliest` or `--to-datetime`) makes bug recovery and new service backfills straightforward.

Next: [Real-World Case Study (Part 1): Payment Transaction Streaming Architecture and Payment API Producer](/en/blog/kafka-dasar-06-studi-kasus-arsitektur-payment-producer).
