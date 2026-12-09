---
title: "Studi Kasus Nyata (Bagian 1): Sistem Transfer E-Wallet & Double-Entry Ledger Anti Race Condition"
---

# Studi Kasus Nyata (Bagian 1): Sistem Transfer E-Wallet & Double-Entry Ledger Anti Race Condition

Sekarang kita membangun **studi kasus nyata kelas fintech**: **Sistem Transfer E-Wallet & Double-Entry Ledger** di atas **PostgreSQL 16 (Docker Compose) + Go (`pgx`/`database/sql`)**. Sistem ini memecahkan 4 tantangan paling kritis di dunia nyata:

1. **Idempotency**: tombol transfer ditekan 2 kali atau network timeout + retry tidak pernah mendebit dua kali.
2. **Zero Race Condition**: 50 request transfer paralel tidak pernah membuat saldo negatif atau hilang.
3. **Zero Deadlock**: transfer `A -> B` dan `B -> A` di milidetik yang sama tetap sukses tanpa deadlock berkat `ORDER BY id ASC FOR UPDATE`.
4. **Audit Trail Double-Entry**: setiap transfer menghasilkan 2 baris permanen di `ledger_entries` (`-amount` di pengirim dan `+amount` di penerima, total sum selalu `0`).

## Schema Double-Entry Ledger (`init/02_ewallet.sql`)

```sql
CREATE TABLE transfers (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    idempotency_key TEXT NOT NULL UNIQUE,
    from_wallet_id  BIGINT NOT NULL REFERENCES wallets(id),
    to_wallet_id    BIGINT NOT NULL REFERENCES wallets(id),
    amount          NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
    status          TEXT NOT NULL CHECK (status IN ('COMPLETED', 'FAILED')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (from_wallet_id <> to_wallet_id)
);

CREATE TABLE ledger_entries (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    transfer_id BIGINT NOT NULL REFERENCES transfers(id),
    wallet_id   BIGINT NOT NULL REFERENCES wallets(id),
    delta       NUMERIC(18, 2) NOT NULL CHECK (delta <> 0), -- negatif = debit, positif = kredit
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ledger_wallet_created
ON ledger_entries (wallet_id, created_at DESC);
```

## Implementasi Transaksi Transfer di Go (`internal/service/transfer_service.go`)

```go
package service

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

var (
	ErrSameWallet          = errors.New("wallet pengirim dan penerima tidak boleh sama")
	ErrInsufficientBalance = errors.New("saldo tidak mencukupi")
	ErrWalletNotFound      = errors.New("wallet tidak ditemukan")
)

type TransferRequest struct {
	IdempotencyKey string
	FromWalletID   int64
	ToWalletID     int64
	Amount         float64
}

type TransferResult struct {
	TransferID int64  `json:"transfer_id"`
	Status     string `json:"status"`
	Replayed   bool   `json:"replayed"`
}

type TransferService struct {
	db *sql.DB
}

func NewTransferService(db *sql.DB) *TransferService {
	return &TransferService{db: db}
}

func (s *TransferService) Transfer(ctx context.Context, req TransferRequest) (*TransferResult, error) {
	if req.FromWalletID == req.ToWalletID {
		return nil, ErrSameWallet
	}
	if req.Amount <= 0 {
		return nil, errors.New("nominal transfer harus lebih dari 0")
	}

	tx, err := s.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	// 1. Cek Idempotency: jika transfer dengan key ini sudah ada, kembalikan hasil lama!
	var existingID int64
	var existingStatus string
	err = tx.QueryRowContext(
		ctx,
		`SELECT id, status FROM transfers WHERE idempotency_key = $1`,
		req.IdempotencyKey,
	).Scan(&existingID, &existingStatus)
	if err == nil {
		return &TransferResult{TransferID: existingID, Status: existingStatus, Replayed: true}, nil
	} else if !errors.Is(err, sql.ErrNoRows) {
		return nil, err
	}

	// 2. Kunci kedua wallet dengan URUTAN ID MENAIK (anti-deadlock!)
	firstID, secondID := req.FromWalletID, req.ToWalletID
	if firstID > secondID {
		firstID, secondID = secondID, firstID
	}

	rows, err := tx.QueryContext(
		ctx,
		`SELECT id, balance FROM wallets WHERE id IN ($1, $2) ORDER BY id ASC FOR UPDATE`,
		firstID, secondID,
	)
	if err != nil {
		return nil, err
	}

	balances := map[int64]float64{}
	for rows.Next() {
		var id int64
		var bal float64
		if err := rows.Scan(&id, &bal); err != nil {
			rows.Close()
			return nil, err
		}
		balances[id] = bal
	}
	rows.Close()

	fromBal, okFrom := balances[req.FromWalletID]
	_, okTo := balances[req.ToWalletID]
	if !okFrom || !okTo {
		return nil, ErrWalletNotFound
	}
	if fromBal < req.Amount {
		return nil, ErrInsufficientBalance
	}

	// 3. Catat header transfer
	var transferID int64
	err = tx.QueryRowContext(
		ctx,
		`INSERT INTO transfers (idempotency_key, from_wallet_id, to_wallet_id, amount, status)
		 VALUES ($1, $2, $3, $4, 'COMPLETED') RETURNING id`,
		req.IdempotencyKey, req.FromWalletID, req.ToWalletID, req.Amount,
	).Scan(&transferID)
	if err != nil {
		return nil, fmt.Errorf("gagal insert transfer: %w", err)
	}

	// 4. Catat Double-Entry Ledger (-amount di pengirim, +amount di penerima)
	if _, err := tx.ExecContext(
		ctx,
		`INSERT INTO ledger_entries (transfer_id, wallet_id, delta)
		 VALUES ($1, $2, $3), ($1, $4, $5)`,
		transferID, req.FromWalletID, -req.Amount, req.ToWalletID, req.Amount,
	); err != nil {
		return nil, err
	}

	// 5. Perbarui saldo kedua wallet
	if _, err := tx.ExecContext(
		ctx,
		`UPDATE wallets SET balance = balance - $1, version = version + 1, updated_at = NOW() WHERE id = $2`,
		req.Amount, req.FromWalletID,
	); err != nil {
		return nil, err
	}
	if _, err := tx.ExecContext(
		ctx,
		`UPDATE wallets SET balance = balance + $1, version = version + 1, updated_at = NOW() WHERE id = $2`,
		req.Amount, req.ToWalletID,
	); err != nil {
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}

	return &TransferResult{TransferID: transferID, Status: "COMPLETED", Replayed: false}, nil
}
```

## Query Rekonsiliasi Audit Saldo

Di sistem double-entry yang sehat, total seluruh `delta` di `ledger_entries` **harus selalu `0`**, dan saldo setiap wallet harus cocok dengan jumlah `delta`-nya:

```sql
-- 1. Total global ledger harus 0.00!
SELECT COALESCE(SUM(delta), 0) AS global_balance_check FROM ledger_entries;

-- 2. Bandingkan saldo tabel wallets vs hasil penjumlahan ledger_entries
SELECT
    w.id,
    w.balance AS wallet_balance,
    COALESCE(SUM(l.delta), 0) AS ledger_sum
FROM wallets w
LEFT JOIN ledger_entries l ON l.wallet_id = w.id
GROUP BY w.id, w.balance;
```

## Referensi Dokumentasi Resmi

- [PostgreSQL Deadlocks](https://www.postgresql.org/docs/16/explicit-locking.html#LOCKING-DEADLOCKS)
- [Go `database/sql` Executing Transactions](https://go.dev/doc/database/execute-transactions)

## Challenge

### Challenge 1: Tangani Konflik `idempotency_key` Saat 2 Request Identik Datang Bersamaan

Jika dua request HTTP dengan `idempotency_key` yang persis sama masuk di milidetik yang sama, keduanya bisa sama-sama lolos cek `SELECT` langkah #1 lalu salah satunya kena error PostgreSQL unique violation (`23505`) di langkah #3. Bagaimana cara menangani kasus ini?

<details>
<summary>Lihat solusi</summary>

Tangkap error PostgreSQL code `23505` (`unique_violation`) pada `INSERT INTO transfers`, lalu lakukan rollback transaksi tersebut dan jalankan query `SELECT id, status FROM transfers WHERE idempotency_key = $1` untuk mengembalikan hasil `TransferResult{Replayed: true}` secara mulus kepada client!

</details>

### Challenge 2: Kenapa Memakai `NUMERIC` di DB Namun Sebaiknya Pakai `int64` (Satuan Terkecil) di Go?

Pada kode di atas kita memakai `float64` untuk penyederhanaan contoh. Untuk sistem keuangan sungguhan di Go, tipe apa yang sebaiknya menggantikan `float64`?

<details>
<summary>Lihat solusi</summary>

Gunakan **`int64` dalam satuan terkecil** (misal sen atau rupiah bulat tanpa desimal) atau library desimal presisi eksak seperti **`github.com/shopspring/decimal`** agar tidak pernah muncul kesalahan pembulatan biner IEEE-754 (misalnya `0.1 + 0.2 = 0.30000000000000004`).

</details>

## Ringkasan

- Mengunci wallet dengan **`ORDER BY id ASC FOR UPDATE`** menghilangkan deadlock bahkan saat dua akun saling mentransfer secara simultan.
- **`idempotency_key UNIQUE`** + **`CHECK (balance >= 0)`** + **Double-Entry `ledger_entries`** memberikan keamanan finansial dan auditabilitas penuh.

Lanjut ke [Studi Kasus Nyata (Bagian 2): Table Partitioning, Pencarian Full-Text (`tsvector`), dan JSONB Indexing](/blog/postgres-dasar-07-partitioning-jsonb-fts).
