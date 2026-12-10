---
title: "Testing Unit (httptest), Load Testing Ribuan Koneksi dengan Grafana k6 (k6/ws), Graceful Shutdown, & Checklist Produksi"
---

# Testing Unit (`httptest`), Load Testing Ribuan Koneksi dengan Grafana k6 (`k6/ws`), Graceful Shutdown, & Checklist Produksi

Server WebSocket yang tampak mulus saat diuji 2 tab browser bisa mendadak *race condition*, kehabisan file descriptor, atau memutus user secara kasar saat deploy jika tidak diuji dengan benar. Di bagian penutup ini kita melengkapi skill produksi WebSocket Go: **Unit Test dengan `httptest`**, **deteksi race condition (`go test -race`)**, **Load Testing ribuan koneksi memakai Grafana k6**, dan **Graceful Shutdown**!

## 1. Menulis Integration Test WebSocket di Go (`internal/ws/hub_test.go`)

Library standar `net/http/httptest` membuat pengujian WebSocket di Go super cepat (tanpa perlu port statis atau Docker!):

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

	// Buat HTTP test server ephemeral
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ServeWS(hub, w, r)
	}))
	defer srv.Close()

	wsURL := "ws" + strings.TrimPrefix(srv.URL, "http") + "?room=golang"

	// Hubungkan 2 client (Alya & Bima) ke room 'golang'
	c1, _, err := websocket.DefaultDialer.Dial(wsURL+"&user=Alya", nil)
	if err != nil {
		t.Fatalf("dial c1 gagal: %v", err)
	}
	defer c1.Close()

	c2, _, err := websocket.DefaultDialer.Dial(wsURL+"&user=Bima", nil)
	if err != nil {
		t.Fatalf("dial c2 gagal: %v", err)
	}
	defer c2.Close()

	// Beri waktu singkat untuk event system join selesai
	time.Sleep(50 * time.Millisecond)

	// Alya mengirim pesan JSON
	if err := c1.WriteJSON(map[string]string{"content": "Halo Bima!"}); err != nil {
		t.Fatalf("write gagal: %v", err)
	}

	// Bima harus menerima pesan 'Halo Bima!' dalam < 1 detik
	c2.SetReadDeadline(time.Now().Add(time.Second))
	for {
		var received Message
		if err := c2.ReadJSON(&received); err != nil {
			t.Fatalf("c2 gagal membaca broadcast: %v", err)
		}
		if received.Type == "chat" {
			if received.Content != "Halo Bima!" || received.Sender != "Alya" {
				t.Fatalf("isi pesan tidak sesuai: %+v", received)
			}
			break
		}
	}
}
```

Jalankan bersama **Go Race Detector** (WAJIB untuk semua kode concurrency Go!):

```bash
go test -v -race ./...
```

## 2. Load Testing Ribuan Koneksi WebSocket dengan Grafana k6 (`ws-load.test.js`)

Uji ketahanan server Go kamu dengan membuka 200 koneksi WebSocket paralel yang aktif mengirim pesan dan mengukur round-trip latency secara nyata:

```javascript
import ws from 'k6/ws';
import { check } from 'k6';
import { Trend } from 'k6/metrics';

const wsLatency = new Trend('ws_broadcast_latency_ms', true);

export const options = {
  stages: [
    { duration: '15s', target: 100 }, // naik ke 100 koneksi paralel
    { duration: '30s', target: 200 }, // tahan 200 koneksi paralel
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

Jalankan dengan live dashboard bawaan k6:

```bash
K6_WEB_DASHBOARD=true k6 run ws-load.test.js
```

## 3. Graceful Shutdown WebSocket Server di Go

Saat Kubernetes melakukan rolling update (`SIGTERM`), jangan langsung mematikan proses secara brutal! Tutup listener HTTP baru, kirim Close Frame **`1001 Going Away`** ke semua client aktif, lalu tunggu beberapa detik sebelum exit:

```go
quit := make(chan os.Signal, 1)
signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
<-quit

log.Println("Memulai graceful shutdown server WebSocket...")
ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
defer cancel()

// 1. Beritahu Hub untuk mengirim Close Frame 1001 & menutup semua client dengan rapi
hub.Shutdown()

// 2. Matikan HTTP server
if err := server.Shutdown(ctx); err != nil {
	log.Printf("HTTP shutdown error: %v", err)
}
```

## 4. Checklist Produksi WebSocket Go (Anti-Crash!)

- **Keamanan**: Gunakan `wss://`, validasi whitelist `CheckOrigin`, auth via `HttpOnly` Cookie atau One-Time Ticket Redis (`GETDEL`), dan wajib pasang `conn.SetReadLimit(...)`.
- **Rate Limiting per Client**: batasi maksimal misal 5 pesan/detik per koneksi (memakai `golang.org/x/time/rate`) agar 1 user spammer tidak membanjiri room!
- **Tuning OS Linux**: naikkan `ulimit -n 250000` (setiap koneksi WebSocket memakan 1 file descriptor!).
- **Observability**: pantau metrik Prometheus `ws_active_connections`, `ws_messages_per_sec`, `go_goroutines`, dan konsumsi RAM heap.

## Referensi Dokumentasi Resmi

- [Go `net/http/httptest` Package](https://pkg.go.dev/net/http/httptest)
- [Grafana k6 WebSocket Testing (`k6/ws`)](https://grafana.com/docs/k6/latest/javascript-api/k6-ws/)

## Challenge

### Challenge 1: Kenapa `go test -race ./...` Wajib Dijalankan pada Kode WebSocket Hub?

Apa jenis bug paling berbahaya pada server WebSocket Go yang sering lolos saat `go test ./...` biasa tetapi langsung tertangkap oleh flag `-race`?

<details>
<summary>Lihat solusi</summary>

Bug **Data Race** (misal 2 goroutine membaca/menulis map `h.rooms` bersamaan atau memanggil `conn.WriteMessage` secara konkuren). Tanpa `-race`, test kecil sering terlihat lulus secara kebetulan, lalu meledak (`fatal error: concurrent map writes` atau `concurrent write to websocket connection`) saat beban tinggi di produksi!

</details>

### Challenge 2: Tambahkan Per-Client Rate Limiter Sederhana di `ReadPump()`

Bagaimana memakai `golang.org/x/time/rate` agar setiap client maksimal hanya boleh mengirim 5 pesan per detik (burst 10)?

<details>
<summary>Lihat solusi</summary>

```go
import "golang.org/x/time/rate"

// Di struct Client: limiter *rate.Limiter -> rate.NewLimiter(5, 10)
// Di dalam loop ReadPump() sebelum broadcast:
if !c.limiter.Allow() {
    // Abaikan atau kirim pesan error "Terlalu banyak pesan, tunggu sebentar."
    continue
}
```

</details>

## Ringkasan Seri Belajar WebSocket dengan Golang

Selamat! Kamu telah menguasai seluruh 6 bagian **Belajar WebSocket & Real-Time Architecture dengan Golang**:
- **Fondasi Protokol**: Perbedaan HTTP, Polling, SSE, & WebSocket, Handshake `101 Switching Protocols`, dan frame RFC 6455.
- **Praktek Go Produksi**: `gorilla/websocket`, `CheckOrigin` & `SetReadLimit`, pola **Hub + `ReadPump` + `WritePump`** multi-room anti slow-client, Heartbeat Ping/Pong, Auth `HttpOnly` Cookie / One-Time Ticket, & Exponential Backoff Reconnect.
- **Scale & Verifikasi**: Horizontal scaling memakai **Redis Pub/Sub + Nginx Docker**, unit test `httptest` + `-race`, load testing ribuan koneksi di **Grafana k6**, dan Graceful Shutdown.

Kembali ke [Daftar Artikel Blog](/blog/).
