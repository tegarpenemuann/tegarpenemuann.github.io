---
title: "Arsitektur Produksi di Go: Pola Hub & Client (Goroutine, Channel, Anti Race Condition, & Multi-Room Chat)"
---

# Arsitektur Produksi di Go: Pola Hub & Client (Goroutine, Channel, Anti Race Condition, & Multi-Room Chat)

Server Echo di bagian 02 hanya berbicara 1-on-1 dengan satu client. Di dunia nyata (chat grup, notifikasi tim, live dashboard), pesan dari **User A** harus disiarkan (*broadcast*) ke **User B, C, dan D** di room yang sama secara aman dari *race condition*!

## 1. Aturan Emas Concurrency `gorilla/websocket` (Wajib Hafal!)

Dokumentasi resmi `gorilla/websocket` menegaskan satu hukum besi:

> **Satu koneksi `*websocket.Conn` hanya mendukung maksimal 1 concurrent reader dan 1 concurrent writer!**

Jika 2 goroutine memanggil `conn.WriteMessage(...)` bersamaan pada koneksi yang sama, aplikasi Go akan langsung **panic (`concurrent write to websocket connection`)** atau mengirim frame korup!

**Solusi Idiomatik Go (Pola Hub + `readPump` + `writePump`)**:
- Setiap `Client` memiliki **1 goroutine `readPump`** (satu-satunya yang boleh memanggil `conn.ReadMessage`).
- Setiap `Client` memiliki **1 goroutine `writePump`** (satu-satunya yang boleh memanggil `conn.WriteMessage`), yang membaca antrean pesan dari buffered channel **`send chan []byte`**.
- Satu **`Hub`** terpusat mengelola map `rooms map[string]map[*Client]bool` lewat channel `register`, `unregister`, dan `broadcast` (tanpa lock kusut dan 100% bebas data race!).

## 2. Protokol Pesan JSON & Struktur Multi-Room (`internal/ws/message.go`)

```go
package ws

import "time"

type Message struct {
	Type      string    `json:"type"`      // "chat" | "system" | "typing"
	Room      string    `json:"room"`      // contoh: "general", "golang"
	Sender    string    `json:"sender"`    // username pengirim
	Content   string    `json:"content"`   // isi pesan
	Timestamp time.Time `json:"timestamp"`
}
```

## 3. Implementasi `Hub` Multi-Room Anti-Blocking (`internal/ws/hub.go`)

Perhatikan blok `select` saat mengirim pesan ke `client.send`: jika channel buffer milik seorang client sudah penuh (karena jaringannya putus/lambat), kita **langsung memutus client lambat tersebut** tanpa pernah memblokir loop `Hub` bagi ribuan user lainnya!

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
			log.Printf("[Hub] %s bergabung ke room '%s' (total=%d)", client.username, client.room, len(h.rooms[client.room]))

			h.sendToRoom(Message{
				Type:      "system",
				Room:      client.room,
				Sender:    "System",
				Content:   client.username + " bergabung ke room.",
				Timestamp: time.Now(),
			})

		case client := <-h.unregister:
			if members, ok := h.rooms[client.room]; ok {
				if _, exists := members[client]; exists {
					delete(members, client)
					close(client.send)
					if len(members) == 0 {
						delete(h.rooms, client.room) // cegah memory leak map kosong!
					}
					log.Printf("[Hub] %s keluar dari room '%s'", client.username, client.room)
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
			// Berhasil masuk antrean writePump client
		default:
			// Slow client! Buffer penuh -> putus agar tidak memblokir seluruh room!
			delete(members, client)
			close(client.send)
		}
	}
}
```

## 4. Implementasi `Client` (`readPump` & `writePump`) (`internal/ws/client.go`)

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
		send:     make(chan []byte, 64), // buffer 64 pesan per client
		room:     room,
		username: username,
	}
}

// readPump: SATU-SATUNYA goroutine yang membaca dari koneksi WebSocket ini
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

// writePump: SATU-SATUNYA goroutine yang menulis ke koneksi WebSocket ini
func (c *Client) WritePump() {
	defer c.conn.Close()

	for payload := range c.send {
		c.conn.SetWriteDeadline(time.Now().Add(writeWait))
		if err := c.conn.WriteMessage(websocket.TextMessage, payload); err != nil {
			return
		}
	}

	// Channel send ditutup oleh Hub -> kirim Close Frame yang sopan!
	c.conn.WriteMessage(websocket.CloseMessage, []byte{})
}
```

### Menyambungkan `Hub` ke HTTP Handler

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

Jalankan `go hub.Run()` sekali di `main.go`, buka 2 tab browser di `ws://localhost:8080/ws?room=golang&user=Alya` dan `ws://localhost:8080/ws?room=golang&user=Bima`, dan lihat pesan langsung meluncur real-time antar tab!

## Referensi Dokumentasi Resmi

- [gorilla/websocket Concurrency Rules](https://pkg.go.dev/github.com/gorilla/websocket#hdr-Concurrency)
- [Official gorilla/websocket Chat Hub Example](https://github.com/gorilla/websocket/tree/main/examples/chat)

## Challenge

### Challenge 1: Kenapa Kita Menghapus Room Kosong (`delete(h.rooms, client.room)`) Saat Member Terakhir Keluar?

Apa dampak jangka panjang jika aplikasi memiliki jutaan room chat sementara (misal `order-chat-10293`) tetapi kita lupa menghapus key room kosong dari `h.rooms`?

<details>
<summary>Lihat solusi</summary>

Map `h.rooms` akan menyimpan jutaan map kosong yang tidak pernah dibersihkan oleh Garbage Collector (**memory leak permanen**), hingga server Go akhirnya terkena OOM Kill setelah berjalan berhari-hari!

</details>

### Challenge 2: Apa yang Terjadi Jika Kita Menulis `client.send <- payload` Tanpa Blok `select { default: ... }` di `Hub`?

Jelaskan skenario terburuk ketika 1 dari 1.000 user di sebuah room mengalami sinyal HP macet (tidak membaca TCP buffer) dan `Hub` mengirim secara blocking.

<details>
<summary>Lihat solusi</summary>

Begitu buffer 64 pesan milik 1 user macet itu penuh, baris `client.send <- payload` akan **memblokir goroutine `Hub.Run()` selamanya**! Akibatnya seluruh 999 user lain, termasuk `register` dan `unregister` semua room lain di server, langsung ikut membeku (*head-of-line blocking*). Memakai non-blocking `select` + `default` melenyapkan masalah ini.

</details>

## Ringkasan

- Patuhi aturan **1 reader (`ReadPump`) + 1 writer (`WritePump`) per koneksi** agar tidak pernah terkena panic `concurrent write`.
- Gunakan pola **Hub + buffered `send` channel + non-blocking `select`** untuk isolasi multi-room yang cepat, bebas race condition, dan tahan terhadap slow client.

Lanjut ke [Heartbeat (Ping/Pong), Deteksi Koneksi Mati, Auth Aman (`HttpOnly` Cookie / Ticket), & Client Auto-Reconnect](/blog/websocket-go-04-heartbeat-ping-pong-reconnect-auth).
