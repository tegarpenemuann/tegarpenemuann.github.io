---
title: "ACID Transactions, MVCC, Isolation Levels, and Locking (SELECT FOR UPDATE)"
---

# ACID Transactions, MVCC, Isolation Levels, and Locking (`SELECT FOR UPDATE`)

When two withdrawal requests hit the same `100,000` wallet at the exact same millisecond, naive read-then-update code lets both requests read `100,000` and both succeed in withdrawing `80,000` (*lost update* / double spend)! In this part we unpack **ACID**, **MVCC**, **Isolation Levels**, and **Pessimistic vs Optimistic Locking** in PostgreSQL.

## 1. How MVCC Works in PostgreSQL

When a row is `UPDATE`d in PostgreSQL, the engine **does not overwrite** the old row in place; it writes a **new row version (tuple)** and marks the old tuple as a *dead tuple* (later reclaimed by **autovacuum**).

As a result:
- Readers (`SELECT`) always see a consistent snapshot without ever blocking writers (`UPDATE`/`INSERT`).
- Writers still serialize via *row-level locks* whenever two transactions attempt to modify the **same row** concurrently.

## 2. Comparing PostgreSQL Isolation Levels

| Isolation Level | Behavior in PostgreSQL | Best Fit |
|---|---|---|
| **`READ COMMITTED`** (Default) | Each statement sees data committed right before that statement begins | Most OLTP workloads (paired with `SELECT ... FOR UPDATE` for balance mutations) |
| **`REPEATABLE READ`** | Every query in the transaction sees a single snapshot taken at transaction start; raises a serialization error on concurrent update conflicts | Consistent financial reports, balance mutations with retry loops |
| **`SERIALIZABLE`** | Guarantees outcomes equivalent to strictly serial execution; raises error `40001` on conflicts | Strict cross-table invariants (requires application retry logic) |

## 3. Pessimistic Locking (`SELECT ... FOR UPDATE`) vs Optimistic Locking

### A. Pessimistic Locking (`SELECT ... FOR UPDATE`)

Locks matching rows exclusively until `COMMIT` or `ROLLBACK`. Competing transactions calling `FOR UPDATE` on the same row wait cleanly in line:

```sql
BEGIN;

-- Lock user 1's wallet row until COMMIT
SELECT id, balance
FROM wallets
WHERE user_id = 1
FOR UPDATE;

-- Verify sufficient balance in app logic, then deduct
UPDATE wallets
SET balance = balance - 80000, updated_at = NOW()
WHERE user_id = 1;

COMMIT;
```

### B. Safe Job Queues in PostgreSQL with `FOR UPDATE SKIP LOCKED`

PostgreSQL also makes a rock-solid queue for patterns like **Transactional Outbox** using **`SKIP LOCKED`**: workers claim unlocked rows immediately without waiting on each other!

```sql
BEGIN;

SELECT id, payload
FROM outbox_events
WHERE status = 'PENDING'
ORDER BY id
LIMIT 10
FOR UPDATE SKIP LOCKED;

-- Process & mark DONE
COMMIT;
```

### C. Optimistic Locking (`version` Column)

Ideal for low-contention edits so you never hold database locks across user think-time:

```sql
UPDATE wallets
SET balance = balance - 50000,
    version = version + 1,
    updated_at = NOW()
WHERE id = 1
  AND version = 5
  AND balance >= 50000;
```

If `RowsAffected == 0`, another transaction updated the row first (or balance is insufficient), so your code can re-read or fail cleanly.

## 4. Preventing Deadlocks with Deterministic Lock Ordering

A **deadlock** occurs when Transaction 1 locks Wallet A then waits for Wallet B, while Transaction 2 simultaneously locks Wallet B then waits for Wallet A!

Golden anti-deadlock rule: **always acquire row locks in ascending ID order (`ORDER BY id ASC`)**:

```sql
SELECT id, balance
FROM wallets
WHERE id IN (10, 25)
ORDER BY id ASC
FOR UPDATE;
```

Because both `10 -> 25` and `25 -> 10` transfers lock ID `10` first and `25` second, **deadlocks become impossible**!

## Official Documentation References

- [PostgreSQL Concurrency Control & MVCC](https://www.postgresql.org/docs/16/mvcc.html)
- [PostgreSQL Transaction Isolation](https://www.postgresql.org/docs/16/transaction-iso.html)
- [Explicit Row-Level Locking (`FOR UPDATE`, `SKIP LOCKED`)](https://www.postgresql.org/docs/16/explicit-locking.html#LOCKING-ROWS)

## Challenges

### Challenge 1: Observe Row-Level Locking Live Across 2 `psql` Terminals

Open two `psql` terminals to `learn_postgres`. In Terminal 1 run `BEGIN; SELECT * FROM wallets WHERE user_id = 1 FOR UPDATE;`, then in Terminal 2 run `UPDATE wallets SET balance = balance + 1000 WHERE user_id = 1;`. Watch what happens before and after Terminal 1 runs `COMMIT;`.

<details>
<summary>Show solution</summary>

Terminal 2 **blocks (waits)** because `user_id = 1` is exclusively locked by Terminal 1. The instant Terminal 1 executes `COMMIT;`, the lock releases and Terminal 2's `UPDATE` completes cleanly on top of the latest committed row version.

</details>

### Challenge 2: Why Is `SKIP LOCKED` Essential for Multi-Worker Outbox Processing?

Compare plain `FOR UPDATE` against `FOR UPDATE SKIP LOCKED` when 5 workers poll `outbox_events` concurrently.

<details>
<summary>Show solution</summary>

With plain `FOR UPDATE`, Workers 2 through 5 **stall waiting** for Worker 1 to finish committing the top 10 rows. With `FOR UPDATE SKIP LOCKED`, Worker 2 skips the rows locked by Worker 1 and immediately claims the next 10 unlocked rows in parallel!

</details>

## Summary

- MVCC ensures `SELECT` never blocks `UPDATE`/`INSERT`, yet read-check-write mutations on balances still require explicit transactions and locking.
- Use `SELECT ... FOR UPDATE` with **`ORDER BY id ASC`** for deadlock-free transfers, and `FOR UPDATE SKIP LOCKED` for parallel worker queues.
- Use Optimistic Locking (`WHERE id = ? AND version = ?`) for low-contention updates without long-held locks.

Next: [Real-World Case Study (Part 1): E-Wallet Transfer System & Race-Condition-Free Double-Entry Ledger](/en/blog/postgres-dasar-06-studi-kasus-ewallet-ledger).
