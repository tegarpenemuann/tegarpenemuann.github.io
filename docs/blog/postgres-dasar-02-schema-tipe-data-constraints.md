---
title: "Desain Schema Relasional, Tipe Data Modern (TIMESTAMPTZ, UUID, NUMERIC, JSONB), dan Constraints"
---

# Desain Schema Relasional, Tipe Data Modern (`TIMESTAMPTZ`, `UUID`, `NUMERIC`, `JSONB`), dan Constraints

Bug data paling mahal di aplikasi produksi sering berawal dari desain tabel yang ceroboh: memakai `FLOAT` untuk uang (menyebabkan error pembulatan), memakai `INT` untuk ID (mentok di 2 miliar), atau mengandalkan validasi aplikasi saja tanpa constraint database. Di bagian ini kita merancang schema E-Commerce & Wallet yang kokoh menggunakan tipe data terbaik PostgreSQL.

## Aturan Emas Pemilihan Tipe Data di PostgreSQL

| Kebutuhan | Hindari | Gunakan di PostgreSQL | Alasan |
|---|---|---|---|
| Primary Key / ID | `INT` (`SERIAL`) | `BIGINT GENERATED ALWAYS AS IDENTITY` atau `UUID` | `BIGINT` tahan hingga 9 kuintiliun baris; `UUID` aman diekspos ke URL publik |
| Uang / Saldo / Harga | `FLOAT` / `DOUBLE` | **`NUMERIC(18, 2)`** atau `BIGINT` (satuan terkecil/sen) | Presisi desimal eksak tanpa error floating-point (`0.1 + 0.2 != 0.3`) |
| Tanggal & Waktu | `TIMESTAMP` (tanpa TZ) | **`TIMESTAMPTZ`** (`TIMESTAMP WITH TIME ZONE`) | Selalu disimpan dalam UTC dan bebas bug beda zona waktu server/client |
| String / Teks | `VARCHAR(255)` kebiasaan lama | **`TEXT`** + `CHECK (char_length(col) <= ...)` | Di PostgreSQL, performa `TEXT` dan `VARCHAR` identik, tetapi `TEXT` lebih mudah diubah batasnya tanpa table rewrite |
| Metadata fleksibel | `JSON` (teks mentah) | **`JSONB`** | Disimpan dalam format biner terurai dan **bisa di-index dengan GIN** |

## Merancang Schema E-Commerce & Wallet dengan Constraints

Database harus menjadi **benteng terakhir integritas data** lewat `PRIMARY KEY`, `FOREIGN KEY`, `UNIQUE`, `NOT NULL`, dan `CHECK`:

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto; -- untuk gen_random_uuid()

CREATE TABLE users (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    public_id   UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    name        TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
    email       TEXT NOT NULL UNIQUE CHECK (email = lower(email)),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE wallets (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
    currency    CHAR(3) NOT NULL DEFAULT 'IDR',
    balance     NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
    version     BIGINT NOT NULL DEFAULT 1,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE products (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sku         TEXT NOT NULL UNIQUE,
    name        TEXT NOT NULL,
    category    TEXT NOT NULL,
    price       NUMERIC(18, 2) NOT NULL CHECK (price > 0),
    stock       INT NOT NULL CHECK (stock >= 0),
    attributes  JSONB NOT NULL DEFAULT '{}'::jsonb,
    deleted_at  TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE orders (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_code  TEXT NOT NULL UNIQUE,
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status      TEXT NOT NULL CHECK (status IN ('PENDING', 'PAID', 'SHIPPED', 'CANCELLED')),
    total_price NUMERIC(18, 2) NOT NULL CHECK (total_price >= 0),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE order_items (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id    BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id  BIGINT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    quantity    INT NOT NULL CHECK (quantity > 0),
    unit_price  NUMERIC(18, 2) NOT NULL CHECK (unit_price > 0)
);
```

Perhatikan detail desain yang menyelamatkan hidup di produksi:

1. **`ON DELETE RESTRICT` pada `wallets` dan `orders`**: mencegah user yang sudah punya histori transaksi terhapus secara tidak sengaja!
2. **`CHECK (balance >= 0)`**: jaring pengaman level database sehingga saldo tidak pernah bisa minus walau ada bug di kode aplikasi.
3. **`unit_price` disimpan di `order_items`**: jika harga di tabel `products` naik besok, nilai invoice order lama tetap akurat!

## Referensi Dokumentasi Resmi

- [PostgreSQL Data Types](https://www.postgresql.org/docs/16/datatype.html)
- [PostgreSQL Constraints](https://www.postgresql.org/docs/16/ddl-constraints.html)
- [PostgreSQL JSON Types (`json` vs `jsonb`)](https://www.postgresql.org/docs/16/datatype-json.html)

## Challenge

### Challenge 1: Uji Constraint `CHECK (balance >= 0)` di `psql`

Sisipkan satu user dan wallet dengan saldo awal `100000.00`, lalu coba jalankan `UPDATE wallets SET balance = balance - 150000.00` dan amati respons PostgreSQL.

<details>
<summary>Lihat solusi</summary>

```sql
INSERT INTO users (name, email) VALUES ('Budi Santoso', 'budi@example.com');
INSERT INTO wallets (user_id, balance) VALUES (1, 100000.00);

-- Akan otomatis ditolak oleh PostgreSQL!
UPDATE wallets SET balance = balance - 150000.00 WHERE user_id = 1;
```

PostgreSQL menolak query dengan error `new row for relation "wallets" violates check constraint "wallets_balance_check"`, sehingga saldo tetap aman di `100000.00`.

</details>

### Challenge 2: Kenapa `email` Memakai `CHECK (email = lower(email))`?

Jelaskan masalah duplikasi akun yang dicegah oleh constraint `CHECK (email = lower(email))` saat digabungkan dengan `UNIQUE`.

<details>
<summary>Lihat solusi</summary>

Di PostgreSQL, `UNIQUE` pada kolom `TEXT` bersifat *case-sensitive* (`Budi@example.com` dan `budi@example.com` dianggap berbeda!). Memaksa nilai tersimpan selalu huruf kecil dengan `CHECK (email = lower(email))` mencegah dua akun mendaftar dengan email sama dalam variasi huruf kapital berbeda (alternatif lainnya adalah memakai unique expression index `CREATE UNIQUE INDEX ON users (lower(email))`).

</details>

## Ringkasan

- Gunakan `BIGINT`/`UUID` untuk ID, `NUMERIC(18,2)` untuk uang, `TIMESTAMPTZ` untuk waktu, `TEXT` untuk string, dan `JSONB` untuk metadata semi-terstruktur.
- Manfaatkan `FOREIGN KEY`, `UNIQUE`, dan `CHECK` agar integritas bisnis terjaga langsung di level PostgreSQL.

Lanjut ke [Query Lanjutan: JOIN, Agregasi, CTE (`WITH`), dan Window Functions](/blog/postgres-dasar-03-query-join-cte-window-function).
