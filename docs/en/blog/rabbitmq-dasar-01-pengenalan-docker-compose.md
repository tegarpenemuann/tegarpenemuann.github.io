---
title: "Getting Started with RabbitMQ: Message Broker Concepts and Docker Compose Setup"
---

# Getting Started with RabbitMQ: Message Broker Concepts and Docker Compose Setup

In real-world backend applications, not every operation belongs synchronously inside a single HTTP request. Sending emails, processing images, generating reports, or synchronizing stock across services can make API responses slow and fragile whenever a downstream service goes down. In this 8-part zero to hero series, we learn **RabbitMQ** running on **Docker Compose**, going from core concepts to building a **real-world e-commerce order processing case study** (Order API, Inventory Worker, Notification Worker, Retry Queue, and Dead Letter Queue).

## Why Do We Need a Message Broker?

Imagine a `POST /orders` endpoint that performs 4 tasks synchronously:

1. Saving the order to the database (20 ms)
2. Reserving stock in the inventory service (80 ms)
3. Sending an invoice email through a third-party SMTP provider (1,500 ms)
4. Sending a push or WhatsApp notification (600 ms)

If the email provider becomes slow or unreachable, the entire user checkout fails! With **RabbitMQ**, the `Order API` only saves the order and publishes an `order.created` event to the broker (~2 ms), then responds immediately to the user. Background workers pick up and process those heavy tasks asynchronously and reliably.

Key benefits of RabbitMQ:

- **Service decoupling**: producers do not need to know how many consumers are listening to an event.
- **Traffic spike buffering**: during a flash sale with thousands of requests per second, messages wait neatly in queues while workers process them at a sustainable pace.
- **Reliability and retries**: messages persist to disk and can be automatically retried if a worker hits a temporary failure.

## Core AMQP Concepts in RabbitMQ

Message flow in RabbitMQ follows the **AMQP 0-9-1** protocol:

```text
Producer --> [ Exchange ] --(Binding + Routing Key)--> [ Queue ] --> Consumer
```

- **Producer**: an application that publishes messages.
- **Exchange**: the post office that receives messages from producers and decides which queues should receive them.
- **Binding**: a rule connecting an Exchange to a Queue (often using a `routing key`).
- **Queue**: a buffer that stores messages until a consumer picks them up and acknowledges completion.
- **Consumer**: a worker that receives and processes messages from a queue.
- **Virtual Host (`vhost`)**: a logical isolation boundary (similar to a namespace) used to separate environments or applications inside one RabbitMQ server.

## Running RabbitMQ with Docker Compose

Use the official `rabbitmq:3.13-management-alpine` image, which bundles the **Management Web UI** plugin on port `15672` alongside the AMQP port `5672`.

Create a `docker-compose.yml` file:

```yaml
services:
  rabbitmq:
    image: rabbitmq:3.13-management-alpine
    container_name: learn_rabbitmq
    restart: unless-stopped
    environment:
      RABBITMQ_DEFAULT_USER: ${RABBITMQ_USER:-admin}
      RABBITMQ_DEFAULT_PASS: ${RABBITMQ_PASS:-secret123}
      RABBITMQ_DEFAULT_VHOST: ${RABBITMQ_VHOST:-/}
    ports:
      - "5672:5672"     # AMQP protocol port (for apps/workers)
      - "15672:15672"   # Management Web UI & HTTP API port
    volumes:
      - rabbitmq_data:/var/lib/rabbitmq
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "-q", "ping"]
      interval: 10s
      timeout: 5s
      retries: 10

volumes:
  rabbitmq_data:
```

Start RabbitMQ and confirm its status becomes `healthy`:

```bash
docker compose up -d rabbitmq
docker compose ps
```

Open your browser to `http://localhost:15672` and sign in with `admin` / `secret123`.

## Exploring the Management UI and `rabbitmqctl`

In the Management UI (`http://localhost:15672`), you can inspect:

- **Overview**: live graphs of incoming/outgoing message rates (`Message rates`) and ready/unacked totals.
- **Connections & Channels**: active client applications connected to the broker.
- **Exchanges & Queues**: create resources, send test messages manually (**Publish message**), and peek at message payloads (**Get messages**).

You can also inspect broker state via the CLI inside the container:

```bash
docker exec -it learn_rabbitmq rabbitmq-diagnostics status
docker exec -it learn_rabbitmq rabbitmqctl list_queues name messages_ready messages_unacknowledged
```

## Official Documentation References

- [RabbitMQ Official Documentation](https://www.rabbitmq.com/docs)
- [AMQP 0-9-1 Model Explained](https://www.rabbitmq.com/tutorials/amqp-concepts)
- [RabbitMQ Official Docker Image](https://hub.docker.com/_/rabbitmq)

## Challenges

### Challenge 1: Publish and Read a Message via the Management UI

Once `docker compose up -d rabbitmq` is running, open the Management UI (`http://localhost:15672`), create a queue named `hello.queue`, send the text payload `"Hello from Management UI"` via **Publish message**, and then consume it via **Get messages**.

<details>
<summary>Show solution</summary>

1. Open the **Queues and Streams** tab -> **Add a new queue** -> set Name to `hello.queue`, Durability to `Durable`, then click **Add queue**.
2. Click `hello.queue` -> expand **Publish message** -> enter Payload `Hello from Management UI` -> click **Publish message**.
3. Expand **Get messages** -> choose Ack Mode `Ack message requeue false` -> click **Get Message(s)** to read and consume the message.

</details>

### Challenge 2: List Queues with `rabbitmqctl`

Run a Docker command to display every queue along with its ready message count (`messages_ready`) and unacknowledged count (`messages_unacknowledged`).

<details>
<summary>Show solution</summary>

```bash
docker exec -it learn_rabbitmq rabbitmqctl list_queues name durable messages_ready messages_unacknowledged
```

</details>

## Summary

- RabbitMQ decouples producers and consumers through the `Producer -> Exchange -> Queue -> Consumer` model.
- The `rabbitmq:3.13-management-alpine` image provides AMQP (`5672`), the Management UI (`15672`), and a built-in healthcheck via Docker Compose.
- The `rabbitmq_data` volume preserves durable queue metadata and persistent messages across container restarts.

Next: [Producers, Consumers, and Work Queues with Go (amqp091-go)](/en/blog/rabbitmq-dasar-02-producer-consumer-work-queue).
