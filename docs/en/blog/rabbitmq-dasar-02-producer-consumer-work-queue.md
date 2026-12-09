---
title: "Producers, Consumers, and Work Queues with Go (amqp091-go)"
---

# Producers, Consumers, and Work Queues with Go (amqp091-go)

With RabbitMQ running in Docker Compose, we are ready to write **Producer** and **Consumer** programs using the official Go client **`github.com/rabbitmq/amqp091-go`**, and practice the **Work Queue (Competing Consumers)** pattern to distribute heavy jobs across multiple workers in parallel.

## Setting Up the Go Project and `amqp091-go`

Create a project directory and install the official RabbitMQ Go library:

```bash
mkdir learn-rabbitmq-go
cd learn-rabbitmq-go
go mod init github.com/username/learn-rabbitmq-go
go get github.com/rabbitmq/amqp091-go
```

Important connection architecture notes:

- **Connection (`*amqp.Connection`)**: a single TCP connection to RabbitMQ (keep one long-lived connection per process/service; never dial a new connection per HTTP request!).
- **Channel (`*amqp.Channel`)**: a lightweight virtual channel inside the TCP connection. Note that a single `*amqp.Channel` is **not thread-safe** for concurrent goroutines; give each goroutine/worker its own channel or synchronize publishing with a mutex.

## Building the Producer (`cmd/producer/main.go`)

This producer declares a **durable** queue named `email.jobs` (`durable: true`) and sends messages with `DeliveryMode: amqp.Persistent` so jobs survive a RabbitMQ container restart:

```go
package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
)

func main() {
	url := os.Getenv("RABBITMQ_URL")
	if url == "" {
		url = "amqp://admin:secret123@localhost:5672/"
	}

	conn, err := amqp.Dial(url)
	if err != nil {
		log.Fatalf("failed to connect to RabbitMQ: %v", err)
	}
	defer conn.Close()

	ch, err := conn.Channel()
	if err != nil {
		log.Fatalf("failed to open channel: %v", err)
	}
	defer ch.Close()

	q, err := ch.QueueDeclare(
		"email.jobs", // name
		true,         // durable: survives broker restart
		false,        // autoDelete
		false,        // exclusive
		false,        // noWait
		nil,          // args
	)
	if err != nil {
		log.Fatalf("failed to declare queue: %v", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	for i := 1; i <= 10; i++ {
		body := fmt.Sprintf(`{"job_id": %d, "to": "user%d@example.com"}`, i, i)
		err = ch.PublishWithContext(
			ctx,
			"",     // default exchange
			q.Name, // routing key = queue name
			false,  // mandatory
			false,  // immediate
			amqp.Publishing{
				DeliveryMode: amqp.Persistent,
				ContentType:  "application/json",
				Body:         []byte(body),
			},
		)
		if err != nil {
			log.Fatalf("failed to publish job %d: %v", i, err)
		}
		log.Printf("[Producer] sent: %s", body)
	}
}
```

## Building the Consumer / Work Queue (`cmd/worker/main.go`)

Now run two worker terminals at the same time to watch RabbitMQ split all 10 jobs evenly across workers (the **Competing Consumers** pattern):

```go
package main

import (
	"log"
	"os"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
)

func main() {
	url := os.Getenv("RABBITMQ_URL")
	if url == "" {
		url = "amqp://admin:secret123@localhost:5672/"
	}

	conn, err := amqp.Dial(url)
	if err != nil {
		log.Fatalf("failed to connect to RabbitMQ: %v", err)
	}
	defer conn.Close()

	ch, err := conn.Channel()
	if err != nil {
		log.Fatalf("failed to open channel: %v", err)
	}
	defer ch.Close()

	q, err := ch.QueueDeclare("email.jobs", true, false, false, false, nil)
	if err != nil {
		log.Fatalf("failed to declare queue: %v", err)
	}

	// Fair dispatch: send only 1 unacked message to a worker at a time
	if err := ch.Qos(1, 0, false); err != nil {
		log.Fatalf("failed to set QoS: %v", err)
	}

	msgs, err := ch.Consume(
		q.Name,
		"",    // auto-generated consumer tag
		false, // autoAck = false (manual ACK!)
		false, // exclusive
		false, // noLocal
		false, // noWait
		nil,
	)
	if err != nil {
		log.Fatalf("failed to register consumer: %v", err)
	}

	log.Println("[Worker] waiting for jobs on email.jobs...")
	for msg := range msgs {
		log.Printf("[Worker] processing: %s", string(msg.Body))
		time.Sleep(1 * time.Second) // simulate sending email
		log.Printf("[Worker] done: %s", string(msg.Body))
		_ = msg.Ack(false)
	}
}
```

Start two workers in two separate terminals, then run the producer in a third terminal:

```bash
# Terminal 1
go run ./cmd/worker

# Terminal 2
go run ./cmd/worker

# Terminal 3
go run ./cmd/producer
```

Notice how all 10 jobs finish in roughly 5 seconds instead of 10 seconds because the workload is split evenly across both workers!

## Official Documentation References

- [RabbitMQ Tutorial: Work Queues (Go)](https://www.rabbitmq.com/tutorials/tutorial-two-go)
- [`github.com/rabbitmq/amqp091-go` Reference](https://pkg.go.dev/github.com/rabbitmq/amqp091-go)

## Challenges

### Challenge 1: Verify Message Durability Across a RabbitMQ Restart

Stop all workers, run `go run ./cmd/producer` so 10 messages wait in `email.jobs`, restart the broker with `docker compose restart rabbitmq`, and verify whether all 10 messages remain in the queue.

<details>
<summary>Show solution</summary>

```bash
go run ./cmd/producer
docker compose restart rabbitmq
docker exec -it learn_rabbitmq rabbitmqctl list_queues name messages_ready
```

Because the queue uses `durable: true` and messages use `DeliveryMode: amqp.Persistent`, all 10 messages survive the container restart intact.

</details>

### Challenge 2: Simulate a Worker Crash Mid-Job

Start 2 workers, run the producer, and immediately press `Ctrl+C` on Worker 1 while it is processing a message. Observe what happens to that in-flight message.

<details>
<summary>Show solution</summary>

Because we set `autoAck: false` (manual ACK), RabbitMQ detects that Worker 1 closed its connection before sending `Ack(false)` and automatically redelivers the unfinished message to Worker 2 so zero jobs are lost.

</details>

## Summary

- `amqp091-go` is the official Go client for RabbitMQ.
- Combining `durable: true` on queues with `amqp.Persistent` on messages keeps queued jobs safe across broker restarts.
- The Work Queue pattern (multiple workers on one queue + `Qos(1)` + manual `Ack`) makes horizontal scaling of background processing straightforward.

Next: [Exchanges, Bindings, and Routing Keys: Direct, Fanout, Topic, and Headers](/en/blog/rabbitmq-dasar-03-exchange-routing).
