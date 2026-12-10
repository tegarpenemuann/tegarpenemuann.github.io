---
title: "Production Go Architecture: Hub & Client Pattern (Goroutines, Channels, Race-Free Broadcast, & Multi-Room Chat)"
---

# Production Go Architecture: Hub & Client Pattern (Goroutines, Channels, Race-Free Broadcast, & Multi-Room Chat)

Our Echo server from part 02 only talked 1-on-1. In real applications (group chat, team notifications, live dashboards), messages from **User A** must broadcast safely to **Users B, C, and D** in the same room with zero data races!

## 1. The Iron Concurrency Law of `gorilla/websocket`

The official `gorilla/websocket` docs enforce one strict rule:

> **Each `*websocket.Conn` supports at most 1 concurrent reader and 1 concurrent writer!**

Calling `conn.WriteMessage(...)` simultaneously from two goroutines triggers an immediate **panic (`concurrent write to websocket connection`)** or corrupts frames!

**The Idiomatic Go Solution (Hub + `ReadPump` + `WritePump`)**:
- Every `Client` gets **1 `ReadPump` goroutine** (the sole caller of `conn.ReadMessage`).
- Every `Client` gets **1 `WritePump` goroutine** (the sole caller of `conn.WriteMessage`), draining a buffered **`send chan []byte`**.
- One central **`Hub`** owns `rooms map[string]map[*Client]bool` exclusively via `register`, `unregister`, and `broadcast` channels (zero lock contention and 100% race-free!).

## 2. Structured JSON Message Protocol (`internal/ws/message.go`)

```go
package ws

import "time"

type Message struct {
	Type      string    `json:"type"`      // "chat" | "system" | "typing"
	Room      string    `json:"room"`      // e.g. "general", "golang"
	Sender    string    `json:"sender"`    // sender username
	Content   string    `json:"content"`   // message body
	Timestamp time.Time `json:"timestamp"`
}
```

## 3. Non-Blocking Multi-Room `Hub` (`internal/ws/hub.go`)

Notice the `select` with `default` when pushing to `client.send`: if a slow client's 64-message buffer fills up, we **immediately evict that slow client** so one bad mobile connection never stalls the entire room!

```go
package ws

import (
	"encoding/json"
	"log"
	"time"
)

type Hub struct {
	// rooms[roomID][client] = true
	rooms      map[string]map[*Client]bool
	register   chan *Client
	unregister chan *Client
	broadcast  chan Message
}

func NewHub() *Hub {
	return &Hub{
		rooms:      make(map[string]map[*Client]bool),
		register:   make(chan *Client),
		unregister: make(chan *Client),
		broadcast:  make(chan Message, 256),
	}
}

func (h *Hub) Run() {
	for {
		select {
		case client := <-h.register:
			if h.rooms[client.room] == nil {
				h.rooms[client.room] = make(map[*Client]bool)
			}
			h.rooms[client.room][client] = true
			log.Printf("[Hub] %s joined room '%s' (total=%d)", client.username, client.room, len(h.rooms[client.room]))

			h.sendToRoom(Message{
				Type:      "system",
				Room:      client.room,
				Sender:    "System",
				Content:   client.username + " joined the room.",
				Timestamp: time.Now(),
			})

		case client := <-h.unregister:
			if members, ok := h.rooms[client.room]; ok {
				if _, exists := members[client]; exists {
					delete(members, client)
					close(client.send)
					if len(members) == 0 {
						delete(h.rooms, client.room) // prevent empty-room map memory leak!
					}
					log.Printf("[Hub] %s left room '%s'", client.username, client.room)
				}
			}

		case msg := <-h.broadcast:
			h.sendToRoom(msg)
		}
	}
}

func (h *Hub) sendToRoom(msg Message) {
	members, ok := h.rooms[msg.Room]
	if !ok {
		return
	}

	payload, err := json.Marshal(msg)
	if err != nil {
		return
	}

	for client := range members {
		select {
		case client.send <- payload:
			// Queued for client's WritePump
		default:
			// Slow client! Buffer full -> disconnect to protect the rest of the room!
			delete(members, client)
			close(client.send)
		}
	}
}
```

## 4. `Client` Implementation (`ReadPump` & `WritePump`) (`internal/ws/client.go`)

```go
package ws

import (
	"encoding/json"
	"strings"
	"time"

	"github.com/gorilla/websocket"
)

const (
	writeWait      = 10 * time.Second
	maxMessageSize = 4096
)

type Client struct {
	hub      *Hub
	conn     *websocket.Conn
	send     chan []byte
	room     string
	username string
}

func NewClient(hub *Hub, conn *websocket.Conn, room, username string) *Client {
	return &Client{
		hub:      hub,
		conn:     conn,
		send:     make(chan []byte, 64), // 64-message outbound buffer per client
		room:     room,
		username: username,
	}
}

// ReadPump: the ONLY goroutine reading from this WebSocket connection
func (c *Client) ReadPump() {
	defer func() {
		c.hub.unregister <- c
		c.conn.Close()
	}()

	c.conn.SetReadLimit(maxMessageSize)

	for {
		_, raw, err := c.conn.ReadMessage()
		if err != nil {
			break
		}

		var incoming struct {
			Content string `json:"content"`
		}
		if err := json.Unmarshal(raw, &incoming); err != nil {
			continue
		}

		text := strings.TrimSpace(incoming.Content)
		if text == "" {
			continue
		}

		c.hub.broadcast <- Message{
			Type:      "chat",
			Room:      c.room,
			Sender:    c.username,
			Content:   text,
			Timestamp: time.Now(),
		}
	}
}

// WritePump: the ONLY goroutine writing to this WebSocket connection
func (c *Client) WritePump() {
	defer c.conn.Close()

	for payload := range c.send {
		c.conn.SetWriteDeadline(time.Now().Add(writeWait))
		if err := c.conn.WriteMessage(websocket.TextMessage, payload); err != nil {
			return
		}
	}

	// Send channel closed by Hub -> transmit clean Close Frame!
	c.conn.WriteMessage(websocket.CloseMessage, []byte{})
}
```

### Wiring `Hub` to the HTTP Endpoint

```go
func ServeWS(hub *Hub, w http.ResponseWriter, r *http.Request) {
	room := r.URL.Query().Get("room")
	if room == "" {
		room = "general"
	}
	username := r.URL.Query().Get("user")
	if username == "" {
		username = "Guest"
	}

	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}

	client := NewClient(hub, conn, room, username)
	hub.register <- client

	go client.WritePump()
	go client.ReadPump()
}
```

Start `go hub.Run()` once in `main.go`, open two browser tabs pointing to `ws://localhost:8080/ws?room=golang&user=Alya` and `ws://localhost:8080/ws?room=golang&user=Bima`, and watch messages broadcast live!

## Official Documentation References

- [gorilla/websocket Concurrency Rules](https://pkg.go.dev/github.com/gorilla/websocket#hdr-Concurrency)
- [Official gorilla/websocket Chat Hub Example](https://github.com/gorilla/websocket/tree/main/examples/chat)

## Challenges

### Challenge 1: Why Delete Empty Rooms (`delete(h.rooms, client.room)`) When the Last Member Leaves?

What happens over several weeks if an app creates millions of ephemeral rooms (e.g., `order-chat-10293`) without deleting empty room keys from `h.rooms`?

<details>
<summary>Show solution</summary>

`h.rooms` retains millions of empty inner maps forever (**unbounded memory leak**), eventually exhausting server RAM and causing an OOM Kill!

</details>

### Challenge 2: What Goes Wrong If `Hub` Sends via `client.send <- payload` Without `select { default: ... }`?

Describe the failure scenario when 1 out of 1,000 connected users stalls on a dead mobile connection.

<details>
<summary>Show solution</summary>

Once that single stalled user's 64-slot buffer fills, a blocking `client.send <- payload` **freezes `Hub.Run()` indefinitely**! All 999 healthy users, plus every `register`/`unregister` across every room on the server, stall behind that one client (*head-of-line blocking*). A non-blocking `select` + `default` prevents this completely.

</details>

## Summary

- Obey **1 reader (`ReadPump`) + 1 writer (`WritePump`) per connection** to guarantee zero concurrent-write panics.
- Pair a central **Hub + buffered `send` channels + non-blocking `select`** for race-free multi-room broadcasting resilient to slow clients.

Next: [Heartbeats (Ping/Pong), Dead-Connection Detection, Secure Auth (`HttpOnly` Cookie / Ticket), & Auto-Reconnect](/en/blog/websocket-go-04-heartbeat-ping-pong-reconnect-auth).
