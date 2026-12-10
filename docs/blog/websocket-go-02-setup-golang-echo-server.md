---
title: "Praktek Golang Pertama: Setup Project, HTTP Upgrade (gorilla/websocket), Read/Write Loop, & Uji di Browser"
---

# Praktek Golang Pertama: Setup Project, HTTP Upgrade (`gorilla/websocket`), Read/Write Loop, & Uji di Browser

Go (Golang) adalah salah satu bahasa terbaik di dunia untuk server WebSocket! Berkat **goroutine yang sangat ringan (~2 KB stack awal)** dan runtime network poller (`epoll`/`kqueue`), satu server Go tunggal sanggup menahan **puluhan hingga ratusan ribu koneksi WebSocket aktif secara bersamaan** tanpa boros RAM.

Di bagian ini kita langsung praktek menulis server WebSocket Go pertama yang bisa langsung kamu jalankan dan uji di browser!

## 1. Setup Proyek Go & Memilih Library WebSocket

Dua library WebSocket paling populer dan teruji produksi di ekosistem Go:
- **`github.com/gorilla/websocket`**: standar industri paling luas dipakai, dokumentasi melimpah, sangat cepat dan matang.
- **`github.com/coder/websocket`** (dulu `nhooyr.io/websocket`): alternatif modern yang mendukung `context.Context` secara native.

Pada seri praktek ini kita memakai **`github.com/gorilla/websocket`** karena merupakan standar paling banyak ditemui di proyek Go produksi:

```bash
mkdir ws-go-chat
cd ws-go-chat
go mod init ws-go-chat
go get github.com/gorilla/websocket
```

## 2. Menulis Server WebSocket Pertama di Go (`main.go`)

Perhatikan konfigurasi **`CheckOrigin`** di `websocket.Upgrader`:
- **JANGAN** biasakan menulis `CheckOrigin: func(r *http.Request) bool { return true }` di produksi karena membuka celah **Cross-Site WebSocket Hijacking (CSWSH)**!
- Selalu validasi header `Origin` terhadap whitelist domain frontend yang sah.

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
			return true // izinkan non-browser client (misal curl/k6/CLI) saat dev
		}
		return allowedOrigins[origin]
	},
}

func handleWebSocket(w http.ResponseWriter, r *http.Request) {
	// 1. Upgrade koneksi HTTP -> WebSocket (101 Switching Protocols)
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("Gagal upgrade WebSocket: %v", err)
		return
	}
	defer conn.Close()

	// Batasi ukuran maksimum payload 1 pesan (misal 4 KB) untuk cegah DoS memori!
	conn.SetReadLimit(4096)

	log.Printf("Client terhubung dari %s", r.RemoteAddr)

	// 2. Kirim pesan sambutan langsung dari server (Server Push!)
	welcome := fmt.Sprintf("Tersambung ke server Go! Waktu server: %s", time.Now().Format(time.TimeOnly))
	if err := conn.WriteMessage(websocket.TextMessage, []byte(welcome)); err != nil {
		log.Printf("Write error: %v", err)
		return
	}

	// 3. Read Loop: terus membaca pesan yang dikirim client selama koneksi hidup
	for {
		msgType, payload, err := conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseNormalClosure) {
				log.Printf("Koneksi putus tak terduga: %v", err)
			} else {
				log.Printf("Client %s menutup koneksi dengan rapi.", r.RemoteAddr)
			}
			break
		}

		log.Printf("Terima dari %s: %s", r.RemoteAddr, string(payload))

		// Balas kembali ke client secara real-time (Echo + Timestamp)
		reply := fmt.Sprintf("[Echo %s] %s", time.Now().Format("15:04:05"), string(payload))
		if err := conn.WriteMessage(msgType, []byte(reply)); err != nil {
			log.Printf("Gagal membalas pesan: %v", err)
			break
		}
	}
}

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("/ws", handleWebSocket)
	mux.Handle("/", http.FileServer(http.Dir("./public")))

	log.Println("Server WebSocket Go berjalan di http://localhost:8080")
	if err := http.ListenAndServe(":8080", mux); err != nil {
		log.Fatal(err)
	}
}
```

## 3. Membuat Halaman Uji Browser (`public/index.html`)

Buat folder `public/` dan file `public/index.html` untuk menguji langsung tanpa perlu menginstal tool tambahan:

```html
<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <title>Praktek WebSocket Go</title>
    <style>
      body { font-family: system-ui, sans-serif; max-width: 560px; margin: 2rem auto; padding: 0 1rem; }
      #log { border: 1px solid #cbd5e1; border-radius: 8px; padding: 1rem; height: 260px; overflow-y: auto; background: #f8fafc; }
      form { display: flex; gap: 0.5rem; margin-top: 1rem; }
      input { flex: 1; padding: 0.6rem; border: 1px solid #cbd5e1; border-radius: 6px; }
      button { padding: 0.6rem 1rem; border-radius: 6px; border: 0; background: #4f46e5; color: #fff; cursor: pointer; }
    </style>
  </head>
  <body>
    <h1>WebSocket Go Echo Demo</h1>
    <p>Status: <strong id="status">Menyambungkan...</strong></p>
    <div id="log"></div>
    <form id="form">
      <input id="msg" type="text" placeholder="Ketik pesan lalu tekan Enter..." required />
      <button type="submit">Kirim</button>
    </form>

    <script>
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      const ws = new WebSocket(`${protocol}//${location.host}/ws`)
      const statusEl = document.getElementById('status')
      const logEl = document.getElementById('log')
      const inputEl = document.getElementById('msg')

      function appendLog(text) {
        const p = document.createElement('p')
        p.textContent = text // textContent aman dari XSS!
        logEl.appendChild(p)
        logEl.scrollTop = logEl.scrollHeight
      }

      ws.addEventListener('open', () => {
        statusEl.textContent = 'Terhubung (101 Switching Protocols)'
      })

      ws.addEventListener('message', (event) => {
        appendLog('Server: ' + event.data)
      })

      ws.addEventListener('close', () => {
        statusEl.textContent = 'Terputus'
      })

      document.getElementById('form').addEventListener('submit', (e) => {
        e.preventDefault()
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(inputEl.value)
          appendLog('Kamu: ' + inputEl.value)
          inputEl.value = ''
        }
      })
    </script>
  </body>
</html>
```

Jalankan server:

```bash
go run main.go
```

Buka **`http://localhost:8080`** di browser -> buka **DevTools -> Network -> tab WS** -> klik `/ws`! Kamu bisa melihat langsung status **`101 Switching Protocols`** dan tab **Messages** yang merekam setiap frame naik-turun secara live!

## Referensi Dokumentasi Resmi

- [gorilla/websocket Official Go Package Docs](https://pkg.go.dev/github.com/gorilla/websocket)
- [coder/websocket Modern Alternative](https://pkg.go.dev/github.com/coder/websocket)
- [OWASP: Testing WebSockets & Origin Validation (CSWSH)](https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/11-Client-side_Testing/10-Testing_WebSockets)

## Challenge

### Challenge 1: Kenapa `conn.SetReadLimit(4096)` Penting di Handler WebSocket?

Apa yang terjadi jika kita tidak memanggil `conn.SetReadLimit(...)` dan seorang penyerang mengirimkan satu frame pesan berukuran 500 MB ke server Go?

<details>
<summary>Lihat solusi</summary>

Tanpa batas `SetReadLimit`, `conn.ReadMessage()` akan terus mengalokasikan buffer RAM hingga seluruh 500 MB terbaca, sehingga beberapa koneksi jahat saja langsung membuat server Go kehabisan memori (**Denial of Service / OOM Kill**). Dengan `SetReadLimit(4096)`, koneksi otomatis diputus dengan status `1009 Message Too Big` begitu payload melampaui 4 KB!

</details>

### Challenge 2: Kenapa Kita Memakai `p.textContent = text` Bukan `p.innerHTML = text` di Client Browser?

Jelaskan celah keamanan yang muncul jika pesan WebSocket langsung dirender dengan `innerHTML`.

<details>
<summary>Lihat solusi</summary>

Jika pesan chat mengandung tag HTML/JavaScript berbahaya (seperti `<img src=x onerror=alert(1)>`), `innerHTML` akan mengeksekusi script tersebut di browser seluruh peserta chat (**Stored/Reflected XSS**!). Menggunakan `textContent` memastikan seluruh karakter di-escape sebagai teks biasa.

</details>

## Ringkasan

- Gunakan `websocket.Upgrader` dengan whitelist **`CheckOrigin`** (anti CSWSH) dan **`SetReadLimit`** (anti DoS memori).
- Pantau handshake `101 Switching Protocols` dan frame live langsung dari Chrome DevTools -> Network -> **WS**.

Lanjut ke [Arsitektur Produksi di Go: Pola Hub & Client (Goroutine, Channel, Anti Race Condition, & Multi-Room Chat)](/blog/websocket-go-03-arsitektur-hub-room-broadcast-concurrency).
