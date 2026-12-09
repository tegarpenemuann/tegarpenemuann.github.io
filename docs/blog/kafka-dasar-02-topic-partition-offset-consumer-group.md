---
title: "Topic, Partition, Offset, Consumer Group, dan Rebalancing"
---

# Topic, Partition, Offset, Consumer Group, dan Rebalancing

Memahami hubungan antara **Partition**, **Message Key**, **Offset**, dan **Consumer Group** adalah inti dari menguasai Apache Kafka. Salah memilih jumlah partition atau key bisa membuat urutan transaksi acak atau membuat scaling consumer menjadi sia-sia.

## Partition dan Jaminan Urutan dengan Message Key

Sebuah Topic dipecah menjadi beberapa **Partition** (misalnya Partition 0, 1, 2). Kafka **hanya menjamin urutan pesan di dalam satu partition**, bukan lintas seluruh topic!

Agar seluruh transaksi milik `ACC-101` (`DEPOSIT 500.000` lalu `WITHDRAW 200.000`) selalu diproses berurutan, producer wajib mengisi **`Key = "ACC-101"`**. Kafka menjalankan fungsi hash (`hash(key) % num_partitions`) sehingga setiap event dengan key yang sama **selalu masuk ke partition yang sama**:

```text
Topic: payments.transactions (3 Partitions)

Partition 0: [offset 0: ACC-101 DEPOSIT] -> [offset 1: ACC-101 WITHDRAW]
Partition 1: [offset 0: ACC-205 DEPOSIT] -> [offset 1: ACC-205 TRANSFER]
Partition 2: [offset 0: ACC-309 DEPOSIT]
```

## Cara Kerja Consumer Group (Scaling vs Fan-Out)

Satu konsep paling brilian di Kafka adalah **Consumer Group**:

1. **Di dalam Consumer Group yang SAMA (Scaling / Competing Consumers)**:
   - Setiap partition hanya dibaca oleh **tepat satu** consumer instance dalam grup tersebut.
   - Jika Topic punya 3 partition dan `ledger-group` menjalankan 3 worker, tiap worker mendapat 1 partition.
   - **Penting**: jika kamu menjalankan 5 worker untuk topic 3 partition, **2 worker akan menganggur (idle)**! Jumlah partition menentukan batas maksimal paralelisme satu Consumer Group.
2. **Antar Consumer Group yang BERBEDA (Pub/Sub Fan-Out)**:
   - Setiap Consumer Group memiliki posisi **offset sendiri**!
   - Artinya `ledger-group`, `fraud-group`, dan `analytics-group` semuanya menerima **100% salinan aliran event yang sama** dari satu topic `payments.transactions` tanpa perlu menduplikasi queue!

```text
                       +---> [ ledger-group ]    (Worker 1: P0,P1 | Worker 2: P2)
Topic                  |
payments.transactions -+---> [ fraud-group ]     (Worker 1: P0,P1,P2)
(P0, P1, P2)           |
                       +---> [ analytics-group ] (Worker 1: P0,P1,P2)
```

## Committed Offset dan Rebalancing

- Setiap Consumer Group menyimpan posisi terakhir yang selesai dibaca (*committed offset*) ke topic internal Kafka **`__consumer_offsets`**.
- **Consumer Lag** = `Log End Offset (pesan terbaru di broker) - Current Committed Offset`. Semakin kecil lag, semakin real-time consumer kamu.
- **Rebalancing**: ketika satu worker baru bergabung atau crash di dalam Consumer Group, Kafka otomatis membagi ulang kepemilikan partition ke anggota grup yang masih hidup.

## Uji Key Partitioning Lewat CLI

Kirim pesan memakai pemisah key (`:`):

```bash
docker exec -it learn_kafka /opt/kafka/bin/kafka-console-producer.sh \
  --bootstrap-server localhost:29092 \
  --topic payments.transactions \
  --property parse.key=true \
  --property key.separator=:
```

Ketik beberapa baris:

```text
ACC-101:{"amount":500000,"type":"DEPOSIT"}
ACC-101:{"amount":200000,"type":"WITHDRAW"}
ACC-205:{"amount":150000,"type":"DEPOSIT"}
```

Lalu baca dengan menampilkan key, partition, dan offset:

```bash
docker exec -it learn_kafka /opt/kafka/bin/kafka-console-consumer.sh \
  --bootstrap-server localhost:29092 \
  --topic payments.transactions \
  --group demo-inspector \
  --from-beginning \
  --property print.key=true \
  --property print.partition=true \
  --property print.offset=true
```

Perhatikan bahwa kedua pesan `ACC-101` pasti mendarat di nomor `Partition` yang sama persis!

## Referensi Dokumentasi Resmi

- [Kafka Topics and Logs](https://kafka.apache.org/documentation/#intro_topics)
- [Kafka Consumers and Consumer Groups](https://kafka.apache.org/documentation/#intro_consumers)

## Challenge

### Challenge 1: Prediksi Pembagian Partition Saat Scaling Consumer

Sebuah topic memiliki **4 partition**. Berapa partition yang diterima masing-masing instance jika:
1. `ledger-group` punya 2 consumer instance.
2. `ledger-group` punya 6 consumer instance.
3. Pada saat bersamaan, `fraud-group` baru ditambahkan dengan 1 consumer instance.

<details>
<summary>Lihat solusi</summary>

1. **2 instance di `ledger-group`**: masing-masing menerima **2 partition** (misal Worker 1: P0, P1; Worker 2: P2, P3).
2. **6 instance di `ledger-group`**: 4 instance menerima masing-masing **1 partition**, sedangkan **2 instance menganggur (idle)** karena 1 partition tidak pernah dibaca 2 consumer dalam grup yang sama.
3. **1 instance di `fraud-group`**: menerima **seluruh 4 partition** secara independen tanpa mengganggu `ledger-group`.

</details>

### Challenge 2: Cek Status Consumer Group dan Lag via CLI

Jalankan perintah `kafka-consumer-groups.sh` untuk memeriksa `CURRENT-OFFSET`, `LOG-END-OFFSET`, dan `LAG` milik grup `demo-inspector`.

<details>
<summary>Lihat solusi</summary>

```bash
docker exec -it learn_kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:29092 \
  --describe --group demo-inspector
```

</details>

## Ringkasan

- Gunakan **Message Key** (seperti `account_id` atau `order_id`) untuk menjamin urutan ketat event milik entitas yang sama di dalam satu partition.
- **Consumer Group yang sama** membagi beban partition (maksimal sejumlah partition), sedangkan **Consumer Group berbeda** masing-masing menerima seluruh event secara independen.
- Offset tiap grup disimpan di `__consumer_offsets`, dan selisihnya terhadap ujung log disebut **Consumer Lag**.

Lanjut ke [Producer dan Consumer Kafka dengan Go (`segmentio/kafka-go`)](/blog/kafka-dasar-03-producer-consumer-go-kafka).
