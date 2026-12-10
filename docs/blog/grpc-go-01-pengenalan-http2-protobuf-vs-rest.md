---
title: "Pengenalan gRPC & Protocol Buffers: HTTP/2 Multiplexing, Binary Serialization, & Perbandingan dengan REST/GraphQL"
---

# Pengenalan gRPC & Protocol Buffers: HTTP/2 Multiplexing, Binary Serialization, & Perbandingan dengan REST/GraphQL

Ketika sebuah transaksi e-commerce melintasi 6 microservice di belakang layar (`API Gateway -> Auth -> Inventory -> Payment -> Promo -> Notification`), overhead parsing JSON berulang-ulang di atas HTTP/1.1 menjadi sangat mahal. Di sinilah **gRPC** (Google Remote Procedure Call) berjaya sebagai standar komunikasi antar microservice berkecepatan tinggi!

Dalam seri **7 bagian** ini, kita akan menguasai gRPC dari konsep dasar hingga implementasi produksi menggunakan **Golang**: HTTP/2 & Protobuf (`proto3`), `protoc` codegen, Unary CRUD + Status Codes + Deadlines, 3 Mode Streaming (Server, Client Upload, Bidirectional), Interceptors (Logging/Recovery/JWT Metadata) + mTLS, `grpc-gateway` (REST + OpenAPI) + Health Check + Reflection Docker, hingga unit test super cepat dengan **`bufconn`**, load test **Grafana k6 (`k6/net/grpc`)**, dan L7 Load Balancing!

## 1. Kenapa gRPC Jauh Lebih Cepat daripada REST JSON?

Keunggulan performa gRPC (sering 5x-10x lebih hemat bandwidth & CPU dibanding REST JSON) berasal dari 3 fondasi teknologi:

1. **HTTP/2 Native**:
   - **Multiplexing**: ratusan request & response berjalan paralel bersamaan di atas **1 koneksi TCP tunggal** (tidak ada lagi antrean head-of-line HTTP/1.1!).
   - **Header Compression (HPACK)**: header berulang seperti `authorization` dikompresi ke beberapa byte saja.
   - **Full-Duplex Streaming**: mendukung aliran data dua arah secara bawaan.
2. **Protocol Buffers (Binary Serialization)**:
   - JSON mengirim nama field teks berulang kali (`{"title":"Belajar","completed":true}` = 36 byte).
   - Protobuf mengirim **tag angka field (field number) + data biner terkompresi** (~12 byte!), jauh lebih kecil di jaringan dan super cepat di-encode/decode oleh CPU tanpa reflection lambat!
3. **Contract-First Polyglot Codegen**:
   - Cukup tulis 1 file kontrak `.proto`, lalu generate client & server yang 100% strongly-typed untuk **Go, Rust, Python, Java, Node.js, C#, Kotlin, hingga Dart/Flutter**!

## 2. Perbandingan Objektif: gRPC vs REST vs GraphQL

| Aspek | gRPC | REST (HTTP/1.1 JSON) | GraphQL |
|---|---|---|---|
| Protokol & Format | **HTTP/2 + Protobuf (Binary)** | HTTP/1.1 + JSON (Text) | HTTP + JSON (Text) |
| Kecepatan & Efisiensi | **Sangat tinggi** (payload kecil, parsing cepat) | Sedang | Sedang |
| Kontrak & Type Safety | Ketat via `.proto` (codegen otomatis) | Opsional (OpenAPI/Swagger) | Ketat via `.graphqls` |
| Streaming Bawaan | **4 mode (Unary, Server, Client, Bidi)** | Terbatas (SSE / WebSocket terpisah) | Subscriptions (WebSocket) |
| Dukungan Browser Langsung | Butuh proxy (`gRPC-Web` / `grpc-gateway`) | **Native 100%** | **Native 100%** |
| Kasus Terbaik | **Microservice internal, IoT, mobile low-bandwidth, real-time streaming** | Public API, webhook, CRUD sederhana | BFF web/mobile multi-client |

## 3. Memahami 4 Tipe RPC di gRPC

Berbeda dari REST yang hanya punya 1 pola (request -> response), gRPC punya **4 pola komunikasi**:

1. **Unary RPC** (`rpc GetTodo(Req) returns (Res)`): 1 request -> 1 response (seperti fungsi biasa, paling umum untuk CRUD).
2. **Server Streaming RPC** (`rpc WatchTodos(Req) returns (stream Res)`): client kirim 1 request -> server mendorong banyak pesan berurutan (live feed, stock ticker, export data besar).
3. **Client Streaming RPC** (`rpc UploadAvatar(stream Chunk) returns (UploadRes)`): client mengirim banyak potongan data -> server membalas 1 ringkasan di akhir (upload file besar, batch telemetry IoT).
4. **Bidirectional Streaming RPC** (`rpc Chat(stream Msg) returns (stream Msg)`): client dan server saling mengirim stream secara simultan dan independen!

## Referensi Dokumentasi Resmi

- [gRPC Official Introduction & Core Concepts](https://grpc.io/docs/what-is-grpc/core-concepts/)
- [Protocol Buffers Overview (`protobuf.dev`)](https://protobuf.dev/overview/)

## Challenge

### Challenge 1: Kapan Sebaiknya TIDAK Memakai gRPC Secara Langsung?

Seorang developer mengusulkan mengganti seluruh REST API publik yang dikonsumsi langsung oleh ratusan developer pihak ketiga dan browser SPA dengan gRPC murni tanpa gateway. Apa 2 kendalanya?

<details>
<summary>Lihat solusi</summary>

1. **Browser tidak mendukung gRPC HTTP/2 murni secara langsung** karena API browser (`fetch`/`XHR`) tidak memberi kontrol penuh atas HTTP/2 trailers; butuh proxy seperti `gRPC-Web` atau `grpc-gateway` (REST JSON).
2. **Debugging & adopsi publik lebih sulit**: payload biner Protobuf tidak bisa dibaca mata manusia langsung lewat `curl` tanpa file `.proto` atau `grpcurl`. Arsitektur industri terbaik sering menggabungkan **REST/GraphQL di API Gateway publik** + **gRPC untuk seluruh komunikasi internal antar microservice**!

</details>

### Challenge 2: Pilih Tipe RPC gRPC yang Tepat untuk 3 Fitur Ini

Pilih antara Unary, Server Streaming, Client Streaming, atau Bidirectional Streaming:
1. Mengunggah video rekaman 500 MB dari service transcoding ke storage service dalam potongan 64 KB.
2. Mengecek saldo dompet user (`GetBalance`).
3. Menampilkan log build CI/CD yang mengalir baris demi baris ke CLI developer.

<details>
<summary>Lihat solusi</summary>

1. **Client Streaming RPC** (client mengirim ratusan chunk 64 KB, server membalas 1 URL hasil di akhir).
2. **Unary RPC** (1 request ID -> 1 response saldo).
3. **Server Streaming RPC** (client kirim 1 `build_id`, server men-stream baris log terus-menerus sampai build selesai).

</details>

## Ringkasan

- gRPC memadukan **HTTP/2 multiplexing**, **Protobuf binary**, dan **polyglot codegen** untuk komunikasi microservice super cepat dan type-safe.
- Kuasai 4 mode RPC: **Unary**, **Server Streaming**, **Client Streaming**, dan **Bidirectional Streaming**.

Lanjut ke [Menguasai Protocol Buffers (`proto3`), Instalasi `protoc` + Go Plugins, & Code Generation](/blog/grpc-go-02-protobuf-v3-setup-protoc-golang).
