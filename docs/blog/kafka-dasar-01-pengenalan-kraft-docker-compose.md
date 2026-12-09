---
title: "Pengenalan Apache Kafka: Event Streaming, KRaft Mode, dan Setup Docker Compose"
---

# Pengenalan Apache Kafka: Event Streaming, KRaft Mode, dan Setup Docker Compose

Saat sistem skala besar perlu memproses jutaan event transaksi, log aktivitas, atau analitik real-time per detik sekaligus menyimpan riwayat event agar bisa diputar ulang (*replay*), message queue tradisional saja tidak cukup. Di seri 8 bagian zero to hero ini, kita belajar **Apache Kafka** mode modern **KRaft (tanpa ZooKeeper)** dijalankan di **Docker Compose**, mulai dari konsep dasar hingga membangun **studi kasus nyata Payment Transaction & Real-Time Fraud Detection Streaming** menggunakan Go (`segmentio/kafka-go`).

## Apa Itu Apache Kafka dan Bedanya dengan RabbitMQ?

**Apache Kafka** adalah **distributed event streaming platform** berbasis *append-only commit log* yang persisten di disk. Berbeda dengan message queue tradisional yang langsung menghapus pesan setelah dikonsumsi, Kafka **menyimpan seluruh event sesuai retention policy** (misalnya 7 hari atau selamanya) sehingga banyak layanan independen bisa membaca aliran data yang sama dengan kecepatannya masing-masing!

Perbandingan praktis kapan memilih Kafka vs RabbitMQ:

| Aspek | Apache Kafka | RabbitMQ |
|---|---|---|
| Model dasar | Distributed Append-Only Log (Pull-based) | Smart Broker / Message Queue (Push-based) |
| Setelah pesan dibaca | Tetap tersimpan sampai retention habis (bisa **replay**!) | Dihapus dari queue setelah di-ACK |
| Routing kompleks | Sederhana berbasis Topic + Partition Key | Sangat fleksibel (Direct, Topic, Fanout, Headers) |
| Throughput & skala | Sangat tinggi (jutaan event/detik, horizontal via partition) | Tinggi (puluhan-ratusan ribu pesan/detik) |
| Studi kasus ideal | Event streaming, transaksi finansial, CDC, analitik, audit log | Background jobs, task queue, retry delay per pesan |

## Konsep Inti Kafka dan KRaft Mode

- **Event / Record**: satu unit data berisi `Key`, `Value`, `Timestamp`, dan `Headers`.
- **Topic**: kategori atau aliran log tempat event ditulis (contoh: `payments.transactions`).
- **Partition**: pecahan fisik sebuah Topic yang memungkinkan penulisan dan pembacaan paralel; urutan pesan dijamin **100% berurutan di dalam satu partition**.
- **Offset**: nomor urut unik (0, 1, 2, ...) untuk setiap pesan di dalam satu partition.
- **KRaft (Kafka Raft)**: sejak Kafka 3.3+, metadata cluster dikelola langsung oleh Kafka sendiri memakai konsensus Raft sehingga **tidak lagi membutuhkan ZooKeeper**.

## Menjalankan Kafka (KRaft) dan Kafka UI dengan Docker Compose

Gunakan image resmi **`apache/kafka:3.8.0`** bersama **Kafka UI** (`provectuslabs/kafka-ui`) agar kamu bisa memantau topic, partition, pesan, dan consumer lag lewat browser di `http://localhost:8090`.

Buat file `docker-compose.yml`:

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

Perhatikan dua listener penting pada konfigurasi di atas:
- `kafka:29092`: dipakai oleh container lain di dalam jaringan Docker (seperti `kafka-ui` atau service Go di Docker Compose).
- `localhost:9092`: dipakai oleh aplikasi Go yang kamu jalankan langsung dari terminal host.

Jalankan stack dan cek statusnya:

```bash
docker compose up -d
docker compose ps
```

Buka Kafka UI di `http://localhost:8090`.

## Uji Topic, Producer, dan Consumer via CLI

Buat topic `demo.events` dengan 3 partition:

```bash
docker exec -it learn_kafka /opt/kafka/bin/kafka-topics.sh \
  --bootstrap-server localhost:29092 \
  --create --topic demo.events \
  --partitions 3 --replication-factor 1
```

Buka dua terminal: satu untuk consumer (`--from-beginning`), satu untuk producer:

```bash
# Terminal 1: Consumer membaca dari offset 0
docker exec -it learn_kafka /opt/kafka/bin/kafka-console-consumer.sh \
  --bootstrap-server localhost:29092 \
  --topic demo.events \
  --from-beginning \
  --property print.partition=true \
  --property print.offset=true

# Terminal 2: Producer mengirim pesan
docker exec -it learn_kafka /opt/kafka/bin/kafka-console-producer.sh \
  --bootstrap-server localhost:29092 \
  --topic demo.events
```

Ketik beberapa baris pesan di Terminal 2 lalu lihat pesan langsung muncul di Terminal 1 lengkap dengan nomor `Partition` dan `Offset`-nya!

## Referensi Dokumentasi Resmi

- [Dokumentasi Resmi Apache Kafka](https://kafka.apache.org/documentation/)
- [Apache Kafka Quickstart (KRaft Mode)](https://kafka.apache.org/quickstart)
- [Official `apache/kafka` Docker Image](https://hub.docker.com/r/apache/kafka)

## Challenge

### Challenge 1: Buat Topic `payments.transactions` dan Inspeksi Detailnya

Buat topic `payments.transactions` dengan 3 partition dan retention 7 hari (`604800000` ms), lalu cek detail konfigurasi dan leader tiap partition memakai `--describe`.

<details>
<summary>Lihat solusi</summary>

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

### Challenge 2: Kenapa Kita Mengatur `KAFKA_AUTO_CREATE_TOPICS_ENABLE: "false"`?

Jelaskan bahaya membiarkan auto-create topic aktif di lingkungan tim maupun produksi.

<details>
<summary>Lihat solusi</summary>

Jika auto-create aktif, typo kecil pada nama topic di kode producer (misal `payment.transaction` tanpa `s`) akan diam-diam membuat topic baru ber-partition 1 dengan konfigurasi default, sehingga consumer tidak pernah menerima pesan tersebut dan data tercecer di topic yang salah. Mematikannya memaksa semua topic dideklarasikan secara eksplisit dan terkontrol.

</details>

## Ringkasan

- Apache Kafka adalah platform event streaming berbasis append-only log persisten yang mendukung banyak consumer independen dan replay event.
- Mode **KRaft** menghilangkan kebutuhan ZooKeeper sehingga setup Docker Compose dengan `apache/kafka:3.8.0` menjadi ringan dan modern.
- Memisahkan listener internal (`kafka:29092`) dan host (`localhost:9092`) mencegah masalah koneksi saat mencampur container Docker dan aplikasi lokal.

Lanjut ke [Topic, Partition, Offset, Consumer Group, dan Rebalancing](/blog/kafka-dasar-02-topic-partition-offset-consumer-group).
