---
title: "Exchanges, Bindings, and Routing Keys: Direct, Fanout, Topic, and Headers"
---

# Exchanges, Bindings, and Routing Keys: Direct, Fanout, Topic, and Headers

In RabbitMQ, a Producer **never publishes directly to a Queue** (in part 02, `""` actually used the *default direct exchange*). Understanding the 4 **Exchange** types is the key to designing an event-driven architecture where a single business event (like `order.created`) triggers multiple independent services at once.

## Comparing the 4 Exchange Types

| Exchange Type | Routing Behavior | Real-World Use Case |
|---|---|---|
| **Direct** | Matches `routing key` identically (`exact match`) | Specific background jobs such as `pdf.generate` or `email.otp` |
| **Fanout** | Broadcasts a copy of the message to **every** bound queue (ignores routing key) | Cache invalidation broadcasts, live feeds, or global audit logs |
| **Topic** | Matches dot-delimited `routing key` patterns using `*` and `#` wildcards | Microservices domain events (`order.created`, `order.paid`, `payment.failed`) |
| **Headers** | Matches attributes in the `amqp.Table` headers (`x-match: all/any`) | Complex routing based on non-string metadata such as version or region |

## How Wildcards Work in a Topic Exchange

In a **Topic Exchange**, routing keys are separated by dots (for example `<domain>.<event>.<detail>`):

- `*` (star) matches **exactly one word**.
- `#` (hash) matches **zero or more words**.

Example bindings on the `ecommerce.events` exchange:

- Queue `inventory.events` bound with `order.created` -> receives only order creation events.
- Queue `notification.events` bound with `order.*` -> receives `order.created`, `order.paid`, and `order.cancelled`.
- Queue `audit.all` bound with `#` -> captures **every** event from any domain for an audit trail.

```text
                       +---> [ binding: order.created ] ---> Queue: inventory.events
Producer               |
(key: order.created) --+---> [ binding: order.* ]       ---> Queue: notification.events
  -> Topic Exchange    |
  (ecommerce.events)   +---> [ binding: # ]             ---> Queue: audit.all
```

One message published by the Producer is automatically copied by RabbitMQ into three separate queues, allowing each service to process and scale independently!

## Implementing a Topic Exchange in Go

Declaring a Topic Exchange, Queue, and Binding:

```go
// 1. Declare a durable Topic Exchange
err := ch.ExchangeDeclare(
	"ecommerce.events", // exchange name
	"topic",            // type: direct | fanout | topic | headers
	true,               // durable
	false,              // autoDelete
	false,              // internal
	false,              // noWait
	nil,
)
if err != nil {
	log.Fatalf("failed to declare exchange: %v", err)
}

// 2. Declare the notification service queue
q, err := ch.QueueDeclare("notification.events", true, false, false, false, nil)
if err != nil {
	log.Fatalf("failed to declare queue: %v", err)
}

// 3. Bind the queue to the exchange with a routing key pattern
err = ch.QueueBind(
	q.Name,             // queue name
	"order.*",          // binding key pattern
	"ecommerce.events", // exchange name
	false,
	nil,
)
if err != nil {
	log.Fatalf("failed to bind queue: %v", err)
}
```

And when the Producer publishes an event:

```go
err = ch.PublishWithContext(
	ctx,
	"ecommerce.events", // exchange
	"order.created",    // routing key
	false,
	false,
	amqp.Publishing{
		DeliveryMode: amqp.Persistent,
		ContentType:  "application/json",
		Body:         payloadBytes,
	},
)
```

## Official Documentation References

- [RabbitMQ Tutorial: Publish/Subscribe (Fanout)](https://www.rabbitmq.com/tutorials/tutorial-three-go)
- [RabbitMQ Tutorial: Routing (Direct)](https://www.rabbitmq.com/tutorials/tutorial-four-go)
- [RabbitMQ Tutorial: Topics (Topic Exchange)](https://www.rabbitmq.com/tutorials/tutorial-five-go)

## Challenges

### Challenge 1: Predict Topic Exchange Routing Matches

Suppose a Topic Exchange has these bindings:
- Queue A: `order.*`
- Queue B: `*.failed`
- Queue C: `order.#`

Which queues receive messages with routing keys `order.payment.failed` and `order.failed`?

<details>
<summary>Show solution</summary>

- **`order.payment.failed`** (3 words):
  - Queue A (`order.*`): no match (expects 2 words).
  - Queue B (`*.failed`): no match (expects 2 words).
  - Queue C (`order.#`): **matches** (`#` matches `payment.failed`).
- **`order.failed`** (2 words):
  - Queue A (`order.*`): **matches**.
  - Queue B (`*.failed`): **matches**.
  - Queue C (`order.#`): **matches**.

</details>

### Challenge 2: Add an Audit Queue That Captures All Events

Write Go code to declare an `audit.all` queue bound to `ecommerce.events` with the `#` wildcard binding key.

<details>
<summary>Show solution</summary>

```go
auditQ, err := ch.QueueDeclare("audit.all", true, false, false, false, nil)
if err != nil {
	return err
}
if err := ch.QueueBind(auditQ.Name, "#", "ecommerce.events", false, nil); err != nil {
	return err
}
```

</details>

## Summary

- Exchanges decouple producers from destination queues so your messaging topology can evolve without changing producer code.
- **Topic Exchange** is the most flexible option for event-driven architectures using `<domain>.<event>` naming with `*` and `#` wildcards.
- A single business event can fan out into multiple independent service queues at once (such as Inventory, Notification, and Audit).

Next: [Message Reliability: Manual ACK, NACK, Prefetch (QoS), and Publisher Confirms](/en/blog/rabbitmq-dasar-04-ack-qos-reliability).
