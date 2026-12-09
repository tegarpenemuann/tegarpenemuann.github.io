---
title: "Menjalankan Full Stack di Docker Compose, Monitoring, dan Best Practices Produksi"
---

# Menjalankan Full Stack di Docker Compose, Monitoring, dan Best Practices Produksi

Di bagian penutup seri **RabbitMQ Zero to Hero** ini, kita mengemas seluruh studi kasus e-commerce (**RabbitMQ + Order API + 2 replika Inventory Worker + Notification Worker**) dalam satu `Dockerfile` multi-stage dan `docker-compose.yml`, memantau metrik secara real-time, serta meninjau best practices produksi (Quorum Queues, Auto-Reconnect, dan Prometheus).

## Multi-Stage `Dockerfile` untuk Semua Service

Satu `Dockerfile` dengan build argument `SERVICE` bisa membangun binary untuk `order-api`, `inventory-worker`, maupun `notification-worker`:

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

Perhatikan bagian `inventory-worker` yang memakai `deploy.replicas: 2` (atau `docker compose up --scale inventory-worker=2`) sehingga dua worker langsung berbagi beban antrean secara paralel:

```yaml
services:
  rabbitmq:
    image: rabbitmq:3.13-management-alpine
    container_name: ecommerce_rabbitmq
    restart: unless-stopped
    environment:
      RABBITMQ_DEFAULT_USER: ${RABBITMQ_USER:-admin}
      RABBITMQ_DEFAULT_PASS: ${RABBITMQ_PASS:-secret123}
    ports:
      - "5672:5672"
      - "15672:15672"
    volumes:
      - rabbitmq_data:/var/lib/rabbitmq
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "-q", "ping"]
      interval: 10s
      timeout: 5s
      retries: 10

  order-api:
    build:
      context: .
      args:
        SERVICE: order-api
    depends_on:
      rabbitmq:
        condition: service_healthy
    environment:
      RABBITMQ_URL: amqp://${RABBITMQ_USER:-admin}:${RABBITMQ_PASS:-secret123}@rabbitmq:5672/
    ports:
      - "8080:8080"
    restart: unless-stopped

  inventory-worker:
    build:
      context: .
      args:
        SERVICE: inventory-worker
    depends_on:
      rabbitmq:
        condition: service_healthy
    environment:
      RABBITMQ_URL: amqp://${RABBITMQ_USER:-admin}:${RABBITMQ_PASS:-secret123}@rabbitmq:5672/
    deploy:
      replicas: 2
    restart: unless-stopped

  notification-worker:
    build:
      context: .
      args:
        SERVICE: notification-worker
    depends_on:
      rabbitmq:
        condition: service_healthy
    environment:
      RABBITMQ_URL: amqp://${RABBITMQ_USER:-admin}:${RABBITMQ_PASS:-secret123}@rabbitmq:5672/
    restart: unless-stopped

volumes:
  rabbitmq_data:
```

Jalankan seluruh ekosistem dengan satu perintah:

```bash
docker compose up -d --build
docker compose logs -f order-api inventory-worker notification-worker
```

## Monitoring RabbitMQ (Management UI dan Prometheus)

Metrik terpenting yang wajib kamu pantau di produksi:

1. **Queue Depth (`messages_ready`)**: jika terus menanjak, artinya consumer kalah cepat dari producer (saatnya scale up jumlah replika worker!).
2. **Unacknowledged Messages (`messages_unacknowledged`)**: jika menumpuk mendekati `prefetch * jumlah_worker` dan tidak turun, artinya ada worker yang hang atau lupa memanggil `Ack`/`Nack`.
3. **DLQ Count (`*.dlq`)**: idealnya selalu `0`; pasang alert segera bila ada pesan masuk DLQ.
4. **Memory & Disk Alarm**: RabbitMQ otomatis memblokir semua publisher jika RAM melewati high watermark atau disk hampir penuh.

RabbitMQ sudah membawa plugin Prometheus bawaan! Aktifkan dengan perintah:

```bash
docker exec -it ecommerce_rabbitmq rabbitmq-plugins enable rabbitmq_prometheus
```

Setelah aktif, endpoint metrik Prometheus otomatis tersedia di port `15692` (`/metrics`) dan siap ditarik ke Grafana dashboard resmi RabbitMQ.

## Best Practices Produksi RabbitMQ

- **Gunakan Quorum Queues untuk High Availability**: di cluster multi-node, pakai `x-queue-type: quorum` (berbasis algoritma Raft) alih-alih classic mirrored queues yang sudah deprecated.
- **Pisahkan Koneksi Publisher dan Consumer**: saat broker mengaktifkan TCP backpressure akibat memory alarm, koneksi publisher diblokir; jika consumer berbagi koneksi yang sama, consumer ikut macet dan tidak bisa menguras antrean!
- **Tangani Auto-Reconnect (`NotifyClose`)**: di kode Go produksi, dengarkan `conn.NotifyClose(make(chan *amqp.Error))` untuk membuka ulang koneksi dan mendaftarkan ulang consumer secara otomatis bila jaringan terputus sementara.
- **Batasi Ukuran Payload**: simpan file gambar/PDF di Object Storage (S3/MinIO), lalu kirim **URL atau ID-nya saja** di dalam pesan RabbitMQ (jangan kirim file 10 MB ke dalam antrean!).
- **Aktifkan TLS (`amqps://`)** dan user khusus per service dengan izin vhost minimal di produksi.

## Referensi Dokumentasi Resmi

- [RabbitMQ Production Checklist](https://www.rabbitmq.com/docs/production-checklist)
- [Quorum Queues Documentation](https://www.rabbitmq.com/docs/quorum-queues)
- [Monitoring RabbitMQ with Prometheus & Grafana](https://www.rabbitmq.com/docs/prometheus)

## Challenge

### Challenge 1: Uji Scale Worker di Docker Compose

Jalankan stack penuh dengan `docker compose up -d --build`, lalu kirim 10 request `POST /api/v1/orders` berurutan dan perhatikan log dua replika `inventory-worker` yang saling membagi pesan.

<details>
<summary>Lihat solusi</summary>

```bash
docker compose up -d --build

for i in $(seq 1 10); do
  curl -s -X POST http://localhost:8080/api/v1/orders \
    -H "Content-Type: application/json" \
    -d "{\"customer_email\":\"user${i}@example.com\",\"product_sku\":\"LAPTOP-PRO-14\",\"quantity\":1,\"total_amount\":18500000}"
  echo ""
done

docker compose logs inventory-worker
```

Log akan menunjukkan `ecommerce-rabbitmq-inventory-worker-1` dan `ecommerce-rabbitmq-inventory-worker-2` memproses order secara bergantian, dan setelah stok 10 habis, order berikutnya otomatis menghasilkan status `OUT_OF_STOCK`.

</details>

### Challenge 2: Aktifkan Plugin Prometheus dan Cek Metrik

Aktifkan `rabbitmq_prometheus` di container `ecommerce_rabbitmq` lalu uji apakah endpoint `/metrics` merespons dari dalam container.

<details>
<summary>Lihat solusi</summary>

```bash
docker exec -it ecommerce_rabbitmq rabbitmq-plugins enable rabbitmq_prometheus
docker exec -it ecommerce_rabbitmq wget -qO- http://localhost:15692/metrics | head -n 20
```

</details>

## Ringkasan

- Satu `Dockerfile` multi-stage + `docker-compose.yml` menjalankan RabbitMQ, Order API, 2 replika Inventory Worker, dan Notification Worker secara otomatis dengan `service_healthy`.
- Pantau `messages_ready`, `messages_unacknowledged`, dan jumlah pesan di `*.dlq` lewat Management UI maupun Prometheus/Grafana.
- Untuk skala produksi, terapkan Quorum Queues, pisahkan koneksi publisher vs consumer, tambahkan auto-reconnect, dan gunakan TLS (`amqps://`).
