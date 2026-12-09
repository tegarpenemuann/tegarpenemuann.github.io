---
title: "Dead Letter Exchanges (DLX), Dead Letter Queues (DLQ), and TTL Retry Strategies"
---

# Dead Letter Exchanges (DLX), Dead Letter Queues (DLQ), and TTL Retry Strategies

What should happen when a worker fails to send an email because the SMTP server times out for 15 seconds? Calling `Nack(false, true)` immediately would retry the message thousands of times in a single second! Dropping the message outright would lose the customer's email! In this part we build the industry-standard RabbitMQ resilience pattern: a **Delayed Retry Queue using TTL + Dead Letter Exchange (DLX) + Dead Letter Queue (DLQ)**.

## How DLX and Delayed Retries Work

RabbitMQ automatically routes a message to a **Dead Letter Exchange (DLX)** when:

1. A consumer calls `msg.Nack(false, false)` or `msg.Reject(false)`.
2. The message's **TTL (Time-To-Live)** expires inside a queue.
3. The queue exceeds its configured length limit (`x-max-length`).

We combine rules (1) and (2) to build automatic delayed retries without blocking workers:

```text
1. Message enters Main Queue (notification.order_created)
        |
   (Worker hits transient error -> Nack(requeue=false))
        |
        v
2. DLX routes to Retry Queue (notification.retry, TTL = 5 seconds)
        |
   (After 5s TTL expires -> dead-lettered back to Main Exchange)
        |
        v
3. Returns to Main Queue (2nd, 3rd attempt)
        |
   (If failed >= 3 times -> Worker publishes to DLQ and Acks)
        |
        v
4. Dead Letter Queue (notification.dlq) for inspection / manual replay
```

## Implementing Main + Retry + DLQ Topology in Go

Declare the queues with `x-dead-letter-exchange` and `x-message-ttl` arguments:

```go
package broker

import amqp "github.com/rabbitmq/amqp091-go"

const (
	MainExchange  = "ecommerce.events"
	RetryExchange = "ecommerce.retry"
	DLXExchange   = "ecommerce.dlx"
)

func DeclareRetryableQueue(
	ch *amqp.Channel,
	queueName string,
	routingKey string,
	retryTTLms int32,
) error {
	// 1. Ensure Main, Retry, and DLX Exchanges exist
	for _, ex := range []struct{ name, kind string }{
		{MainExchange, "topic"},
		{RetryExchange, "direct"},
		{DLXExchange, "direct"},
	} {
		if err := ch.ExchangeDeclare(ex.name, ex.kind, true, false, false, false, nil); err != nil {
			return err
		}
	}

	retryQueue := queueName + ".retry"
	dlqQueue := queueName + ".dlq"

	// 2. Main Queue: on Nack(false, false), route to RetryExchange
	if _, err := ch.QueueDeclare(queueName, true, false, false, false, amqp.Table{
		"x-dead-letter-exchange":    RetryExchange,
		"x-dead-letter-routing-key": retryQueue,
	}); err != nil {
		return err
	}
	if err := ch.QueueBind(queueName, routingKey, MainExchange, false, nil); err != nil {
		return err
	}

	// 3. Retry Queue: hold for retryTTLms, then dead-letter back to MainExchange
	if _, err := ch.QueueDeclare(retryQueue, true, false, false, false, amqp.Table{
		"x-message-ttl":             retryTTLms,
		"x-dead-letter-exchange":    MainExchange,
		"x-dead-letter-routing-key": routingKey,
	}); err != nil {
		return err
	}
	if err := ch.QueueBind(retryQueue, retryQueue, RetryExchange, false, nil); err != nil {
		return err
	}

	// 4. Dead Letter Queue (final parking spot for permanently failed messages)
	if _, err := ch.QueueDeclare(dlqQueue, true, false, false, false, nil); err != nil {
		return err
	}
	return ch.QueueBind(dlqQueue, dlqQueue, DLXExchange, false, nil)
}
```

## Counting Retries from the `x-death` Header

Every time RabbitMQ dead-letters a message, the broker automatically records history metadata inside the **`x-death`** header. We read its `count` field to enforce a retry cap (for example, 3 retries):

```go
func RetryCount(headers amqp.Table) int64 {
	if headers == nil {
		return 0
	}
	deaths, ok := headers["x-death"].([]any)
	if !ok || len(deaths) == 0 {
		return 0
	}
	first, ok := deaths[0].(amqp.Table)
	if !ok {
		return 0
	}
	switch v := first["count"].(type) {
	case int64:
		return v
	case int32:
		return int64(v)
	case int:
		return int64(v)
	default:
		return 0
	}
}
```

Inside your consumer:

```go
if err := processMessage(msg); err != nil {
	retries := broker.RetryCount(msg.Headers)
	if retries >= 3 {
		// Move to permanent DLQ so it does not retry forever
		_ = publishToDLQ(ctx, ch, queueName+".dlq", msg, err.Error())
		_ = msg.Ack(false)
		return
	}
	// Route into Retry Queue with TTL delay
	_ = msg.Nack(false, false)
	return
}
_ = msg.Ack(false)
```

## Official Documentation References

- [RabbitMQ Dead Letter Exchanges (DLX)](https://www.rabbitmq.com/docs/dlx)
- [RabbitMQ Time-To-Live (TTL)](https://www.rabbitmq.com/docs/ttl)

## Challenges

### Challenge 1: Inspect the `x-death` Header Count

Suppose a message fails twice in `notification.order_created` and routes through `notification.order_created.retry`. What is the value of `count` in `x-death` when the message arrives at the worker for its third attempt?

<details>
<summary>Show solution</summary>

The value is `2` (because the message has been dead-lettered from `notification.order_created` twice). If the third attempt fails as well, it gets dead-lettered a third time (`count == 3`), and on the next delivery `retries >= 3` evaluates true so the worker moves it into the DLQ.

</details>

### Challenge 2: Why Can't You Mutate Arguments on an Existing Queue?

What happens if you already declared a queue `email.jobs` without `x-dead-letter-exchange`, and then update your code to add `x-dead-letter-exchange` without deleting the old queue?

<details>
<summary>Show solution</summary>

RabbitMQ returns `PRECONDITION_FAILED - inequivalent arg 'x-dead-letter-exchange' for queue 'email.jobs'` because queue declaration arguments are immutable. In development, delete the old queue via the Management UI or `rabbitmqctl` and restart; in production, use **RabbitMQ Policies** so DLX and TTL settings can be changed dynamically without recreating queues.

</details>

## Summary

- DLX + a Retry Queue with `x-message-ttl` enables automatic delayed retries without stalling workers with `time.Sleep`.
- The `x-death` header tracks how many times a message failed so you can enforce a cap (such as 3 retries) before parking it in a **Dead Letter Queue (DLQ)**.
- Messages in a DLQ can be inspected, fixed, and replayed back into the Main Exchange.

Next: [Real-World Case Study (Part 1): E-Commerce Order System Architecture and Order API Producer](/en/blog/rabbitmq-dasar-06-studi-kasus-arsitektur-producer).
