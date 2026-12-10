---
title: "First Golang WebSocket Practice: Project Setup, HTTP Upgrade (gorilla/websocket), Read/Write Loop, & Browser Test"
---

# First Golang WebSocket Practice: Project Setup, HTTP Upgrade (`gorilla/websocket`), Read/Write Loop, & Browser Test

Go (Golang) is one of the finest languages on earth for WebSocket servers! Thanks to **tiny goroutines (~2 KB initial stack)** and Go's built-in non-blocking network poller (`epoll`/`kqueue`), a single Go server comfortably holds **tens to hundreds of thousands of concurrent WebSocket connections** with minimal RAM.

Let us build and run our first live Go WebSocket server and inspect it right inside your browser!

## 1. Go Project Setup & Choosing a WebSocket Library

Two production-proven WebSocket libraries dominate Go:
- **`github.com/gorilla/websocket`**: the battle-tested industry workhorse with huge community adoption and top performance.
- **`github.com/coder/websocket`** (formerly `nhooyr.io/websocket`): a clean modern alternative with native `context.Context` support.

In this series we use **`github.com/gorilla/websocket`** since it is what you will encounter most widely in Go production codebases:

```bash
mkdir ws-go-chat
cd ws-go-chat
go mod init ws-go-chat
go get github.com/gorilla/websocket
```

## 2. Writing Your First Go WebSocket Server (`main.go`)

Pay close attention to **`CheckOrigin`** inside `websocket.Upgrader`:
- **NEVER** blindly leave `CheckOrigin: func(r *http.Request) bool { return true }` in production, as it opens **Cross-Site WebSocket Hijacking (CSWSH)**!
- Always validate the `Origin` header against an explicit frontend allowlist.

```go
package main

import (
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/gorilla/websocket"
)

var allowedOrigins = map[string]bool{
	"http://localhost:8080": true,
	"http://127.0.0.1:8080": true,
	"http://localhost:5173": true,
}

var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin: func(r *http.Request) bool {
		origin := r.Header.Get("Origin")
		if origin == "" {
			return true // allow non-browser CLI/k6 clients in dev
		}
		return allowedOrigins[origin]
	},
}

func handleWebSocket(w http.ResponseWriter, r *http.Request) {
	// 1. Upgrade HTTP connection -> WebSocket (101 Switching Protocols)
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("WebSocket upgrade failed: %v", err)
		return
	}
	defer conn.Close()

	// Cap max incoming message size (4 KB) to prevent memory DoS attacks!
	conn.SetReadLimit(4096)

	log.Printf("Client connected from %s", r.RemoteAddr)

	// 2. Immediately push a welcome message from the server (Server Push!)
	welcome := fmt.Sprintf("Connected to Go server! Server time: %s", time.Now().Format(time.TimeOnly))
	if err := conn.WriteMessage(websocket.TextMessage, []byte(welcome)); err != nil {
		log.Printf("Write error: %v", err)
		return
	}

	// 3. Read Loop: continuously read messages while the socket stays open
	for {
		msgType, payload, err := conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseNormalClosure) {
				log.Printf("Unexpected disconnect: %v", err)
			} else {
				log.Printf("Client %s closed cleanly.", r.RemoteAddr)
			}
			break
		}

		log.Printf("Received from %s: %s", r.RemoteAddr, string(payload))

		// Echo back in real time with server timestamp
		reply := fmt.Sprintf("[Echo %s] %s", time.Now().Format("15:04:05"), string(payload))
		if err := conn.WriteMessage(msgType, []byte(reply)); err != nil {
			log.Printf("Reply write failed: %v", err)
			break
		}
	}
}

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("/ws", handleWebSocket)
	mux.Handle("/", http.FileServer(http.Dir("./public")))

	log.Println("Go WebSocket server listening on http://localhost:8080")
	if err := http.ListenAndServe(":8080", mux); err != nil {
		log.Fatal(err)
	}
}
```

## 3. Minimal Browser Test Client (`public/index.html`)

Create `public/index.html` to test live two-way messaging right from your browser:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Go WebSocket Demo</title>
    <style>
      body { font-family: system-ui, sans-serif; max-width: 560px; margin: 2rem auto; padding: 0 1rem; }
      #log { border: 1px solid #cbd5e1; border-radius: 8px; padding: 1rem; height: 260px; overflow-y: auto; background: #f8fafc; }
      form { display: flex; gap: 0.5rem; margin-top: 1rem; }
      input { flex: 1; padding: 0.6rem; border: 1px solid #cbd5e1; border-radius: 6px; }
      button { padding: 0.6rem 1rem; border-radius: 6px; border: 0; background: #4f46e5; color: #fff; cursor: pointer; }
    </style>
  </head>
  <body>
    <h1>Go WebSocket Echo Demo</h1>
    <p>Status: <strong id="status">Connecting...</strong></p>
    <div id="log"></div>
    <form id="form">
      <input id="msg" type="text" placeholder="Type a message and press Enter..." required />
      <button type="submit">Send</button>
    </form>

    <script>
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      const ws = new WebSocket(`${protocol}//${location.host}/ws`)
      const statusEl = document.getElementById('status')
      const logEl = document.getElementById('log')
      const inputEl = document.getElementById('msg')

      function appendLog(text) {
        const p = document.createElement('p')
        p.textContent = text // textContent prevents XSS!
        logEl.appendChild(p)
        logEl.scrollTop = logEl.scrollHeight
      }

      ws.addEventListener('open', () => {
        statusEl.textContent = 'Connected (101 Switching Protocols)'
      })

      ws.addEventListener('message', (event) => {
        appendLog('Server: ' + event.data)
      })

      ws.addEventListener('close', () => {
        statusEl.textContent = 'Disconnected'
      })

      document.getElementById('form').addEventListener('submit', (e) => {
        e.preventDefault()
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(inputEl.value)
          appendLog('You: ' + inputEl.value)
          inputEl.value = ''
        }
      })
    </script>
  </body>
</html>
```

Run it:

```bash
go run main.go
```

Open **`http://localhost:8080`**, launch **DevTools -> Network -> WS**, click `/ws`, and inspect the live **`101 Switching Protocols`** handshake and real-time **Messages** tab!

## Official Documentation References

- [gorilla/websocket Go Package Docs](https://pkg.go.dev/github.com/gorilla/websocket)
- [coder/websocket Modern Alternative](https://pkg.go.dev/github.com/coder/websocket)
- [OWASP: Testing WebSockets & CSWSH Prevention](https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/11-Client-side_Testing/10-Testing_WebSockets)

## Challenges

### Challenge 1: Why Is `conn.SetReadLimit(4096)` Essential in Every WebSocket Handler?

What happens if you omit `conn.SetReadLimit(...)` and a malicious client streams a single 500 MB frame to your Go server?

<details>
<summary>Show solution</summary>

Without `SetReadLimit`, `conn.ReadMessage()` buffers all 500 MB into RAM, letting a handful of rogue connections crash the server with **Out-Of-Memory (DoS / OOM Kill)**. With `SetReadLimit(4096)`, oversized frames immediately close the connection with `1009 Message Too Big`!

</details>

### Challenge 2: Why Use `p.textContent = text` Instead of `p.innerHTML = text` in the Browser Client?

Explain the vulnerability introduced by rendering WebSocket messages via `innerHTML`.

<details>
<summary>Show solution</summary>

Any chat message containing malicious HTML/JS (like `<img src=x onerror=alert(1)>`) would execute arbitrary scripts inside every connected user's browser (**XSS**!). Using `textContent` renders all characters safely as plain text.

</details>

## Summary

- Always configure `websocket.Upgrader` with an explicit **`CheckOrigin`** allowlist (anti-CSWSH) and **`SetReadLimit`** (anti-DoS).
- Inspect `101 Switching Protocols` handshakes and live frames directly in Chrome DevTools -> Network -> **WS**.

Next: [Production Go Architecture: Hub & Client Pattern (Goroutines, Channels, Race-Free Broadcast, & Multi-Room Chat)](/en/blog/websocket-go-03-arsitektur-hub-room-broadcast-concurrency).
