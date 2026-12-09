---
title: "Real-World Case Study (Part 1): E-Wallet Transfer System & Race-Condition-Free Double-Entry Ledger"
---

# Real-World Case Study (Part 1): E-Wallet Transfer System & Race-Condition-Free Double-Entry Ledger

Now we build a **fintech-grade real-world case study**: an **E-Wallet Transfer System & Double-Entry Ledger** powered by **PostgreSQL 16 (Docker Compose) + Go (`database/sql`)**. This design solves 4 critical production challenges:

1. **Idempotency**: double-clicks or network retries never debit an account twice.
2. **Zero Race Conditions**: 50 concurrent transfer requests never produce negative balances or lost updates.
3. **Zero Deadlocks**: simultaneous `A -> B` and `B -> A` transfers never deadlock thanks to `ORDER BY id ASC FOR UPDATE`.
4. **Double-Entry Audit Trail**: every transfer inserts 2 immutable rows in `ledger_entries` (`-amount` for sender, `+amount` for receiver, summing strictly to `0`).

## Double-Entry Ledger Schema (`init/02_ewallet.sql`)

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
    delta       NUMERIC(18, 2) NOT NULL CHECK (delta <> 0), -- negative = debit, positive = credit
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ledger_wallet_created
ON ledger_entries (wallet_id, created_at DESC);
```

## Implementing the Transfer Transaction in Go (`internal/service/transfer_service.go`)

```go
package service

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

var (
	ErrSameWallet          = errors.New("sender and receiver wallets cannot be identical")
	ErrInsufficientBalance = errors.New("insufficient wallet balance")
	ErrWalletNotFound      = errors.New("wallet not found")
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
		return nil, errors.New("transfer amount must be positive")
	}

	tx, err := s.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	// 1. Idempotency check: if already processed, return the original transfer!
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

	// 2. Lock both wallets in ASCENDING ID order (deadlock-free!)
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

	// 3. Insert transfer header
	var transferID int64
	err = tx.QueryRowContext(
		ctx,
		`INSERT INTO transfers (idempotency_key, from_wallet_id, to_wallet_id, amount, status)
		 VALUES ($1, $2, $3, $4, 'COMPLETED') RETURNING id`,
		req.IdempotencyKey, req.FromWalletID, req.ToWalletID, req.Amount,
	).Scan(&transferID)
	if err != nil {
		return nil, fmt.Errorf("failed to insert transfer: %w", err)
	}

	// 4. Insert Double-Entry Ledger rows (-amount sender, +amount receiver)
	if _, err := tx.ExecContext(
		ctx,
		`INSERT INTO ledger_entries (transfer_id, wallet_id, delta)
		 VALUES ($1, $2, $3), ($1, $4, $5)`,
		transferID, req.FromWalletID, -req.Amount, req.ToWalletID, req.Amount,
	); err != nil {
		return nil, err
	}

	// 5. Update both wallet balances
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

## Ledger Balance Reconciliation Queries

In a healthy double-entry system, the global sum of `delta` in `ledger_entries` **must always equal `0`**, and each wallet balance must match its ledger sum:

```sql
-- 1. Global ledger sum must always be 0.00!
SELECT COALESCE(SUM(delta), 0) AS global_balance_check FROM ledger_entries;

-- 2. Reconcile wallets.balance against SUM(ledger_entries.delta)
SELECT
    w.id,
    w.balance AS wallet_balance,
    COALESCE(SUM(l.delta), 0) AS ledger_sum
FROM wallets w
LEFT JOIN ledger_entries l ON l.wallet_id = w.id
GROUP BY w.id, w.balance;
```

## Official Documentation References

- [PostgreSQL Deadlocks](https://www.postgresql.org/docs/16/explicit-locking.html#LOCKING-DEADLOCKS)
- [Go `database/sql` Executing Transactions](https://go.dev/doc/database/execute-transactions)

## Challenges

### Challenge 1: Handle Concurrent Duplicate `idempotency_key` Races

If two HTTP requests carrying the exact same `idempotency_key` arrive at the same millisecond, both could pass the step #1 `SELECT` and one will hit PostgreSQL unique violation (`23505`) at step #3. How should you handle that gracefully?

<details>
<summary>Show solution</summary>

Inspect the PostgreSQL error code for `23505` (`unique_violation`) on `INSERT INTO transfers`, let the transaction roll back, and query `SELECT id, status FROM transfers WHERE idempotency_key = $1` to return `TransferResult{Replayed: true}` cleanly to the caller!

</details>

### Challenge 2: Why Replace `float64` with `int64` Minor Units or `decimal` in Production Go?

Our simplified Go snippet used `float64`. What Go type should you use instead in a real financial service?

<details>
<summary>Show solution</summary>

Use **`int64` minor units** (e.g. cents or whole IDR) or an exact decimal library like **`github.com/shopspring/decimal`** to avoid IEEE-754 binary floating-point rounding drift (such as `0.1 + 0.2 = 0.30000000000000004`).

</details>

## Summary

- Locking wallets via **`ORDER BY id ASC FOR UPDATE`** prevents deadlocks even when two accounts transfer to each other simultaneously.
- Combining **`idempotency_key UNIQUE`**, **`CHECK (balance >= 0)`**, and immutable **Double-Entry `ledger_entries`** guarantees financial correctness and auditability.

Next: [Real-World Case Study (Part 2): Table Partitioning, Full-Text Search (`tsvector`), and JSONB Indexing](/en/blog/postgres-dasar-07-partitioning-jsonb-fts).
