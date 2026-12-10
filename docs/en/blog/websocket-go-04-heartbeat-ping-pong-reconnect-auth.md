---
title: "Heartbeats (Ping/Pong), Dead-Connection Detection, Secure Auth (HttpOnly Cookie / Ticket), & Auto-Reconnect"
---

# Heartbeats (Ping/Pong), Dead-Connection Detection, Secure Auth (`HttpOnly` Cookie / Ticket), & Auto-Reconnect

Local WebSocket demos feel effortless until they hit real networks: a phone enters an elevator (half-open TCP socket with no Close Frame!), Nginx drops idle sockets after 60 seconds, and browsers forbid custom `Authorization: Bearer` headers on `new WebSocket(url)`. Here is how production Go servers solve all four!

## 1. Ping/Pong Heartbeats: Detecting "Zombie" Half-Open Connections

When Wi-Fi drops abruptly or a laptop powers off, TCP never sends a `FIN` packet. Without heartbeats, your Go server leaks zombie goroutines and sockets for hours!

**RFC 6455 Production Pattern in Go**:
1. The server emits a **Ping Frame** every `pingPeriod = 54s` (shorter than Nginx's default 60s idle timeout!).
2. Browsers automatically respond with a **Pong Frame** at the protocol layer (zero JS code needed!).
3. The server sets `SetReadDeadline(time.Now().Add(pongWait))` (`60s`) and refreshes it inside `SetPongHandler`. If 60s pass without a Pong -> `ReadMessage()` fails cleanly and cleans up the zombie client!

```go
const (
	writeWait  = 10 * time.Second
	pongWait   = 60 * time.Second
	pingPeriod = (pongWait * 9) / 10 // 54s (MUST be strictly less than pongWait!)
)

func (c *Client) ReadPump() {
	defer func() {
		c.hub.unregister <- c
		c.conn.Close()
	}()

	c.conn.SetReadLimit(maxMessageSize)
	c.conn.SetReadDeadline(time.Now().Add(pongWait))
	// Refresh read deadline by another 60s on every Pong from browser!
	c.conn.SetPongHandler(func(string) error {
		c.conn.SetReadDeadline(time.Now().Add(pongWait))
		return nil
	})

	for {
		_, raw, err := c.conn.ReadMessage()
		if err != nil {
			break
		}
		// ... process incoming message ...
		_ = raw
	}
}

func (c *Client) WritePump() {
	ticker := time.NewTicker(pingPeriod)
	defer func() {
		ticker.Stop()
		c.conn.Close()
	}()

	for {
		select {
		case payload, ok := <-c.send:
			c.conn.SetWriteDeadline(time.Now().Add(writeWait))
			if !ok {
				c.conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}
			if err := c.conn.WriteMessage(websocket.TextMessage, payload); err != nil {
				return
			}

		case <-ticker.C:
			// Send Ping Frame every 54s to keep proxies warm & verify liveness!
			c.conn.SetWriteDeadline(time.Now().Add(writeWait))
			if err := c.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}
```

## 2. Secure Browser WebSocket Auth (Never Leak JWTs in Query Strings!)

The browser `new WebSocket(url)` API **cannot send custom HTTP headers** like `Authorization: Bearer <token>`. Old tutorials suggest `new WebSocket('wss://api.com/ws?token=REAL_JWT')`: **DO NOT DO THIS!** Query strings leak straight into Nginx access logs, Load Balancer logs, proxies, and browser history!

Use one of these **2 production-grade patterns** instead:

### Pattern A (Cleanest for Web Apps): `HttpOnly` Cookie
During the HTTP Upgrade Handshake to the same origin (or `SameSite=Lax` subdomain), **browsers automatically attach `HttpOnly` Cookies**! Validate the cookie in Go before calling `upgrader.Upgrade`:

```go
func ServeAuthWS(hub *Hub, jwtSecret string, w http.ResponseWriter, r *http.Request) {
	cookie, err := r.Cookie("access_token")
	if err != nil {
		http.Error(w, "Unauthorized: missing cookie", http.StatusUnauthorized)
		return
	}

	userClaims, err := verifyJWT(cookie.Value, jwtSecret)
	if err != nil {
		http.Error(w, "Unauthorized: invalid token", http.StatusUnauthorized)
		return
	}

	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	client := NewClient(hub, conn, "general", userClaims.Username)
	hub.register <- client
	go client.WritePump()
	go client.ReadPump()
}
```

### Pattern B (Cross-Domain / Dedicated WS Cluster): One-Time Short-Lived Ticket
1. Client calls `POST /api/v1/ws-ticket` (authenticated normally via Cookie/JWT).
2. Server generates a cryptographic random token (`crypto/rand` 32 bytes) stored in Redis with a **30-second TTL** -> `{ user_id, username }`.
3. Client connects to `wss://ws.example.com/ws?ticket=<random_ticket>`.
4. Server executes Redis **`GETDEL`** (atomic get + delete!): the ticket works **once within 30 seconds** and never exposes long-lived JWTs!

## 3. Resilient Client Auto-Reconnect (Exponential Backoff + Jitter)

If your Go server restarts and 10,000 clients reconnect at the exact same millisecond, the server crashes again (**Thundering Herd Problem**!). Always add **Exponential Backoff + Random Jitter**:

```javascript
class ResilientWebSocket {
  constructor(url, onMessage) {
    this.url = url
    this.onMessage = onMessage
    this.attempt = 0
    this.maxDelayMs = 30000
    this.shouldReconnect = true
    this.connect()
  }

  connect() {
    this.ws = new WebSocket(this.url)

    this.ws.addEventListener('open', () => {
      this.attempt = 0 // reset backoff on clean reconnect!
      console.log('WebSocket connected')
    })

    this.ws.addEventListener('message', (e) => this.onMessage(e.data))

    this.ws.addEventListener('close', () => {
      if (!this.shouldReconnect) return
      // Exponential backoff: 1s, 2s, 4s, 8s... capped at 30s + 0-1s random jitter
      const baseDelay = Math.min(1000 * 2 ** this.attempt, this.maxDelayMs)
      const jitter = Math.random() * 1000
      this.attempt++
      setTimeout(() => this.connect(), baseDelay + jitter)
    })
  }

  send(data) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data))
    }
  }

  close() {
    this.shouldReconnect = false
    this.ws?.close(1000, 'Client closed')
  }
}
```

## Official Documentation References

- [gorilla/websocket Control Messages (Ping, Pong, Close)](https://pkg.go.dev/github.com/gorilla/websocket#hdr-Control_Messages)
- [AWS Builders' Library: Timeouts, Retries, and Backoff with Jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)

## Challenges

### Challenge 1: Why Must `pingPeriod` Always Be Strictly Smaller Than `pongWait`?

What breaks if you accidentally configure `pongWait = 30s` and `pingPeriod = 40s`?

<details>
<summary>Show solution</summary>

`SetReadDeadline` expires at 30 seconds **before** the server ever sends its first Ping at 40 seconds! Every idle client gets disconnected every 30 seconds even on a healthy network. Always set `pingPeriod < pongWait` (commonly `90%` of `pongWait`).

</details>

### Challenge 2: Why Use Atomic `GETDEL` Instead of Plain `GET` for Redis One-Time Tickets?

What attack does `GETDEL` eliminate?

<details>
<summary>Show solution</summary>

With plain `GET`, a leaked ticket logged inside the 30-second TTL window could be replayed to open unauthorized duplicate sockets (**replay attack**). Atomic **`GETDEL`** (Redis 6.2+) consumes and destroys the ticket in one indivisible operation so reuse is impossible!

</details>

## Summary

- Combine **`PingPeriod` + `PongHandler` + `SetReadDeadline`** to reap half-open zombie sockets and keep proxies alive.
- Authenticate browser WebSockets safely via **`HttpOnly` Cookies** or **One-Time Redis Tickets (`GETDEL`)**, never `?token=JWT`.
- Use **Exponential Backoff + Jitter** on clients to prevent *Thundering Herd* reconnect storms.

Next: [Horizontal Scaling Across Multiple Go Instances with Redis Pub/Sub, Docker Compose, & Nginx](/en/blog/websocket-go-05-scaling-horizontal-redis-pubsub).
