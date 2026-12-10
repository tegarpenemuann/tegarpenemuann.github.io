---
title: "Scaling WebSocket Multi-Instance dengan Redis Pub/Sub, Docker Compose, & Reverse Proxy Nginx"
---

# Scaling WebSocket Multi-Instance dengan Redis Pub/Sub, Docker Compose, & Reverse Proxy Nginx

Satu server Go memang kuat menahan puluhan ribu koneksi, tetapi di sistem produksi ber-High Availability kita selalu menjalankan **minimal 2-4 instance server** di belakang Load Balancer (supaya saat deploy atau 1 node mati, layanan tidak downtime!). Di sinilah muncul masalah klasik scaling WebSocket:

- **User A** (room `golang`) terhubung ke **Go Server #1**.
- **User B** (room `golang`) terhubung ke **Go Server #2**.
- Saat User A mengirim pesan, `Hub` lokal di Server #1 **tidak punya koneksi User B**!

Solusi bersih dan teruji industri: sambungkan seluruh instance Go melalui **Redis Pub/Sub**!

## 1. Arsitektur Horizontal Scaling WebSocket + Redis Pub/Sub

Alurnya sederhana namun super cepat (latensi Redis Pub/Sub sub-milidetik!):
1. User A mengirim pesan ke **Go Server #1**.
2. Alih-alih langsung broadcast lokal saja, **Go Server #1** mem-`PUBLISH` JSON pesan ke channel Redis `ws:chat:broadcast`.
3. **Semua instance Go** (Server #1, Server #2, Server #3) melakukan `SUBSCRIBE` ke `ws:chat:broadcast`.
4. Begitu menerima pesan dari Redis, setiap server langsung meneruskannya ke `Hub` lokal miliknya -> User A (di Server #1) dan User B (di Server #2) menerima pesan secara serentak!

## 2. Integrasi `go-redis` ke `Hub` Go (`internal/ws/redis_broker.go`)

Install driver resmi Redis untuk Go:

```bash
go get github.com/redis/go-redis/v9
```

Tambahkan bridge Redis Pub/Sub:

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

// Publish pesan ke seluruh instance server Go via Redis
func (b *RedisBroker) Publish(ctx context.Context, msg Message) error {
	payload, err := json.Marshal(msg)
	if err != nil {
		return err
	}
	return b.rdb.Publish(ctx, redisChannel, payload).Err()
}

// Subscribe berjalan di goroutine terpisah, menerima pesan dari semua server & broadcast ke Hub lokal
func (b *RedisBroker) StartSubscriber(ctx context.Context) {
	sub := b.rdb.Subscribe(ctx, redisChannel)
	defer sub.Close()

	ch := sub.Channel()
	log.Println("[RedisBroker] Subscribed ke", redisChannel)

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
			// Kirim ke Hub lokal (yang menyiarkan ke semua client di room msg.Room)
			b.hub.broadcast <- msg
		}
	}
}
```

Sekarang, di `Client.ReadPump()`, cukup ganti `c.hub.broadcast <- msg` menjadi `c.broker.Publish(ctx, msg)`!

## 3. Konfigurasi Wajib Nginx Reverse Proxy untuk WebSocket (`nginx.conf`)

Secara default, Nginx memakai HTTP/1.0 ke upstream dan membuang header `Upgrade` sehingga handshake WebSocket gagal (`400 Bad Request`). Wajib tambahkan konfigurasi berikut:

```nginx
upstream ws_backend {
    server app1:8080;
    server app2:8080;
}

server {
    listen 80;

    location /ws {
        proxy_pass http://ws_backend;

        # 3 baris WAJIB agar HTTP Upgrade 101 diteruskan ke Go!
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;

        # Perpanjang timeout agar koneksi idle (dengan Ping 54s) tidak diputus Nginx
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
    }

    location / {
        proxy_pass http://ws_backend;
    }
}
```

## 4. Menjalankan 2 Instance Go + Redis + Nginx dengan Docker Compose

Buat `docker-compose.yml` untuk mensimulasikan arsitektur multi-instance langsung di laptopmu:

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

Jalankan dengan `docker compose up --build`, lalu buka 2 tab ke `http://localhost:8080`: walaupun tab 1 dilayani `app1` dan tab 2 dilayani `app2`, pesan dari tab 1 langsung muncul di tab 2 secara instan via Redis Pub/Sub!

## Referensi Dokumentasi Resmi

- [Nginx Official Docs: WebSocket Proxying](https://nginx.org/en/docs/http/websocket.html)
- [Redis Pub/Sub & go-redis Documentation](https://redis.io/docs/latest/develop/interact/pubsub/)

## Challenge

### Challenge 1: Kenapa Redis Pub/Sub Tidak Cocok Jika Kamu Membutuhkan Riwayat Pesan Offline (Durabilitas)?

Jika User B sedang offline selama 5 menit saat User A mengirim pesan via Redis Pub/Sub, apakah User B tetap menerima pesan itu saat online kembali? Bagaimana solusinya?

<details>
<summary>Lihat solusi</summary>

**Tidak!** Redis Pub/Sub bersifat *fire-and-forget* (at-most-once): pesan hanya diterima subscriber yang sedang aktif saat itu juga dan langsung hilang dari memori. Di sistem chat produksi, kita **menyimpan pesan ke PostgreSQL/MongoDB terlebih dahulu** (atau memakai **Redis Streams / Kafka**), lalu menggunakan Redis Pub/Sub murni untuk **notifikasi push real-time** bagi client yang sedang online; saat user kembali online, client memuat riwayat pesan yang terlewat via HTTP `GET /messages?after_id=...`.

</details>

### Challenge 2: Apa yang Terjadi Jika `proxy_http_version 1.1;` Lupa Ditulis di `nginx.conf`?

Kenapa handshake WebSocket gagal di Nginx tanpa baris tersebut?

<details>
<summary>Lihat solusi</summary>

Secara default Nginx berkomunikasi dengan upstream backend memakai **HTTP/1.0**, yang tidak mendukung mekanisme `Upgrade: websocket` (`101 Switching Protocols`). Akibatnya server Go menolak upgrade dan client menerima error HTTP 400/426.

</details>

## Ringkasan

- Gunakan **Redis Pub/Sub (`go-redis`)** sebagai message bus antar instance server Go agar chat & event real-time dapat di-scale secara horizontal.
- Wajib set `proxy_http_version 1.1`, `Upgrade`, `Connection "upgrade"`, dan `proxy_read_timeout` pada **Nginx** di depan server WebSocket.

Lanjut ke [Testing Unit (`httptest`), Load Testing Ribuan Koneksi dengan Grafana k6 (`k6/ws`), Graceful Shutdown, & Checklist Produksi](/blog/websocket-go-06-testing-loadtest-k6-monitoring-produksi).
