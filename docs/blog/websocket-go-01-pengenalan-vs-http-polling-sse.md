---
title: "Mengenal WebSocket Secara Mendalam: Perbedaan dengan HTTP, Polling, Long Polling, & SSE, plus Handshake 101"
---

# Mengenal WebSocket Secara Mendalam: Perbedaan dengan HTTP, Polling, Long Polling, & SSE, plus Handshake 101

Saat kamu memakai aplikasi chat (WhatsApp Web), melihat harga saham/kripto bergerak detik demi detik, atau kolaborasi dokumen live (Google Docs), pesan baru muncul seketika di layar **tanpa kamu perlu menekan tombol Refresh**. Di balik pengalaman real-time tersebut hampir selalu ada protokol **WebSocket (RFC 6455)**.

Dalam seri **6 bagian** ini, kita akan membedah cara kerja WebSocket dari level protokol hingga praktek asli membangun sistem **Multi-Room Real-Time Chat & Live Event Server dengan Golang**, lengkap dengan Auth aman, Heartbeat Ping/Pong, Scaling Horizontal memakai Redis Pub/Sub + Nginx Docker, serta Load Testing memakai Grafana k6!

## 1. Perbedaan Fundamental: HTTP vs WebSocket

Pada **HTTP tradisional**, komunikasi selalu bersifat **Half-Duplex Request-Response** dan **Stateless**:
1. Client **harus selalu memulai** dengan mengirim request (`GET /messages`).
2. Server membalas dengan response (`200 OK`) lalu selesai.
3. Server **tidak bisa** tiba-tiba mendorong (*push*) pesan baru ke client kalau client tidak bertanya dulu!

Sebaliknya, **WebSocket** adalah protokol **Full-Duplex Persistent Connection** di atas **1 koneksi TCP**:
1. Koneksi dimulai lewat **HTTP Upgrade Handshake** sekali saja.
2. Setelah berhasil, jalur TCP tersebut tetap terbuka dua arah (**Full-Duplex**): client dan server dapat saling mengirim data **kapan saja secara bersamaan** dengan overhead header yang super kecil (hanya **2-14 byte** per frame, bandingkan dengan HTTP header yang bisa 500-2.000 byte di setiap request!).

## 2. Perbandingan Lengkap: HTTP, Polling, Long Polling, SSE, vs WebSocket

Sebelum langsung memakai WebSocket, engineer yang bijak tahu **kapan WebSocket benar-benar dibutuhkan** dan kapan teknik lain lebih sederhana:

| Teknologi | Arah Komunikasi | Overhead Header | Cocok Untuk | Kapan Hindari? |
|---|---|---|---|---|
| **HTTP Biasa** | Client -> Server (Request-Response) | Tinggi tiap request | CRUD REST API standar, login, upload file | Fitur real-time sub-detik |
| **Short Polling** (`setInterval` fetch) | Client tanya terus tiap 2-5 detik | **Sangat boros** (banyak request kosong) | Status job sederhana yang jarang berubah | Traffic besar / butuh latensi < 1 detik |
| **Long Polling** | Client request, server tahan hingga ada data | Sedang (reconnect tiap pesan) | Fallback lama jika proxy memblokir WS | Chat frekuensi tinggi |
| **Server-Sent Events (SSE)** | **1 Arah (Server -> Client)** di atas HTTP | Rendah | **Notifikasi, live feed, streaming jawaban AI (ChatGPT!)** | Saat client juga perlu kirim stream cepat ke server |
| **WebSocket (`ws://` / `wss://`)** | **2 Arah Full-Duplex** simultan | **Sangat rendah (2-14 byte/frame)** | **Chat real-time, multiplayer game, collaborative editor, live trading** | CRUD biasa (HTTP + caching/CDN jauh lebih unggul!) |

> **Aturan praktis**: jika data hanya mengalir **1 arah dari Server ke Client** (misal live notifikasi atau streaming teks LLM), **SSE** jauh lebih sederhana dan otomatis mendukung auto-reconnect. Jika butuh **2 arah cepat & interaktif** (chat, typing indicator, live cursor, trading), pilih **WebSocket**!

## 3. Membedah Proses HTTP Upgrade Handshake (`101 Switching Protocols`)

Menariknya, setiap koneksi WebSocket **selalu lahir dari sebuah HTTP/1.1 `GET` request**! Inilah alasan WebSocket bisa melewati port standar `80` (`ws://`) dan `443` (`wss://` dengan TLS) tanpa diblokir firewall.

### 1. Client mengirim HTTP Upgrade Request:

```http
GET /ws HTTP/1.1
Host: chat.example.com
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==
Sec-WebSocket-Version: 13
Origin: https://app.example.com
```

### 2. Server memverifikasi & membalas `101 Switching Protocols`:

Server mengambil `Sec-WebSocket-Key`, menggabungkannya dengan konstanta resmi RFC 6455 (`258EAFA5-E914-47DA-95CA-C5AB0DC85B11`), melakukan hash **SHA-1**, lalu meng-encode ke **Base64** menjadi header `Sec-WebSocket-Accept`:

```http
HTTP/1.1 101 Switching Protocols
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=
```

Begitu status **`101`** diterima, protokol pada socket TCP tersebut **resmi berganti dari HTTP menjadi WebSocket**! Dari titik ini ke depan, tidak ada lagi header HTTP; yang mengalir hanyalah **WebSocket Frames** yang sangat ringan.

## 4. Jenis-Jenis WebSocket Frame (RFC 6455)

Setiap pesan dipecah menjadi frame biner dengan **Opcode** spesifik:
- **`Text Frame (0x1)`**: data UTF-8 (paling umum: JSON `{"type":"chat","text":"Halo"}`).
- **`Binary Frame (0x2)`**: data mentah (Protobuf, audio/video chunk, gambar, file).
- **`Close Frame (0x8)`**: sinyal menutup koneksi secara sopan beserta status code (`1000 Normal`, `1001 Going Away`, `1008 Policy Violation`).
- **`Ping (0x9)` & `Pong (0xA)`**: frame kontrol heartbeat untuk mengecek apakah lawan bicara masih hidup!

> **Catatan Produksi (`wss://`)**: di produksi, **selalu gunakan `wss://`** (WebSocket over TLS/HTTPS)! Selain mengenkripsi seluruh data, banyak proxy perusahaan dan jaringan seluler merusak koneksi `ws://` tak terenkripsi, dan browser otomatis memblokir `ws://` dari halaman `https://` (*Mixed Content*).

## Referensi Dokumentasi Resmi

- [RFC 6455: The WebSocket Protocol](https://datatracker.ietf.org/doc/html/rfc6455)
- [MDN: The WebSocket API & Writing WebSocket Servers](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API)

## Challenge

### Challenge 1: Pilih Protokol Terbaik untuk 3 Kasus Nyata

Tentukan apakah lebih tepat memakai **HTTP REST**, **SSE**, atau **WebSocket** untuk masing-masing fitur:
1. Streaming teks balasan AI (seperti ChatGPT) dari server ke browser.
2. Whiteboard kolaboratif tempat 20 orang menggambar & melihat kursor satu sama lain secara real-time.
3. Mengambil halaman profil user dan mengubah nama/password.

<details>
<summary>Lihat solusi</summary>

1. **SSE (Server-Sent Events)**: alirannya murni 1 arah (server -> client) di atas HTTP standar dan punya auto-reconnect bawaan.
2. **WebSocket**: butuh komunikasi 2 arah frekuensi tinggi berlatensi sangat rendah (client terus kirim koordinat kursor sambil menerima update 19 user lain).
3. **HTTP REST**: transaksi request-response sesekali yang mudah di-cache, stateless, dan ramah load balancer.

</details>

### Challenge 2: Kenapa WebSocket Tetap Memulai Koneksi Memakai HTTP/1.1 `GET`?

Kenapa pencipta WebSocket tidak langsung memakai protokol TCP mentah sendiri di port kustom (misal port 9999)?

<details>
<summary>Lihat solusi</summary>

Mayoritas firewall kantor, ISP, dan load balancer hanya mengizinkan lalu lintas HTTP (`80`) dan HTTPS (`443`). Dengan memulai lewat HTTP/1.1 `Upgrade: websocket` di port 80/443, WebSocket dapat berbagi port dengan server web/API yang sudah ada dan melewati infrastruktur jaringan standar dengan mulus.

</details>

## Ringkasan

- HTTP bersifat request-response satu arah inisiatif client, sedangkan **WebSocket** menjaga 1 koneksi TCP **full-duplex 2 arah** berlatensi rendah setelah **Handshake `101 Switching Protocols`**.
- Gunakan HTTP untuk CRUD, **SSE** untuk push 1 arah, dan **WebSocket (`wss://`)** untuk komunikasi 2 arah real-time.

Lanjut ke [Praktek Golang Pertama: Setup Project, HTTP Upgrade (`gorilla/websocket`), Read/Write Loop, & Uji di Browser](/blog/websocket-go-02-setup-golang-echo-server).
