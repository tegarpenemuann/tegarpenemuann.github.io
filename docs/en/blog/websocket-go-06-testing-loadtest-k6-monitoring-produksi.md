---
title: "Unit Testing (httptest), Load Testing Thousands of Connections with Grafana k6 (k6/ws), Graceful Shutdown, & Production Checklist"
---

# Unit Testing (`httptest`), Load Testing Thousands of Connections with Grafana k6 (`k6/ws`), Graceful Shutdown, & Production Checklist

A WebSocket server that looks flawless with 2 browser tabs can suffer hidden data races, exhaust OS file descriptors, or drop users harshly during deploys if untested. In this final part we complete our production toolkit: **`httptest` integration tests**, **Go Race Detector (`go test -race`)**, **Grafana k6 (`k6/ws`) load testing**, and **Graceful Shutdown**!

## 1. Writing Fast Go WebSocket Integration Tests (`internal/ws/hub_test.go`)

Go's built-in `net/http/httptest` lets you spin up an ephemeral WebSocket test server in milliseconds with zero fixed ports or Docker:

```go
package ws

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

func TestHubBroadcastWithinRoom(t *testing.T) {
	hub := NewHub()
	go hub.Run()

	// Spin up an ephemeral HTTP test server
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ServeWS(hub, w, r)
	}))
	defer srv.Close()

	wsURL := "ws" + strings.TrimPrefix(srv.URL, "http") + "?room=golang"

	// Connect 2 clients (Alya & Bima) to room 'golang'
	c1, _, err := websocket.DefaultDialer.Dial(wsURL+"&user=Alya", nil)
	if err != nil {
		t.Fatalf("dial c1 failed: %v", err)
	}
	defer c1.Close()

	c2, _, err := websocket.DefaultDialer.Dial(wsURL+"&user=Bima", nil)
	if err != nil {
		t.Fatalf("dial c2 failed: %v", err)
	}
	defer c2.Close()

	// Give system join broadcasts a moment to settle
	time.Sleep(50 * time.Millisecond)

	// Alya sends a JSON chat message
	if err := c1.WriteJSON(map[string]string{"content": "Hello Bima!"}); err != nil {
		t.Fatalf("write failed: %v", err)
	}

	// Bima must receive 'Hello Bima!' within 1 second
	c2.SetReadDeadline(time.Now().Add(time.Second))
	for {
		var received Message
		if err := c2.ReadJSON(&received); err != nil {
			t.Fatalf("c2 failed reading broadcast: %v", err)
		}
		if received.Type == "chat" {
			if received.Content != "Hello Bima!" || received.Sender != "Alya" {
				t.Fatalf("unexpected message: %+v", received)
			}
			break
		}
	}
}
```

Always run with **Go's Race Detector** enabled:

```bash
go test -v -race ./...
```

## 2. Load Testing Concurrent WebSockets with Grafana k6 (`ws-load.test.js`)

Benchmark your Go server under 200 concurrent persistent sockets measuring live broadcast round-trip latency:

```javascript
import ws from 'k6/ws';
import { check } from 'k6';
import { Trend } from 'k6/metrics';

const wsLatency = new Trend('ws_broadcast_latency_ms', true);

export const options = {
  stages: [
    { duration: '15s', target: 100 }, // ramp to 100 concurrent sockets
    { duration: '30s', target: 200 }, // sustain 200 concurrent sockets
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    ws_broadcast_latency_ms: ['p(95)<100'],
    checks: ['rate>0.99'],
  },
};

export default function () {
  const url = `ws://localhost:8080/ws?room=loadtest&user=vu-${__VU}`;
  let lastSent = 0;

  const res = ws.connect(url, {}, (socket) => {
    socket.on('open', () => {
      socket.setInterval(() => {
        lastSent = Date.now();
        socket.send(JSON.stringify({ content: `ping-${__VU}-${lastSent}` }));
      }, 2000);
    });

    socket.on('message', (raw) => {
      if (lastSent > 0 && raw.includes(`ping-${__VU}-${lastSent}`)) {
        wsLatency.add(Date.now() - lastSent);
      }
    });

    socket.setTimeout(() => socket.close(), 15000);
  });

  check(res, { 'status 101 Switching Protocols': (r) => r && r.status === 101 });
}
```

Run with k6's built-in live dashboard:

```bash
K6_WEB_DASHBOARD=true k6 run ws-load.test.js
```

## 3. Graceful Shutdown on `SIGTERM`

During Kubernetes rolling deploys (`SIGTERM`), stop accepting new upgrades, broadcast a **`1001 Going Away`** Close Frame to connected clients so they reconnect cleanly with jitter, and drain before exiting:

```go
quit := make(chan os.Signal, 1)
signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
<-quit

log.Println("Starting graceful WebSocket server shutdown...")
ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
defer cancel()

// 1. Signal Hub to send Close Frame 1001 & close all active clients cleanly
hub.Shutdown()

// 2. Shut down HTTP server
if err := server.Shutdown(ctx); err != nil {
	log.Printf("HTTP shutdown error: %v", err)
}
```

## 4. Production Go WebSocket Checklist

- **Security**: enforce `wss://`, explicit `CheckOrigin` allowlist, `HttpOnly` Cookie or Redis One-Time Ticket (`GETDEL`), and `conn.SetReadLimit(...)`.
- **Per-Client Rate Limiting**: cap message rates (e.g., 5 msg/sec via `golang.org/x/time/rate`) so one spammer cannot flood a room!
- **Linux OS Tuning**: raise `ulimit -n 250000` (each WebSocket consumes 1 open file descriptor!).
- **Observability**: track Prometheus metrics for `ws_active_connections`, `ws_messages_per_sec`, `go_goroutines`, and heap RAM.

## Official Documentation References

- [Go `net/http/httptest` Package](https://pkg.go.dev/net/http/httptest)
- [Grafana k6 WebSocket Testing (`k6/ws`)](https://grafana.com/docs/k6/latest/javascript-api/k6-ws/)

## Challenges

### Challenge 1: Why Is `go test -race ./...` Non-Negotiable for Go WebSocket Hubs?

What class of production crash often passes plain `go test ./...` yet gets caught immediately by `-race`?

<details>
<summary>Show solution</summary>

**Data Races** (such as two goroutines touching `h.rooms` concurrently or calling `conn.WriteMessage` simultaneously). Without `-race`, small tests can pass by luck, only to explode in production with `fatal error: concurrent map writes` or `concurrent write to websocket connection`!

</details>

### Challenge 2: Add a Per-Client Rate Limiter Inside `ReadPump()`

Show how to use `golang.org/x/time/rate` so each client is limited to 5 messages/second (burst 10).

<details>
<summary>Show solution</summary>

```go
import "golang.org/x/time/rate"

// On Client struct: limiter *rate.Limiter -> rate.NewLimiter(5, 10)
// Inside ReadPump() before broadcasting:
if !c.limiter.Allow() {
    // Drop or send a rate-limit warning back to the client
    continue
}
```

</details>

## Series Wrap-Up

Congratulations! You have completed all 6 parts of **WebSockets & Real-Time Architecture with Golang**:
- **Protocol Foundations**: HTTP vs Polling vs SSE vs WebSocket, `101 Switching Protocols` Handshake, and RFC 6455 Frames.
- **Production Go Patterns**: `gorilla/websocket`, `CheckOrigin` & `SetReadLimit`, **Hub + `ReadPump` + `WritePump`** multi-room concurrency, Ping/Pong Heartbeats, `HttpOnly` Cookie / One-Time Ticket Auth, & Exponential Backoff Reconnect.
- **Scaling & Verification**: Horizontal scaling with **Redis Pub/Sub + Nginx Docker**, `httptest` + `-race`, **Grafana k6 (`k6/ws`)** load testing, and Graceful Shutdown.

Back to [Blog Index](/en/blog/).
