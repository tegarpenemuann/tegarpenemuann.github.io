---
title: "Transaksi ACID, MVCC, Isolation Level, dan Locking (SELECT FOR UPDATE)"
---

# Transaksi ACID, MVCC, Isolation Level, dan Locking (`SELECT FOR UPDATE`)

Ketika dua request penarikan saldo datang di milidetik yang sama untuk satu dompet bernilai `Rp 100.000`, tanpa kontrol konkurensi yang benar keduanya bisa sama-sama membaca `100.000` lalu sama-sama sukses menarik `80.000` (*lost update* / double spend)! Di bagian ini kita membedah **ACID**, **MVCC**, **Isolation Levels**, serta **Pessimistic vs Optimistic Locking** di PostgreSQL.

## 1. Bagaimana MVCC Bekerja di PostgreSQL?

Di PostgreSQL, saat baris di-`UPDATE`, PostgreSQL **tidak menimpa** baris lama di tempat, melainkan membuat **versi baris baru (tuple)** dan menandai tuple lama sebagai *dead tuple* (yang nantinya dibersihkan oleh **autovacuum**).

Hasilnya:
- Pembaca (`SELECT`) selalu melihat snapshot data yang konsisten tanpa pernah memblokir penulis (`UPDATE`/`INSERT`).
- Penulis tetap saling mengunci (*row-level lock*) bila mencoba mengubah **baris yang sama** secara bersamaan.

## 2. Perbandingan Isolation Level di PostgreSQL

| Isolation Level | Perilaku di PostgreSQL | Cocok Untuk |
|---|---|---|
| **`READ COMMITTED`** (Default) | Setiap query melihat data yang sudah di-commit tepat sebelum query itu dimulai | Mayoritas operasi OLTP harian (dipasangkan dengan `SELECT ... FOR UPDATE` saat mutasi saldo) |
| **`REPEATABLE READ`** | Seluruh query dalam 1 transaksi melihat snapshot konsisten saat transaksi mulai; error serialization jika baris yang sama diubah transaksi lain | Laporan keuangan konsisten, mutasi saldo dengan retry loop |
| **`SERIALIZABLE`** | Menjamin hasil seolah transaksi berjalan satu per satu; error `40001` bila ada konflik | Aturan bisnis lintas banyak tabel yang sangat ketat (wajib retry di aplikasi) |

## 3. Pessimistic Locking (`SELECT ... FOR UPDATE`) vs Optimistic Locking

### A. Pessimistic Locking (`SELECT ... FOR UPDATE`)

Mengunci baris target secara eksklusif sampai transaksi `COMMIT` atau `ROLLBACK`. Transaksi lain yang juga memanggil `FOR UPDATE` pada baris sama akan menunggu giliran dengan rapi:

```sql
BEGIN;

-- Kunci baris wallet user 1 sampai COMMIT
SELECT id, balance
FROM wallets
WHERE user_id = 1
FOR UPDATE;

-- Cek saldo cukup di aplikasi, lalu kurangi
UPDATE wallets
SET balance = balance - 80000, updated_at = NOW()
WHERE user_id = 1;

COMMIT;
```

### B. Job Queue Aman di PostgreSQL dengan `FOR UPDATE SKIP LOCKED`

PostgreSQL juga sangat andal untuk antrean worker sederhana (misal **Transactional Outbox**!) memakai **`SKIP LOCKED`**: worker mengambil baris yang belum dikunci tanpa saling menunggu!

```sql
BEGIN;

SELECT id, payload
FROM outbox_events
WHERE status = 'PENDING'
ORDER BY id
LIMIT 10
FOR UPDATE SKIP LOCKED;

-- Proses & tandai DONE
COMMIT;
```

### C. Optimistic Locking (Kolom `version`)

Cocok untuk form edit profil/stok dengan konflik rendah agar tidak menahan lock database lama:

```sql
UPDATE wallets
SET balance = balance - 50000,
    version = version + 1,
    updated_at = NOW()
WHERE id = 1
  AND version = 5
  AND balance >= 50000;
```

Jika `RowsAffected == 0`, artinya transaksi lain sudah lebih dulu mengubah baris tersebut (atau saldo tidak cukup) sehingga aplikasi bisa membaca ulang dan retry.

## 4. Mencegah Deadlock dengan Urutan Lock Konsisten

**Deadlock** terjadi jika Transaksi 1 mengunci Wallet A lalu menunggu Wallet B, sementara pada saat bersamaan Transaksi 2 mengunci Wallet B lalu menunggu Wallet A!

Aturan emas anti-deadlock: **selalu kunci baris dalam urutan ID menaik (`ORDER BY id ASC`)**:

```sql
SELECT id, balance
FROM wallets
WHERE id IN (10, 25)
ORDER BY id ASC
FOR UPDATE;
```

Dengan selalu mengunci ID `10` terlebih dahulu baru `25`, baik transfer `10 -> 25` maupun `25 -> 10` selalu mengambil lock dengan urutan identik -> **0% kemungkinan deadlock**!

## Referensi Dokumentasi Resmi

- [PostgreSQL Concurrency Control & MVCC](https://www.postgresql.org/docs/16/mvcc.html)
- [PostgreSQL Transaction Isolation](https://www.postgresql.org/docs/16/transaction-iso.html)
- [Explicit Row-Level Locking (`FOR UPDATE`, `SKIP LOCKED`)](https://www.postgresql.org/docs/16/explicit-locking.html#LOCKING-ROWS)

## Challenge

### Challenge 1: Simulasikan Row-Level Locking di 2 Terminal `psql`

Buka dua terminal `psql` ke container `learn_postgres`. Di Terminal 1 jalankan `BEGIN; SELECT * FROM wallets WHERE user_id = 1 FOR UPDATE;`, lalu di Terminal 2 jalankan `UPDATE wallets SET balance = balance + 1000 WHERE user_id = 1;`. Amati apa yang terjadi sebelum dan sesudah Terminal 1 memanggil `COMMIT;`.

<details>
<summary>Lihat solusi</summary>

Terminal 2 akan **tertahan (waiting)** karena baris `user_id = 1` sedang dikunci eksklusif oleh Terminal 1. Begitu Terminal 1 menjalankan `COMMIT;`, lock langsung dilepas dan query `UPDATE` di Terminal 2 langsung tereksekusi bersih di atas versi baris terbaru.

</details>

### Challenge 2: Kenapa `SKIP LOCKED` Penting untuk Multi-Worker Outbox?

Apa bedanya memakai `FOR UPDATE` biasa dibanding `FOR UPDATE SKIP LOCKED` saat 5 worker mengambil job dari tabel `outbox_events` bersamaan?

<details>
<summary>Lihat solusi</summary>

Dengan `FOR UPDATE` biasa, Worker 2 sampai 5 akan **terblokir menunggu** Worker 1 selesai meng-commit 10 baris teratas. Dengan `FOR UPDATE SKIP LOCKED`, Worker 2 langsung melompati baris yang sedang dikunci Worker 1 dan mengambil 10 baris berikutnya secara paralel!

</details>

## Ringkasan

- MVCC membuat `SELECT` tidak memblokir `UPDATE`/`INSERT`, namun operasi baca-cek-tulis pada saldo wajib memakai transaksi + locking.
- Gunakan `SELECT ... FOR UPDATE` dengan **`ORDER BY id ASC`** untuk transfer antar-akun bebas deadlock, dan `FOR UPDATE SKIP LOCKED` untuk antrean worker paralel.
- Gunakan Optimistic Locking (`WHERE id = ? AND version = ?`) saat konflik jarang terjadi dan transaksi melibatkan interaksi pengguna.

Lanjut ke [Studi Kasus Nyata (Bagian 1): Sistem Transfer E-Wallet & Double-Entry Ledger Anti Race Condition](/blog/postgres-dasar-06-studi-kasus-ewallet-ledger).
