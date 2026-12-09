---
title: "Running the Full Stack in Docker Compose, Monitoring, and Production Best Practices"
---

# Running the Full Stack in Docker Compose, Monitoring, and Production Best Practices

In the final part of this **RabbitMQ Zero to Hero** series, we package our entire e-commerce case study (**RabbitMQ + Order API + 2 replicas of Inventory Worker + Notification Worker**) into a single multi-stage `Dockerfile` and `docker-compose.yml`, monitor live metrics, and review production best practices (Quorum Queues, Auto-Reconnect, and Prometheus).

## Multi-Stage `Dockerfile` for Every Service

A single `Dockerfile` parameterized by the `SERVICE` build arg builds binaries for `order-api`, `inventory-worker`, and `notification-worker`:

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

Notice how `inventory-worker` sets `deploy.replicas: 2` (or run `docker compose up --scale inventory-worker=2`) so two worker instances immediately share the queue workload in parallel:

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

Launch the entire ecosystem with one command:

```bash
docker compose up -d --build
docker compose logs -f order-api inventory-worker notification-worker
```

## Monitoring RabbitMQ (Management UI and Prometheus)

The most critical production metrics to watch:

1. **Queue Depth (`messages_ready`)**: if it keeps climbing, consumers are falling behind producers (time to scale up worker replicas!).
2. **Unacknowledged Messages (`messages_unacknowledged`)**: if it sticks near `prefetch * worker_count` without dropping, a worker may be hung or missing an `Ack`/`Nack` call.
3. **DLQ Count (`*.dlq`)**: ideally always `0`; trigger an alert immediately whenever a message lands in any DLQ.
4. **Memory & Disk Alarms**: RabbitMQ automatically blocks all publishers when RAM crosses the high watermark or free disk space drops too low.

RabbitMQ ships with a built-in Prometheus plugin! Enable it with:

```bash
docker exec -it ecommerce_rabbitmq rabbitmq-plugins enable rabbitmq_prometheus
```

Once enabled, the Prometheus metrics endpoint is exposed on port `15692` (`/metrics`) and ready to scrape into official RabbitMQ Grafana dashboards.

## RabbitMQ Production Best Practices

- **Use Quorum Queues for High Availability**: in multi-node clusters, declare `x-queue-type: quorum` (Raft-based replication) instead of deprecated classic mirrored queues.
- **Separate Publisher and Consumer Connections**: when the broker applies TCP backpressure during a memory alarm, publisher connections are blocked; if consumers share the same TCP connection, they freeze too and cannot drain the queues!
- **Handle Auto-Reconnect (`NotifyClose`)**: in production Go services, listen on `conn.NotifyClose(make(chan *amqp.Error))` to redial and re-register consumers automatically after transient network drops.
- **Keep Payloads Small**: store images or PDFs in Object Storage (S3/MinIO) and publish only the **URL or object ID** inside the RabbitMQ message (never push 10 MB files through a queue!).
- **Enable TLS (`amqps://`)** and dedicate per-service users with minimal vhost permissions in production.

## Official Documentation References

- [RabbitMQ Production Checklist](https://www.rabbitmq.com/docs/production-checklist)
- [Quorum Queues Documentation](https://www.rabbitmq.com/docs/quorum-queues)
- [Monitoring RabbitMQ with Prometheus & Grafana](https://www.rabbitmq.com/docs/prometheus)

## Challenges

### Challenge 1: Test Scaled Workers in Docker Compose

Start the full stack with `docker compose up -d --build`, send 10 consecutive `POST /api/v1/orders` requests, and watch the logs of both `inventory-worker` replicas sharing the queue.

<details>
<summary>Show solution</summary>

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

The logs show `ecommerce-rabbitmq-inventory-worker-1` and `ecommerce-rabbitmq-inventory-worker-2` taking turns processing orders, and once all 10 units are reserved, subsequent orders emit `OUT_OF_STOCK`.

</details>

### Challenge 2: Enable the Prometheus Plugin and Inspect Metrics

Enable `rabbitmq_prometheus` inside `ecommerce_rabbitmq` and verify that the `/metrics` endpoint responds from inside the container.

<details>
<summary>Show solution</summary>

```bash
docker exec -it ecommerce_rabbitmq rabbitmq-plugins enable rabbitmq_prometheus
docker exec -it ecommerce_rabbitmq wget -qO- http://localhost:15692/metrics | head -n 20
```

</details>

## Summary

- One multi-stage `Dockerfile` + `docker-compose.yml` brings up RabbitMQ, Order API, 2 replicas of Inventory Worker, and Notification Worker cleanly with `service_healthy`.
- Track `messages_ready`, `messages_unacknowledged`, and `*.dlq` counts via the Management UI or Prometheus/Grafana.
- For production deployments, adopt Quorum Queues, separate publisher/consumer TCP connections, add auto-reconnect, and secure connections with TLS (`amqps://`).
