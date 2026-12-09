---
title: "Pengenalan RabbitMQ: Konsep Message Broker dan Setup Docker Compose"
---

# Pengenalan RabbitMQ: Konsep Message Broker dan Setup Docker Compose

Di aplikasi backend skala nyata, tidak semua pekerjaan cocok dijalankan secara sinkron di dalam satu HTTP request. Mengirim email, memproses gambar, menghitung laporan, atau menyinkronkan stok antar layanan bisa membuat respons API lambat dan rapuh jika salah satu layanan sedang down. Di seri 8 bagian zero to hero ini, kita belajar **RabbitMQ** dijalankan dengan **Docker Compose**, mulai dari konsep dasar hingga membangun **studi kasus nyata sistem pemrosesan order e-commerce** (Order API, Inventory Worker, Notification Worker, Retry Queue, dan Dead Letter Queue).

## Kenapa Membutuhkan Message Broker?

Bayangkan endpoint `POST /orders` yang harus melakukan 4 hal sekaligus secara sinkron:

1. Menyimpan order ke database (20 ms)
2. Memotong stok di layanan inventory (80 ms)
3. Mengirim email invoice lewat SMTP pihak ketiga (1.500 ms)
4. Mengirim notifikasi push/WhatsApp (600 ms)

Jika layanan email sedang lambat atau down, seluruh checkout pengguna ikut gagal! Dengan **RabbitMQ**, `Order API` cukup menyimpan order dan mengirim pesan event `order.created` ke broker (~2 ms), lalu langsung membalas pengguna. Worker di belakang layar akan memproses pekerjaan berat tersebut secara asinkron dan andal.

Manfaat utama RabbitMQ:

- **Decoupling antar layanan**: producer tidak perlu tahu berapa banyak consumer yang mendengarkan event.
- **Traffic spike buffering**: saat flash sale terjadi lonjakan ribuan request per detik, pesan tertahan rapi di antrean sementara worker memproses sesuai kapasitasnya.
- **Reliabilitas dan retry**: pesan tetap tersimpan di disk dan bisa dicoba ulang otomatis jika worker gagal sementara.

## Konsep Inti AMQP di RabbitMQ

Alur pesan di RabbitMQ mengikuti protokol **AMQP 0-9-1**:

```text
Producer --> [ Exchange ] --(Binding + Routing Key)--> [ Queue ] --> Consumer
```

- **Producer**: aplikasi yang mengirim (publish) pesan.
- **Exchange**: kantor pos yang menerima pesan dari producer dan menentukan ke queue mana pesan diarahkan.
- **Binding**: aturan penghubung antara Exchange dan Queue (sering memakai `routing key`).
- **Queue**: antrean penyimpan pesan sampai diambil dan diselesaikan oleh consumer.
- **Consumer**: worker yang menerima dan memproses pesan dari queue.
- **Virtual Host (`vhost`)**: ruang isolasi logis (mirip namespace) untuk memisahkan environment atau aplikasi dalam satu server RabbitMQ.

## Menjalankan RabbitMQ dengan Docker Compose

Gunakan image resmi `rabbitmq:3.13-management-alpine` yang sudah menyertakan plugin **Management Web UI** di port `15672` selain port AMQP `5672`.

Buat file `docker-compose.yml`:

```yaml
services:
  rabbitmq:
    image: rabbitmq:3.13-management-alpine
    container_name: learn_rabbitmq
    restart: unless-stopped
    environment:
      RABBITMQ_DEFAULT_USER: ${RABBITMQ_USER:-admin}
      RABBITMQ_DEFAULT_PASS: ${RABBITMQ_PASS:-secret123}
      RABBITMQ_DEFAULT_VHOST: ${RABBITMQ_VHOST:-/}
    ports:
      - "5672:5672"     # Port protokol AMQP (untuk aplikasi/worker)
      - "15672:15672"   # Port Management Web UI & HTTP API
    volumes:
      - rabbitmq_data:/var/lib/rabbitmq
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "-q", "ping"]
      interval: 10s
      timeout: 5s
      retries: 10

volumes:
  rabbitmq_data:
```

Jalankan RabbitMQ dan pastikan statusnya `healthy`:

```bash
docker compose up -d rabbitmq
docker compose ps
```

Buka browser ke `http://localhost:15672`, lalu login dengan `admin` / `secret123`.

## Eksplorasi Management UI dan `rabbitmqctl`

Di Management UI (`http://localhost:15672`), kamu bisa memantau:

- **Overview**: grafik jumlah pesan masuk/keluar per detik (`Message rates`) dan total pesan siap/unacked.
- **Connections & Channels**: daftar aplikasi yang sedang terhubung.
- **Exchanges & Queues**: membuat, mengirim pesan uji coba secara manual (**Publish message**), dan mengintip isi pesan (**Get messages**).

Kamu juga bisa mengecek status lewat CLI di dalam container:

```bash
docker exec -it learn_rabbitmq rabbitmq-diagnostics status
docker exec -it learn_rabbitmq rabbitmqctl list_queues name messages_ready messages_unacknowledged
```

## Referensi Dokumentasi Resmi

- [Dokumentasi Resmi RabbitMQ](https://www.rabbitmq.com/docs)
- [AMQP 0-9-1 Model Explained](https://www.rabbitmq.com/tutorials/amqp-concepts)
- [RabbitMQ Official Docker Image](https://hub.docker.com/_/rabbitmq)

## Challenge

### Challenge 1: Uji Kirim dan Baca Pesan Lewat Management UI

Setelah `docker compose up -d rabbitmq` berjalan, buka Management UI (`http://localhost:15672`), buat satu queue bernama `hello.queue`, kirim pesan teks `"Halo dari Management UI"` lewat menu **Publish message**, lalu baca pesan tersebut lewat menu **Get messages**.

<details>
<summary>Lihat solusi</summary>

1. Buka tab **Queues and Streams** -> **Add a new queue** -> isi Name `hello.queue`, Durability `Durable`, lalu klik **Add queue**.
2. Klik `hello.queue` -> buka bagian **Publish message** -> isi Payload `Halo dari Management UI` -> klik **Publish message**.
3. Buka bagian **Get messages** -> pilih Ack Mode `Ack message requeue false` -> klik **Get Message(s)** untuk membaca sekaligus mengonsumsi pesan.

</details>

### Challenge 2: Cek Daftar Queue Lewat `rabbitmqctl`

Jalankan perintah Docker untuk menampilkan seluruh queue beserta jumlah pesan yang siap (`messages_ready`) dan belum di-ACK (`messages_unacknowledged`).

<details>
<summary>Lihat solusi</summary>

```bash
docker exec -it learn_rabbitmq rabbitmqctl list_queues name durable messages_ready messages_unacknowledged
```

</details>

## Ringkasan

- RabbitMQ memisahkan producer dan consumer melalui arsitektur `Producer -> Exchange -> Queue -> Consumer`.
- Image `rabbitmq:3.13-management-alpine` menyediakan port AMQP (`5672`), Management UI (`15672`), dan healthcheck siap pakai via Docker Compose.
- Volume `rabbitmq_data` menjaga metadata queue durable dan pesan persisten tetap aman saat container di-restart.

Lanjut ke [Producer, Consumer, dan Work Queue dengan Go (amqp091-go)](/blog/rabbitmq-dasar-02-producer-consumer-work-queue).
