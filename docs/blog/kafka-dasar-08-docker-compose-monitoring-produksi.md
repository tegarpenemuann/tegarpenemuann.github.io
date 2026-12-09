---
title: "Menjalankan Full Stack di Docker Compose, Consumer Lag Monitoring, dan Best Practices Produksi"
---

# Menjalankan Full Stack di Docker Compose, Consumer Lag Monitoring, dan Best Practices Produksi

Di bagian penutup seri **Apache Kafka Zero to Hero** ini, kita menjalankan seluruh ekosistem studi kasus pembayaran (**Kafka KRaft + Kafka UI + Payment API + 2 replika Ledger Consumer + Fraud Consumer**) dalam satu `Dockerfile` multi-stage dan `docker-compose.yml`, memantau **Consumer Lag** secara live, serta merangkum best practices produksi Kafka.

## Multi-Stage `Dockerfile` untuk Semua Service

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

Perhatikan `ledger-consumer` memakai `deploy.replicas: 2` sehingga 3 partition di `payments.transactions` otomatis terbagi ke dua container worker secara paralel:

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

Jalankan seluruh ekosistem dengan satu perintah:

```bash
docker compose up -d --build
docker compose logs -f payment-api ledger-consumer fraud-consumer
```

## Monitoring Consumer Lag dan Kesehatan Cluster

Metrik nomor satu di operasi Kafka produksi adalah **Consumer Lag**:

```bash
# Pantau lag semua Consumer Group
docker exec -it payment_kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:29092 --describe --group ledger-group

docker exec -it payment_kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:29092 --describe --group fraud-group
```

Apa yang wajib dipantau di Prometheus + Grafana (via JMX Exporter / Kafka Exporter):

1. **Consumer Lag per Partition**: jika terus menanjak, artinya consumer kalah cepat dari producer (tambah replika consumer hingga maksimal sejumlah partition, atau optimasi proses DB).
2. **Under-Replicated Partitions (`UnderReplicatedPartitions`)**: harus selalu `0`; nilai > 0 menandakan ada broker/disk bermasalah.
3. **DLT Message Rate (`*.dlt`)**: pasang alert segera bila pesan masuk ke Dead Letter Topic.
4. **Disk Usage & Retention**: pantau kapasitas disk broker agar log segment tidak menghabiskan storage.

## Best Practices Produksi Apache Kafka

- **Cluster Multi-Broker untuk High Availability**: jalankan minimal 3 broker dengan `replication.factor = 3`, `min.insync.replicas = 2`, dan producer `acks = all`.
- **Aktifkan Kompresi Producer (`lz4` atau `snappy`)**: memangkas ukuran jaringan dan disk hingga 60-80% dengan beban CPU yang sangat rendah.
- **Gunakan Schema Registry (Avro / Protobuf)**: mencegah *breaking schema change* antara tim producer dan tim consumer di organisasi besar.
- **Transactional Outbox Pattern**: saat API harus menulis ke PostgreSQL sekaligus menerbitkan event ke Kafka, tulis event ke tabel `outbox` di dalam transaksi DB yang sama lalu relay ke Kafka (misalnya memakai **Debezium CDC**) agar tidak pernah terjadi inkonsistensi *dual-write*.
- **Keamanan Produksi**: aktifkan enkripsi **TLS**, autentikasi **SASL/SCRAM** (atau mTLS), dan **Kafka ACL** dengan hak akses topic minimal per service.

## Referensi Dokumentasi Resmi

- [Kafka Operations & Monitoring Guide](https://kafka.apache.org/documentation/#operations)
- [Kafka Security (TLS, SASL, ACLs)](https://kafka.apache.org/documentation/#security)
- [Debezium Outbox Event Router](https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html)

## Challenge

### Challenge 1: Uji 20 Transaksi Paralel dan Cek Lag + Pembagian Partition

Jalankan full stack dengan `docker compose up -d --build`, kirim 20 transaksi lintas beberapa `account_id`, lalu inspeksi log 2 replika `ledger-consumer` dan cek Consumer Lag kedua grup.

<details>
<summary>Lihat solusi</summary>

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

Log akan menunjukkan 2 replika `ledger-consumer` membagi 3 partition secara otomatis dan semua lag kembali ke `0`, sekaligus `fraud-consumer` memicu `HIGH_VELOCITY_BURST` karena tiap akun menerima 5 transaksi dalam 30 detik!

</details>

### Challenge 2: Simulasi Event Replay pada `fraud-group`

Hentikan `fraud-consumer`, reset offset `fraud-group` ke `--to-earliest`, lalu nyalakan kembali `fraud-consumer` untuk membuktikan seluruh transaksi historis diputar ulang.

<details>
<summary>Lihat solusi</summary>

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

## Ringkasan

- Satu `Dockerfile` multi-stage + `docker-compose.yml` menjalankan Kafka KRaft, Kafka UI, Payment API, 2 replika Ledger Consumer, dan Fraud Consumer secara penuh.
- Pantau **Consumer Lag**, `UnderReplicatedPartitions`, dan volume **DLT** secara berkala.
- Untuk skala produksi, terapkan Replication Factor 3 + `min.insync.replicas=2`, kompresi `lz4`/`snappy`, Schema Registry, Transactional Outbox, serta TLS + SASL/ACL.
