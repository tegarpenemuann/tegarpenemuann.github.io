---
title: "Running the Full Stack in Docker Compose, Consumer Lag Monitoring, and Production Best Practices"
---

# Running the Full Stack in Docker Compose, Consumer Lag Monitoring, and Production Best Practices

In the final part of this **Apache Kafka Zero to Hero** series, we package our entire payment streaming case study (**Kafka KRaft + Kafka UI + Payment API + 2 replicas of Ledger Consumer + Fraud Consumer**) into a single multi-stage `Dockerfile` and `docker-compose.yml`, monitor live **Consumer Lag**, and review production best practices.

## Multi-Stage `Dockerfile` for All Services

```dockerfile
FROM golang:1.23-alpine AS builder
ARG SERVICE
WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /app/service ./cmd/${SERVICE}

FROM alpine:3.20
RUN adduser -D -u 10001 appuser
WORKDIR /app
COPY --from=builder /app/service ./service
USER appuser

ENTRYPOINT ["./service"]
```

## Full-Stack `docker-compose.yml`

Notice `ledger-consumer` sets `deploy.replicas: 2` so the 3 partitions of `payments.transactions` automatically distribute across two parallel workers:

```yaml
services:
  kafka:
    image: apache/kafka:3.8.0
    container_name: payment_kafka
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
    container_name: payment_kafka_ui
    restart: unless-stopped
    ports:
      - "8090:8080"
    depends_on:
      kafka:
        condition: service_healthy
    environment:
      KAFKA_CLUSTERS_0_NAME: payment-kraft
      KAFKA_CLUSTERS_0_BOOTSTRAPSERVERS: kafka:29092

  payment-api:
    build:
      context: .
      args:
        SERVICE: payment-api
    depends_on:
      kafka:
        condition: service_healthy
    environment:
      KAFKA_BROKER: kafka:29092
    ports:
      - "8080:8080"
    restart: unless-stopped

  ledger-consumer:
    build:
      context: .
      args:
        SERVICE: ledger-consumer
    depends_on:
      kafka:
        condition: service_healthy
      payment-api:
        condition: service_started
    environment:
      KAFKA_BROKER: kafka:29092
    deploy:
      replicas: 2
    restart: unless-stopped

  fraud-consumer:
    build:
      context: .
      args:
        SERVICE: fraud-consumer
    depends_on:
      kafka:
        condition: service_healthy
      payment-api:
        condition: service_started
    environment:
      KAFKA_BROKER: kafka:29092
    restart: unless-stopped

volumes:
  kafka_data:
```

Launch the entire ecosystem with one command:

```bash
docker compose up -d --build
docker compose logs -f payment-api ledger-consumer fraud-consumer
```

## Monitoring Consumer Lag and Cluster Health

The #1 operational metric in production Kafka is **Consumer Lag**:

```bash
# Inspect Consumer Lag across both groups
docker exec -it payment_kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:29092 --describe --group ledger-group

docker exec -it payment_kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:29092 --describe --group fraud-group
```

Key metrics to monitor in Prometheus + Grafana (via JMX Exporter / Kafka Exporter):

1. **Consumer Lag per Partition**: steady growth means consumers cannot keep up with producers (scale up replicas up to the partition count, or optimize DB writes).
2. **Under-Replicated Partitions (`UnderReplicatedPartitions`)**: must stay `0`; any non-zero value signals broker or disk trouble.
3. **DLT Message Rate (`*.dlt`)**: alert immediately whenever events enter a Dead Letter Topic.
4. **Disk Usage & Retention**: monitor broker storage so log segments never fill disks.

## Apache Kafka Production Best Practices

- **Multi-Broker Cluster for High Availability**: run at least 3 brokers with `replication.factor = 3`, `min.insync.replicas = 2`, and producer `acks = all`.
- **Enable Producer Compression (`lz4` or `snappy`)**: cuts network and disk usage by 60-80% with negligible CPU overhead.
- **Adopt Schema Registry (Avro / Protobuf)**: prevents breaking schema changes between independent producer and consumer teams.
- **Transactional Outbox Pattern**: when an API must update PostgreSQL and emit a Kafka event together, insert the event into an `outbox` table inside the same DB transaction and relay it to Kafka (e.g. via **Debezium CDC**) to avoid *dual-write* inconsistency.
- **Production Security**: enforce **TLS** encryption, **SASL/SCRAM** (or mTLS) authentication, and least-privilege **Kafka ACLs** per service.

## Official Documentation References

- [Kafka Operations & Monitoring Guide](https://kafka.apache.org/documentation/#operations)
- [Kafka Security (TLS, SASL, ACLs)](https://kafka.apache.org/documentation/#security)
- [Debezium Outbox Event Router](https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html)

## Challenges

### Challenge 1: Fire 20 Concurrent Payments and Inspect Lag & Partition Split

Start the full stack with `docker compose up -d --build`, send 20 payments across multiple `account_id`s, and inspect both `ledger-consumer` replicas' logs and Consumer Lag.

<details>
<summary>Show solution</summary>

```bash
for i in $(seq 1 20); do
  acc=$(( (i % 4) + 1 ))
  curl -s -X POST http://localhost:8080/api/v1/payments \
    -H "Content-Type: application/json" \
    -d "{\"account_id\":\"ACC-00${acc}\",\"merchant\":\"Merchant-${i}\",\"amount\":250000,\"currency\":\"IDR\"}"
  echo ""
done

docker compose logs ledger-consumer
docker exec -it payment_kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:29092 --describe --group ledger-group
```

Both `ledger-consumer` replicas automatically divide the 3 partitions with lag returning to `0`, while `fraud-consumer` fires `HIGH_VELOCITY_BURST` because each account submits 5 transactions inside 30 seconds!

</details>

### Challenge 2: Run a Live Event Replay on `fraud-group`

Stop `fraud-consumer`, reset `fraud-group` offsets to `--to-earliest`, and start it again to observe every historical transaction replaying cleanly.

<details>
<summary>Show solution</summary>

```bash
docker compose stop fraud-consumer

docker exec -it payment_kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:29092 \
  --group fraud-group \
  --topic payments.transactions \
  --reset-offsets --to-earliest --execute

docker compose start fraud-consumer
docker compose logs -f fraud-consumer
```

</details>

## Summary

- One multi-stage `Dockerfile` + `docker-compose.yml` launches Kafka KRaft, Kafka UI, Payment API, 2 replicas of Ledger Consumer, and Fraud Consumer cleanly.
- Continuously monitor **Consumer Lag**, `UnderReplicatedPartitions`, and **DLT** volume.
- For production scale, combine Replication Factor 3 + `min.insync.replicas=2`, `lz4`/`snappy` compression, Schema Registry, the Transactional Outbox Pattern, and TLS + SASL/ACLs.
