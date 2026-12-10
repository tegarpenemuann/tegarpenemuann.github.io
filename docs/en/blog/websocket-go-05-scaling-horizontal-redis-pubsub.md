---
title: "Horizontal Scaling Across Multiple Go Instances with Redis Pub/Sub, Docker Compose, & Nginx"
---

# Horizontal Scaling Across Multiple Go Instances with Redis Pub/Sub, Docker Compose, & Nginx

A single Go binary holds tens of thousands of sockets, yet production High Availability always runs **2-4+ Go instances** behind a Load Balancer (for zero-downtime deploys and failover). Immediately, a classic distributed problem appears:

- **User A** (room `golang`) connects to **Go Server #1**.
- **User B** (room `golang`) connects to **Go Server #2**.
- When User A sends a chat message, Server #1's local in-memory `Hub` **has no socket for User B**!

The clean, battle-tested solution: connect every Go instance via **Redis Pub/Sub**!

## 1. Horizontal WebSocket Architecture with Redis Pub/Sub

1. User A sends a message to **Go Server #1**.
2. Instead of broadcasting only locally, **Go Server #1** calls `PUBLISH` on Redis channel `ws:chat:broadcast`.
3. **Every Go instance** (Server #1, #2, #3) stays `SUBSCRIBE`d to `ws:chat:broadcast`.
4. Upon receiving the Redis event, each server forwards it into its local `Hub` -> User A (on Server #1) and User B (on Server #2) both receive the message within ~1 millisecond!

## 2. Wiring `go-redis` into Our Go `Hub` (`internal/ws/redis_broker.go`)

Install the official Go Redis client:

```bash
go get github.com/redis/go-redis/v9
```

Create the Redis Pub/Sub bridge:

```go
package ws

import (
	"context"
	"encoding/json"
	"log"

	"github.com/redis/go-redis/v9"
)

const redisChannel = "ws:chat:broadcast"

type RedisBroker struct {
	rdb *redis.Client
	hub *Hub
}

func NewRedisBroker(addr string, hub *Hub) *RedisBroker {
	rdb := redis.NewClient(&redis.Options{Addr: addr})
	return &RedisBroker{rdb: rdb, hub: hub}
}

// Publish a message to every Go instance via Redis
func (b *RedisBroker) Publish(ctx context.Context, msg Message) error {
	payload, err := json.Marshal(msg)
	if err != nil {
		return err
	}
	return b.rdb.Publish(ctx, redisChannel, payload).Err()
}

// StartSubscriber runs in a background goroutine, fanning Redis events into the local Hub
func (b *RedisBroker) StartSubscriber(ctx context.Context) {
	sub := b.rdb.Subscribe(ctx, redisChannel)
	defer sub.Close()

	ch := sub.Channel()
	log.Println("[RedisBroker] Subscribed to", redisChannel)

	for {
		select {
		case <-ctx.Done():
			return
		case redisMsg, ok := <-ch:
			if !ok {
				return
			}
			var msg Message
			if err := json.Unmarshal([]byte(redisMsg.Payload), &msg); err != nil {
				continue
			}
			// Hand off to local Hub to broadcast to local room members
			b.hub.broadcast <- msg
		}
	}
}
```

Inside `Client.ReadPump()`, simply swap `c.hub.broadcast <- msg` for `c.broker.Publish(ctx, msg)`!

## 3. Mandatory Nginx Reverse Proxy Config for WebSockets (`nginx.conf`)

By default, Nginx speaks HTTP/1.0 to upstreams and strips `Upgrade` headers, breaking WebSocket handshakes (`400 Bad Request`). Always include these directives:

```nginx
upstream ws_backend {
    server app1:8080;
    server app2:8080;
}

server {
    listen 80;

    location /ws {
        proxy_pass http://ws_backend;

        # 3 REQUIRED lines to forward HTTP 101 Upgrade to Go!
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;

        # Extend timeouts so idle sockets (with 54s Ping) stay alive
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
    }

    location / {
        proxy_pass http://ws_backend;
    }
}
```

## 4. Running 2 Go Instances + Redis + Nginx Locally via Docker Compose

Create `docker-compose.yml` to test real multi-node broadcasting on your laptop:

```yaml
services:
  redis:
    image: redis:7.4-alpine
    container_name: ws-redis

  app1:
    build: .
    environment:
      - REDIS_ADDR=redis:6379
      - INSTANCE_ID=app1
    depends_on:
      - redis

  app2:
    build: .
    environment:
      - REDIS_ADDR=redis:6379
      - INSTANCE_ID=app2
    depends_on:
      - redis

  nginx:
    image: nginx:1.27-alpine
    ports:
      - "8080:80"
    volumes:
      - ./nginx.conf:/etc/nginx/conf.d/default.conf:ro
    depends_on:
      - app1
      - app2
```

Run `docker compose up --build` and open 2 browser tabs to `http://localhost:8080`: even when Tab 1 lands on `app1` and Tab 2 lands on `app2`, messages deliver instantaneously across instances via Redis Pub/Sub!

## Official Documentation References

- [Nginx Official Docs: WebSocket Proxying](https://nginx.org/en/docs/http/websocket.html)
- [Redis Pub/Sub & go-redis Documentation](https://redis.io/docs/latest/develop/interact/pubsub/)

## Challenges

### Challenge 1: Why Is Redis Pub/Sub Alone Not Enough If You Need Offline Message History?

If User B is offline for 5 minutes while User A sends messages over Redis Pub/Sub, will User B receive them upon reconnecting? How do production apps solve this?

<details>
<summary>Show solution</summary>

**No!** Redis Pub/Sub is *fire-and-forget* (at-most-once): messages reach only currently connected subscribers and are never persisted. Production chat apps **persist messages in PostgreSQL/MongoDB first** (or use **Redis Streams / Kafka**), use Redis Pub/Sub purely for **live push delivery**, and fetch missed history via HTTP `GET /messages?after_id=...` whenever a client reconnects.

</details>

### Challenge 2: What Happens If You Forget `proxy_http_version 1.1;` in `nginx.conf`?

Why does the WebSocket handshake fail without it?

<details>
<summary>Show solution</summary>

Nginx defaults to **HTTP/1.0** for upstream proxying, which does not support HTTP `Upgrade: websocket` (`101 Switching Protocols`). As a result, Go rejects the upgrade request with HTTP 400/426.

</details>

## Summary

- Bridge multiple Go WebSocket servers with **Redis Pub/Sub (`go-redis`)** for sub-millisecond horizontal scaling.
- Configure **Nginx** with `proxy_http_version 1.1`, `Upgrade`, `Connection "upgrade"`, and generous `proxy_read_timeout`.

Next: [Unit Testing (`httptest`), Load Testing Thousands of Connections with Grafana k6 (`k6/ws`), Graceful Shutdown, & Production Checklist](/en/blog/websocket-go-06-testing-loadtest-k6-monitoring-produksi).
