---
title: "Database Migrations with golang-migrate and GORM Entities"
---

# Database Migrations with golang-migrate and GORM Entities

While GORM's `db.AutoMigrate(...)` is convenient for quick prototypes, production services need versioned, reviewable, and reversible SQL migrations. In this part we use **`golang-migrate`** to create SQL migrations for `users`, `refresh_tokens`, and `todos`, then map them to GORM entity structs.

## Why Use `golang-migrate`?

- **Explicit schema history**: every change is tracked as paired `.up.sql` and `.down.sql` files in Git.
- **Production-safe**: indexes, foreign keys, and column renames are written explicitly in SQL.
- **Reversible**: roll back faulty changes with `migrate down 1`.

Install the `migrate` CLI with PostgreSQL support:

```bash
go install -tags 'postgres' github.com/golang-migrate/migrate/v4/cmd/migrate@latest
migrate -version
```

You can also run migrations via the official `migrate/migrate` Docker image without a local install.

## Creating SQL Migration Files

Generate three sequential migrations for `users`, `refresh_tokens`, and `todos`:

```bash
migrate create -ext sql -dir migrations -seq create_users_table
migrate create -ext sql -dir migrations -seq create_refresh_tokens_table
migrate create -ext sql -dir migrations -seq create_todos_table
```

### 1. `users` Table

`migrations/000001_create_users_table.up.sql`:

```sql
CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    avatar_path TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
```

`migrations/000001_create_users_table.down.sql`:

```sql
DROP TABLE IF EXISTS users;
```

### 2. `refresh_tokens` Table

Refresh tokens are stored as **SHA-256 hashes** (never plaintext) so even a database dump cannot be directly replayed as valid refresh tokens.

`migrations/000002_create_refresh_tokens_table.up.sql`:

```sql
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_token_hash ON refresh_tokens(token_hash);
```

`migrations/000002_create_refresh_tokens_table.down.sql`:

```sql
DROP TABLE IF EXISTS refresh_tokens;
```

### 3. `todos` Table

`migrations/000003_create_todos_table.up.sql`:

```sql
CREATE TABLE IF NOT EXISTS todos (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    completed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_todos_user_id ON todos(user_id);
```

`migrations/000003_create_todos_table.down.sql`:

```sql
DROP TABLE IF EXISTS todos;
```

## Running Migrations and `Makefile` Shortcuts

Run all up migrations against the Docker PostgreSQL instance:

```bash
migrate -path migrations -database "postgres://postgres:postgres@localhost:5432/todo_db?sslmode=disable" up
```

Create a `Makefile` to keep frequent commands short:

```makefile
DB_URL ?= postgres://postgres:postgres@localhost:5432/todo_db?sslmode=disable

migrate-up:
	migrate -path migrations -database "$(DB_URL)" up

migrate-down:
	migrate -path migrations -database "$(DB_URL)" down 1

swagger:
	swag init -g cmd/api/main.go -o docs

run:
	go run ./cmd/api
```

## GORM Entities in `internal/entity/`

Define structs aligned with the migrated PostgreSQL columns.

`internal/entity/user.go`:

```go
package entity

import "time"

type User struct {
	ID           uint      `gorm:"primaryKey"`
	Name         string    `gorm:"size:100;not null"`
	Email        string    `gorm:"size:150;uniqueIndex;not null"`
	PasswordHash string    `gorm:"not null"`
	AvatarPath   string    `gorm:"not null;default:''"`
	CreatedAt    time.Time
	UpdatedAt    time.Time
}
```

`internal/entity/refresh_token.go`:

```go
package entity

import "time"

type RefreshToken struct {
	ID        uint      `gorm:"primaryKey"`
	UserID    uint      `gorm:"index;not null"`
	TokenHash string    `gorm:"size:64;uniqueIndex;not null"`
	ExpiresAt time.Time `gorm:"not null"`
	Revoked   bool      `gorm:"not null;default:false"`
	CreatedAt time.Time
}
```

`internal/entity/todo.go`:

```go
package entity

import "time"

type Todo struct {
	ID          uint      `gorm:"primaryKey"`
	UserID      uint      `gorm:"index;not null"`
	Title       string    `gorm:"size:150;not null"`
	Description string    `gorm:"not null;default:''"`
	Completed   bool      `gorm:"not null;default:false"`
	CreatedAt   time.Time
	UpdatedAt   time.Time
}
```

## Official Documentation

- [`golang-migrate/migrate` Repository](https://github.com/golang-migrate/migrate)
- [GORM Declaring Models](https://gorm.io/docs/models.html)

## Challenges

### Challenge 1: Apply Migrations, Inspect Tables, and Test Rollback

Run `migrate up`, verify the created tables in PostgreSQL, then test `migrate down 1` followed by `migrate up`.

<details>
<summary>Show solution</summary>

```bash
make migrate-up
docker exec -it todo_postgres psql -U postgres -d todo_db -c "\dt"
make migrate-down
make migrate-up
```

`\dt` should list `schema_migrations`, `users`, `refresh_tokens`, and `todos`.

</details>

### Challenge 2: Add a Migration for a `due_date` Column on `todos`

Create a 4th migration adding an optional `due_date TIMESTAMPTZ NULL` column to `todos` along with its down migration.

<details>
<summary>Show solution</summary>

```bash
migrate create -ext sql -dir migrations -seq add_due_date_to_todos
```

`migrations/000004_add_due_date_to_todos.up.sql`:

```sql
ALTER TABLE todos ADD COLUMN IF NOT EXISTS due_date TIMESTAMPTZ NULL;
```

`migrations/000004_add_due_date_to_todos.down.sql`:

```sql
ALTER TABLE todos DROP COLUMN IF EXISTS due_date;
```

</details>

## Summary

- `golang-migrate` keeps database schema evolution versioned and reversible via `.up.sql` and `.down.sql` scripts.
- `refresh_tokens` stores hashed tokens (`token_hash`) with `expires_at` and `revoked` flags to support rotation and revocation.
- Structs in `internal/entity` map directly onto our PostgreSQL schema.

Next: [Security: Password Hashing, JWT Access Tokens, and Refresh Tokens](/en/blog/golang-clean-api-03-jwt-refresh-token).
