---
title: "Topics, Partitions, Offsets, Consumer Groups, and Rebalancing"
---

# Topics, Partitions, Offsets, Consumer Groups, and Rebalancing

Mastering how **Partitions**, **Message Keys**, **Offsets**, and **Consumer Groups** fit together is the foundation of Apache Kafka. Choosing the wrong partition count or key can break event ordering or make horizontal consumer scaling ineffective.

## Partitions and Ordering Guarantees via Message Keys

A Topic is split into multiple **Partitions** (for example, Partition 0, 1, and 2). Kafka **only guarantees strict ordering within a single partition**, never globally across all partitions!

To ensure every transaction for `ACC-101` (`DEPOSIT 500,000` followed by `WITHDRAW 200,000`) is processed in exact order, the producer sets **`Key = "ACC-101"`**. Kafka hashes the key (`hash(key) % num_partitions`) so all events sharing that key **always land in the same partition**:

```text
Topic: payments.transactions (3 Partitions)

Partition 0: [offset 0: ACC-101 DEPOSIT] -> [offset 1: ACC-101 WITHDRAW]
Partition 1: [offset 0: ACC-205 DEPOSIT] -> [offset 1: ACC-205 TRANSFER]
Partition 2: [offset 0: ACC-309 DEPOSIT]
```

## How Consumer Groups Work (Scaling vs Fan-Out)

One of Kafka's most powerful primitives is the **Consumer Group**:

1. **Inside the SAME Consumer Group (Scaling / Competing Consumers)**:
   - Each partition is assigned to **at most one** consumer instance in that group.
   - If a Topic has 3 partitions and `ledger-group` runs 3 workers, each worker owns 1 partition.
   - **Important**: if you run 5 workers on a 3-partition topic, **2 workers sit idle**! Partition count sets the upper bound of parallelism within a single Consumer Group.
2. **Across DIFFERENT Consumer Groups (Pub/Sub Fan-Out)**:
   - Each Consumer Group maintains its **own independent offsets**!
   - That means `ledger-group`, `fraud-group`, and `analytics-group` each receive **100% of the event stream** from the same `payments.transactions` topic without duplicating queues!

```text
                       +---> [ ledger-group ]    (Worker 1: P0,P1 | Worker 2: P2)
Topic                  |
payments.transactions -+---> [ fraud-group ]     (Worker 1: P0,P1,P2)
(P0, P1, P2)           |
                       +---> [ analytics-group ] (Worker 1: P0,P1,P2)
```

## Committed Offsets and Rebalancing

- Every Consumer Group commits its progress (*committed offset*) to Kafka's internal **`__consumer_offsets`** topic.
- **Consumer Lag** = `Log End Offset (latest message on broker) - Current Committed Offset`. Lower lag means more real-time processing.
- **Rebalancing**: whenever a worker joins or crashes inside a Consumer Group, Kafka automatically redistributes partition ownership across the remaining live members.

## Testing Key Partitioning via CLI

Produce keyed messages using `:` as the separator:

```bash
docker exec -it learn_kafka /opt/kafka/bin/kafka-console-producer.sh \
  --bootstrap-server localhost:29092 \
  --topic payments.transactions \
  --property parse.key=true \
  --property key.separator=:
```

Send a few events:

```text
ACC-101:{"amount":500000,"type":"DEPOSIT"}
ACC-101:{"amount":200000,"type":"WITHDRAW"}
ACC-205:{"amount":150000,"type":"DEPOSIT"}
```

Consume them while printing key, partition, and offset:

```bash
docker exec -it learn_kafka /opt/kafka/bin/kafka-console-consumer.sh \
  --bootstrap-server localhost:29092 \
  --topic payments.transactions \
  --group demo-inspector \
  --from-beginning \
  --property print.key=true \
  --property print.partition=true \
  --property print.offset=true
```

Notice that both `ACC-101` messages always land in the exact same `Partition`!

## Official Documentation References

- [Kafka Topics and Logs](https://kafka.apache.org/documentation/#intro_topics)
- [Kafka Consumers and Consumer Groups](https://kafka.apache.org/documentation/#intro_consumers)

## Challenges

### Challenge 1: Predict Partition Assignment When Scaling Consumers

A topic has **4 partitions**. How many partitions does each worker receive when:
1. `ledger-group` runs 2 consumer instances.
2. `ledger-group` runs 6 consumer instances.
3. Simultaneously, a new `fraud-group` starts with 1 consumer instance.

<details>
<summary>Show solution</summary>

1. **2 instances in `ledger-group`**: each receives **2 partitions** (e.g. Worker 1: P0, P1; Worker 2: P2, P3).
2. **6 instances in `ledger-group`**: 4 instances receive **1 partition each**, and **2 instances remain idle** because a partition cannot be shared by two consumers in the same group.
3. **1 instance in `fraud-group`**: receives **all 4 partitions** independently without affecting `ledger-group`.

</details>

### Challenge 2: Inspect Consumer Group Offsets and Lag via CLI

Run `kafka-consumer-groups.sh` to display `CURRENT-OFFSET`, `LOG-END-OFFSET`, and `LAG` for `demo-inspector`.

<details>
<summary>Show solution</summary>

```bash
docker exec -it learn_kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:29092 \
  --describe --group demo-inspector
```

</details>

## Summary

- Always set a deterministic **Message Key** (like `account_id` or `order_id`) to guarantee strict ordering per entity inside one partition.
- **Same Consumer Group** splits partitions for horizontal scaling (up to the partition count); **different Consumer Groups** each receive the full stream independently.
- Offsets live in `__consumer_offsets`, and the gap from the log head is your **Consumer Lag**.

Next: [Kafka Producers and Consumers with Go (`segmentio/kafka-go`)](/en/blog/kafka-dasar-03-producer-consumer-go-kafka).
