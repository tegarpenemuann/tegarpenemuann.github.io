---
title: "Heartbeat (Ping/Pong), Deteksi Koneksi Mati, Auth Aman (HttpOnly Cookie / Ticket), & Client Auto-Reconnect"
---

# Heartbeat (Ping/Pong), Deteksi Koneksi Mati, Auth Aman (`HttpOnly` Cookie / Ticket), & Client Auto-Reconnect

Server chat lokal sering tampak baik-baik saja sampai masuk ke jaringan dunia nyata: HP user masuk lift (koneksi TCP mati mendadak tanpa mengirim Close Frame!), Nginx memutus koneksi idle setelah 60 detik, dan browser tidak bisa mengirim header `Authorization: Bearer` pada `new WebSocket(url)`. Di bagian ini kita menyelesaikan keempat tantangan produksi tersebut!

## 1. Heartbeat Ping/Pong: Mendeteksi Koneksi "Zombie" (Half-Open TCP)

Ketika laptop dimatikan paksa atau sinyal HP hilang tiba-tiba, OS tidak sempat mengirim paket TCP `FIN`. Server Go bisa mengira koneksi masih hidup selama berjam-jam (membocorkan goroutine dan memori!).

**Solusi standar RFC 6455 di Go**:
1. Server mengirim **Ping Frame** secara berkala (misal setiap `pingPeriod = 54 detik`, lebih pendek dari timeout default Nginx 60s!).
2. Browser secara otomatis membalas **Pong Frame** di level protokol (tanpa perlu kode JS tambahan!).
3. Server memasang `SetReadDeadline(time.Now().Add(pongWait))` (misal `60 detik`) dan memperpanjang deadline setiap kali `SetPongHandler` terpanggil. Jika 60 detik lewat tanpa Pong -> `ReadMessage()` otomatis gagal dan membersihkan client zombie!

```go
const (
	writeWait  = 10 * time.Second
	pongWait   = 60 * time.Second
	pingPeriod = (pongWait * 9) / 10 // 54 detik (harus lebih kecil dari pongWait!)
)

func (c *Client) ReadPump() {
	defer func() {
		c.hub.unregister <- c
		c.conn.Close()
	}()

	c.conn.SetReadLimit(maxMessageSize)
	c.conn.SetReadDeadline(time.Now().Add(pongWait))
	// Setiap menerima Pong dari browser, perpanjang batas waktu baca 60 detik lagi!
	c.conn.SetPongHandler(func(string) error {
		c.conn.SetReadDeadline(time.Now().Add(pongWait))
		return nil
	})

	for {
		_, raw, err := c.conn.ReadMessage()
		if err != nil {
			break
		}
		// ... proses pesan seperti biasa ...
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
			// Kirim Ping Frame tiap 54 detik agar koneksi tetap hangat & cek apakah client hidup!
			c.conn.SetWriteDeadline(time.Now().Add(writeWait))
			if err := c.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}
```

## 2. Autentikasi WebSocket yang Aman di Browser (Anti Bocor JWT di URL!)

API browser `new WebSocket(url)` **TIDAK mengizinkan custom HTTP header** seperti `Authorization: Bearer <token>`. Banyak tutorial lama menyarankan `new WebSocket('wss://api.com/ws?token=JWT_ASLI')`: **JANGAN LAKUKAN INI!** URL query string otomatis tercatat di log Nginx, Load Balancer, proxy perusahaan, dan history browser!

Gunakan salah satu dari **2 pola aman produksi** berikut:

### Pola A (Paling Bersih untuk Web App): `HttpOnly` Cookie
Saat browser melakukan HTTP Upgrade Handshake ke domain yang sama (atau subdomain dengan `SameSite=Lax`), **browser otomatis menyertakan `HttpOnly` Cookie**! Handler Go cukup memverifikasi cookie sebelum memanggil `upgrader.Upgrade`:

```go
func ServeAuthWS(hub *Hub, jwtSecret string, w http.ResponseWriter, r *http.Request) {
	cookie, err := r.Cookie("access_token")
	if err != nil {
		http.Error(w, "Unauthorized: cookie tidak ditemukan", http.StatusUnauthorized)
		return
	}

	userClaims, err := verifyJWT(cookie.Value, jwtSecret)
	if err != nil {
		http.Error(w, "Unauthorized: token tidak valid", http.StatusUnauthorized)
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

### Pola B (Lintas Domain / Mobile / Microservice): One-Time Short-Lived Ticket
1. Client memanggil `POST /api/v1/ws-ticket` (terproteksi JWT/Cookie biasa).
2. Server membuat token acak kriptografis (misal `crypto/rand` 32 byte), menyimpannya di Redis dengan **TTL 30 detik** -> `{ user_id, username }`.
3. Client membuka `wss://ws.example.com/ws?ticket=<random_ticket>`.
4. Server melakukan **`GETDEL`** (ambil lalu langsung hapus!) di Redis: ticket hanya bisa dipakai **1 kali dalam 30 detik**, tidak pernah membocorkan JWT jangka panjang!

## 3. Client Auto-Reconnect dengan Exponential Backoff + Jitter

Bayangkan server Go baru saja restart dan 10.000 client langsung reconnect di detik yang sama -> server langsung tumbang lagi (**Thundering Herd Problem**!). Tambahkan **Exponential Backoff + Random Jitter** di client:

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
      this.attempt = 0 // reset backoff saat berhasil terhubung!
      console.log('WebSocket terhubung')
    })

    this.ws.addEventListener('message', (e) => this.onMessage(e.data))

    this.ws.addEventListener('close', () => {
      if (!this.shouldReconnect) return
      // Exponential backoff: 1s, 2s, 4s, 8s... maks 30s + random jitter 0-1s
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

## Referensi Dokumentasi Resmi

- [gorilla/websocket Control Messages (Ping, Pong, Close)](https://pkg.go.dev/github.com/gorilla/websocket#hdr-Control_Messages)
- [AWS Architecture Blog: Timeouts, Retries, and Backoff with Jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)

## Challenge

### Challenge 1: Kenapa `pingPeriod` Wajib Lebih Kecil daripada `pongWait`?

Apa yang terjadi jika kamu salah menyetel `pongWait = 30s` dan `pingPeriod = 40s`?

<details>
<summary>Lihat solusi</summary>

`SetReadDeadline` akan kedaluwarsa di detik ke-30 **sebelum** server sempat mengirim Ping pertama di detik ke-40! Akibatnya semua client yang sedang diam (idle) akan langsung terputus setiap 30 detik walaupun jaringan mereka sehat 100%. Aturan bakunya selalu `pingPeriod < pongWait` (umumnya `90%` dari `pongWait`).

</details>

### Challenge 2: Kenapa Memakai `GETDEL` pada Redis One-Time Ticket Lebih Baik daripada `GET` Biasa?

Jelaskan celah keamanan yang dicegah oleh perintah atomik `GETDEL`.

<details>
<summary>Lihat solusi</summary>

Dengan `GET` biasa, jika ticket tersebut sempat tercatat di log atau dicuri dalam jendela 30 detik, penyerang bisa memakainya untuk membuka koneksi kedua (**replay attack**). Perintah atomik **`GETDEL`** (Redis 6.2+) langsung menghapus ticket tepat saat pertama kali dipakai sehingga tidak mungkin digunakan ulang!

</details>

## Ringkasan

- Pasang **`PingPeriod` + `PongHandler` + `SetReadDeadline`** agar koneksi half-open/zombie otomatis dibersihkan dan proxy tidak memutus koneksi idle.
- Autentikasi WebSocket browser secara aman lewat **`HttpOnly` Cookie** atau **One-Time Redis Ticket (`GETDEL`)**, jangan pernah lewat `?token=JWT`.
- Gunakan **Exponential Backoff + Jitter** di sisi client untuk mencegah *Thundering Herd* saat server restart.

Lanjut ke [Scaling WebSocket Multi-Instance dengan Redis Pub/Sub, Docker Compose, & Reverse Proxy Nginx](/blog/websocket-go-05-scaling-horizontal-redis-pubsub).
