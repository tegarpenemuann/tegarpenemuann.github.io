---
title: "Understanding WebSockets in Depth: HTTP vs Polling vs Long Polling vs SSE, and the 101 Handshake"
---

# Understanding WebSockets in Depth: HTTP vs Polling vs Long Polling vs SSE, and the 101 Handshake

When you chat on WhatsApp Web, watch live stock/crypto tickers move every millisecond, or collaborate inside Google Docs, fresh updates appear instantly **without hitting Refresh**. Under the hood, that real-time magic is almost always powered by **WebSockets (RFC 6455)**.

In this **6-part hands-on series**, we dissect WebSockets from the wire protocol all the way to building a production-ready **Multi-Room Real-Time Chat & Event Server in Go (Golang)**, complete with secure Auth, Ping/Pong Heartbeats, horizontal scaling with Redis Pub/Sub + Nginx Docker, and load testing thousands of connections with Grafana k6!

## 1. Fundamental Difference: HTTP vs WebSocket

Traditional **HTTP** is **Half-Duplex Request-Response** and **Stateless**:
1. The client **must always initiate** with a request (`GET /messages`).
2. The server replies (`200 OK`) and finishes.
3. The server **cannot** spontaneously push new events to the client unless the client asks first!

By contrast, **WebSocket** establishes a **Full-Duplex Persistent Connection** over a **single TCP socket**:
1. The connection starts with a one-time **HTTP Upgrade Handshake**.
2. Once upgraded, that TCP pipe stays open in both directions (**Full-Duplex**): client and server can push messages **simultaneously at any moment** with tiny framing overhead (**2-14 bytes** per frame vs 500-2,000 bytes of HTTP headers on every request!).

## 2. Full Comparison: HTTP, Polling, Long Polling, SSE, vs WebSocket

Strong engineers know **when WebSockets truly shine** and when simpler protocols win:

| Technology | Direction | Header Overhead | Best For | When to Avoid |
|---|---|---|---|---|
| **Standard HTTP** | Client -> Server (Request-Response) | High per request | Standard CRUD REST APIs, login, file uploads | Sub-second real-time feeds |
| **Short Polling** (`setInterval` fetch) | Client polls every 2-5s | **Very wasteful** (mostly empty responses) | Low-frequency background job status | High traffic / latency < 1s |
| **Long Polling** | Client asks, server holds until ready | Medium (reconnects per message) | Legacy fallback behind strict proxies | High-frequency live chat |
| **Server-Sent Events (SSE)** | **1-Way (Server -> Client)** over HTTP | Low | **Notifications, live feeds, LLM token streaming (ChatGPT!)** | Fast bidirectional client streaming |
| **WebSocket (`ws://` / `wss://`)** | **2-Way Full-Duplex** simultaneous | **Ultra-low (2-14 bytes/frame)** | **Real-time chat, multiplayer games, collaborative editors, trading** | Basic CRUD (HTTP caching/CDN wins!) |

> **Rule of thumb**: if updates flow strictly **one-way from Server to Client** (notifications, LLM streaming), **SSE** is simpler and includes built-in auto-reconnect. When you need **fast two-way interaction** (chat, typing indicators, live cursors, trading), choose **WebSockets**!

## 3. Inside the HTTP Upgrade Handshake (`101 Switching Protocols`)

Every WebSocket connection **begins life as a regular HTTP/1.1 `GET` request**! That is why WebSockets ride smoothly over standard ports `80` (`ws://`) and `443` (`wss://` over TLS) without tripping corporate firewalls.

### 1. Client sends the HTTP Upgrade Request:

```http
GET /ws HTTP/1.1
Host: chat.example.com
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==
Sec-WebSocket-Version: 13
Origin: https://app.example.com
```

### 2. Server validates and replies `101 Switching Protocols`:

The server concatenates `Sec-WebSocket-Key` with the RFC 6455 magic GUID (`258EAFA5-E914-47DA-95CA-C5AB0DC85B11`), computes its **SHA-1** hash, and Base64-encodes it into `Sec-WebSocket-Accept`:

```http
HTTP/1.1 101 Switching Protocols
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=
```

The moment **`101`** arrives, that exact TCP socket **switches protocols from HTTP to WebSocket**! No more HTTP headers ever flow on that socket; only lightweight **WebSocket Frames**.

## 4. WebSocket Frame Types (RFC 6455)

Every message travels in compact binary frames identified by an **Opcode**:
- **`Text Frame (0x1)`**: UTF-8 payload (most commonly JSON like `{"type":"chat","text":"Hello"}`).
- **`Binary Frame (0x2)`**: raw bytes (Protobuf, audio/video chunks, images).
- **`Close Frame (0x8)`**: clean shutdown signal carrying a status code (`1000 Normal`, `1001 Going Away`, `1008 Policy Violation`).
- **`Ping (0x9)` & `Pong (0xA)`**: heartbeat control frames verifying the peer is still alive!

> **Production rule (`wss://`)**: always deploy **`wss://`** (WebSocket over TLS/HTTPS)! Besides encrypting traffic, corporate proxies frequently break unencrypted `ws://`, and browsers block `ws://` from `https://` pages (*Mixed Content*).

## Official Documentation References

- [RFC 6455: The WebSocket Protocol](https://datatracker.ietf.org/doc/html/rfc6455)
- [MDN: The WebSocket API & Writing WebSocket Servers](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API)

## Challenges

### Challenge 1: Pick the Best Protocol for 3 Real-World Features

Choose **HTTP REST**, **SSE**, or **WebSocket** for each case:
1. Streaming AI answer tokens (ChatGPT-style) from server to browser.
2. A live collaborative whiteboard where 20 users draw and share cursors simultaneously.
3. Fetching and updating a user's profile settings.

<details>
<summary>Show solution</summary>

1. **SSE (Server-Sent Events)**: strictly 1-way server-to-client streaming over standard HTTP with automatic reconnect.
2. **WebSocket**: requires high-frequency, low-latency 2-way communication (sending cursor coordinates while receiving 19 peers' strokes).
3. **HTTP REST**: occasional request-response CRUD that is stateless, cacheable, and simple to scale.

</details>

### Challenge 2: Why Does WebSocket Start with an HTTP/1.1 `GET` Handshake?

Why did WebSocket's designers not invent a standalone raw TCP protocol on a custom port like 9999?

<details>
<summary>Show solution</summary>

Most corporate firewalls, ISPs, and load balancers allow only HTTP (`80`) and HTTPS (`443`). Bootstrapping via HTTP/1.1 `Upgrade: websocket` lets WebSockets share existing web ports and traverse standard network infrastructure cleanly.

</details>

## Summary

- HTTP is client-initiated request-response, while **WebSocket** maintains a **full-duplex persistent TCP pipe** after the **`101 Switching Protocols`** handshake.
- Use HTTP for CRUD, **SSE** for one-way server pushes, and **WebSockets (`wss://`)** for real-time two-way communication.

Next: [First Golang WebSocket Practice: Project Setup, HTTP Upgrade (`gorilla/websocket`), Read/Write Loop, & Browser Test](/en/blog/websocket-go-02-setup-golang-echo-server).
