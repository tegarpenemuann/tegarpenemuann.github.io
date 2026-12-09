---
title: "Getting Started with Apache Kafka: Event Streaming, KRaft Mode, and Docker Compose Setup"
---

# Getting Started with Apache Kafka: Event Streaming, KRaft Mode, and Docker Compose Setup

When large-scale systems need to process millions of payment transactions, activity events, or real-time analytics records per second while retaining full event history for **replay**, traditional message queues are not enough. In this 8-part zero to hero series, we learn **Apache Kafka** in modern **KRaft mode (without ZooKeeper)** running on **Docker Compose**, going from core architecture to building a **real-world Payment Transaction & Real-Time Fraud Detection Streaming** case study in Go (`segmentio/kafka-go`).

## What Is Apache Kafka and How Does It Differ from RabbitMQ?

**Apache Kafka** is a **distributed event streaming platform** built around a persistent, *append-only commit log* on disk. Unlike traditional message queues that delete a message as soon as it is acknowledged, Kafka **retains events according to a retention policy** (such as 7 days or forever), allowing multiple independent services to read the exact same stream at their own pace!

Practical comparison of Kafka vs RabbitMQ:

| Aspect | Apache Kafka | RabbitMQ |
|---|---|---|
| Core model | Distributed Append-Only Log (Pull-based) | Smart Broker / Message Queue (Push-based) |
| After consumption | Retained until retention expires (supports **replay**!) | Removed from queue once ACKed |
| Routing flexibility | Simple Topic + Partition Key hashing | Rich exchanges (Direct, Topic, Fanout, Headers) |
| Throughput & scale | Extreme (millions of events/sec via partitions) | High (tens to hundreds of thousands msgs/sec) |
| Best fit | Event streaming, financial ledgers, CDC, analytics, audit logs | Background jobs, task queues, per-message delayed retries |

## Core Kafka Concepts and KRaft Mode

- **Event / Record**: an immutable data item containing a `Key`, `Value`, `Timestamp`, and `Headers`.
- **Topic**: a named event stream/log category (for example, `payments.transactions`).
- **Partition**: a physical shard of a Topic enabling parallel reads and writes; strict ordering is guaranteed **within a single partition**.
- **Offset**: a sequential integer ID (`0, 1, 2, ...`) uniquely identifying each message inside a partition.
- **KRaft (Kafka Raft)**: since Kafka 3.3+, Kafka manages cluster metadata natively using Raft consensus, eliminating the need for **ZooKeeper**.

## Running Kafka (KRaft) and Kafka UI with Docker Compose

Use the official **`apache/kafka:3.8.0`** image paired with **Kafka UI** (`provectuslabs/kafka-ui`) so you can inspect topics, partitions, messages, and consumer lag in your browser at `http://localhost:8090`.

Create `docker-compose.yml`:

```yaml
services:
  kafka:
    image: apache/kafka:3.8.0
    container_name: learn_kafka
    restart: unless-stopped
    ports:
      - "9092:9092"
    environment:
      KAFKA_NODE_ID: 1
      KAFKA_PROCESS_ROLES: broker,controller
      KAFKA_LISTENERS: PLAINTEXT://:29092,PLAINTEXT_HOST://:9092,CONTROLLER://:29093
      KAFKA_ADVERTISED_LISTENERS: PLAINTEXT://kafka:29092,PLAINTEXT_HOST://localhost:9092
      KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT,PLAINTEXT_HOST:PLAINTEXT
      KAFKA_CONTROLLER_QUORUM_VOTERS: 1@kafka:29093
      KAFKA_CONTROLLER_LISTENER_NAMES: CONTROLLER
      KAFKA_INTER_BROKER_LISTENER_NAME: PLAINTEXT
      KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: 1
      KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR: 1
      KAFKA_TRANSACTION_STATE_LOG_MIN_ISR: 1
      KAFKA_AUTO_CREATE_TOPICS_ENABLE: "false"
      CLUSTER_ID: MkU3OEVBNTcwNTJENDM2Qk
    volumes:
      - kafka_data:/var/lib/kafka/data
    healthcheck:
      test: ["CMD-SHELL", "/opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:29092 --list || exit 1"]
      interval: 10s
      timeout: 5s
      retries: 10

  kafka-ui:
    image: provectuslabs/kafka-ui:latest
    container_name: learn_kafka_ui
    restart: unless-stopped
    ports:
      - "8090:8080"
    depends_on:
      kafka:
        condition: service_healthy
    environment:
      KAFKA_CLUSTERS_0_NAME: local-kraft
      KAFKA_CLUSTERS_0_BOOTSTRAPSERVERS: kafka:29092

volumes:
  kafka_data:
```

Notice the two listeners configured above:
- `kafka:29092`: used by other containers inside the Docker network (like `kafka-ui` or Go services in Compose).
- `localhost:9092`: used by Go programs you run directly from your host terminal.

Start the stack and confirm health:

```bash
docker compose up -d
docker compose ps
```

Open Kafka UI at `http://localhost:8090`.

## Testing Topics, Producers, and Consumers via CLI

Create a `demo.events` topic with 3 partitions:

```bash
docker exec -it learn_kafka /opt/kafka/bin/kafka-topics.sh \
  --bootstrap-server localhost:29092 \
  --create --topic demo.events \
  --partitions 3 --replication-factor 1
```

Open two terminals (one consumer reading `--from-beginning`, one producer):

```bash
# Terminal 1: Consumer reading from offset 0
docker exec -it learn_kafka /opt/kafka/bin/kafka-console-consumer.sh \
  --bootstrap-server localhost:29092 \
  --topic demo.events \
  --from-beginning \
  --property print.partition=true \
  --property print.offset=true

# Terminal 2: Producer sending messages
docker exec -it learn_kafka /opt/kafka/bin/kafka-console-producer.sh \
  --bootstrap-server localhost:29092 \
  --topic demo.events
```

Type a few lines in Terminal 2 and watch them appear immediately in Terminal 1 along with their `Partition` and `Offset`!

## Official Documentation References

- [Apache Kafka Official Documentation](https://kafka.apache.org/documentation/)
- [Apache Kafka Quickstart (KRaft Mode)](https://kafka.apache.org/quickstart)
- [Official `apache/kafka` Docker Image](https://hub.docker.com/r/apache/kafka)

## Challenges

### Challenge 1: Create `payments.transactions` and Describe Its Partitions

Create the `payments.transactions` topic with 3 partitions and a 7-day retention (`604800000` ms), then inspect its partition details using `--describe`.

<details>
<summary>Show solution</summary>

```bash
docker exec -it learn_kafka /opt/kafka/bin/kafka-topics.sh \
  --bootstrap-server localhost:29092 \
  --create --topic payments.transactions \
  --partitions 3 --replication-factor 1 \
  --config retention.ms=604800000

docker exec -it learn_kafka /opt/kafka/bin/kafka-topics.sh \
  --bootstrap-server localhost:29092 \
  --describe --topic payments.transactions
```

</details>

### Challenge 2: Why Disable `KAFKA_AUTO_CREATE_TOPICS_ENABLE`?

Explain the operational risk of leaving auto-create topics enabled in team or production environments.

<details>
<summary>Show solution</summary>

With auto-create enabled, a minor typo in a producer topic name (such as `payment.transaction` missing the `s`) silently creates a brand-new 1-partition topic with default settings, causing consumers to miss events while data leaks into the wrong topic. Disabling it enforces explicit, reviewed topic provisioning.

</details>

## Summary

- Apache Kafka is a persistent append-only event streaming platform built for high throughput, multi-consumer fan-out, and event replay.
- **KRaft mode** eliminates ZooKeeper, making `apache/kafka:3.8.0` clean and lightweight in Docker Compose.
- Separating internal (`kafka:29092`) and host (`localhost:9092`) listeners avoids networking headaches between containers and host binaries.

Next: [Topics, Partitions, Offsets, Consumer Groups, and Rebalancing](/en/blog/kafka-dasar-02-topic-partition-offset-consumer-group).
