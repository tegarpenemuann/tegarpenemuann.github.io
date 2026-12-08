---
title: "Database Migration dengan golang-migrate dan Entity GORM"
---

# Database Migration dengan golang-migrate dan Entity GORM

Untuk prototipe cepat, `db.AutoMigrate(...)` milik GORM memang praktis. Namun di aplikasi produksi, perubahan skema database harus terversi, bisa ditinjau di Git, dan bisa di-rollback kapan saja. Di bagian ini kita memakai **`golang-migrate`** untuk membuat migrasi SQL tabel `users`, `refresh_tokens`, dan `todos`, lalu memetakannya ke entity GORM.

## Kenapa Memakai `golang-migrate`?

- **Versi skema eksplisit**: setiap perubahan dicatat dalam pasangan file `.up.sql` dan `.down.sql`.
- **Aman untuk tim dan CI/CD**: perubahan index, constraint, atau rename kolom tertulis jelas dalam SQL murni.
- **Bisa rollback**: jika deploy bermasalah, kamu bisa menjalankan `migrate down 1`.

Install CLI `migrate` (dengan dukungan driver PostgreSQL):

```bash
go install -tags 'postgres' github.com/golang-migrate/migrate/v4/cmd/migrate@latest
migrate -version
```

Kamu juga bisa menjalankannya via image Docker `migrate/migrate` tanpa install lokal.

## Membuat File Migrasi SQL

Buat tiga migrasi berurutan untuk `users`, `refresh_tokens`, dan `todos`:

```bash
migrate create -ext sql -dir migrations -seq create_users_table
migrate create -ext sql -dir migrations -seq create_refresh_tokens_table
migrate create -ext sql -dir migrations -seq create_todos_table
```

### 1. Tabel `users`

Isi `migrations/000001_create_users_table.up.sql`:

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

Isi `migrations/000001_create_users_table.down.sql`:

```sql
DROP TABLE IF EXISTS users;
```

### 2. Tabel `refresh_tokens`

Refresh token disimpan dalam bentuk **hash SHA-256** (bukan plain token) agar jika database bocor, penyerang tetap tidak bisa langsung memakai token tersebut:

Isi `migrations/000002_create_refresh_tokens_table.up.sql`:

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

Isi `migrations/000002_create_refresh_tokens_table.down.sql`:

```sql
DROP TABLE IF EXISTS refresh_tokens;
```

### 3. Tabel `todos`

Isi `migrations/000003_create_todos_table.up.sql`:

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

Isi `migrations/000003_create_todos_table.down.sql`:

```sql
DROP TABLE IF EXISTS todos;
```

## Menjalankan Migrasi dan Helper `Makefile`

Jalankan migrasi ke PostgreSQL Docker:

```bash
migrate -path migrations -database "postgres://postgres:postgres@localhost:5432/todo_db?sslmode=disable" up
```

Agar tidak mengetik perintah panjang berulang kali, buat `Makefile`:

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

## Entity GORM di `internal/entity/`

Sekarang buat struct entity yang selaras dengan kolom SQL di atas.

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

## Referensi Dokumentasi Resmi

- [Repository `golang-migrate/migrate`](https://github.com/golang-migrate/migrate)
- [Dokumentasi Model & Tag GORM](https://gorm.io/docs/models.html)

## Challenge

### Challenge 1: Jalankan Migrasi Up, Cek Tabel, lalu Uji Rollback

Jalankan `migrate up`, cek tabel yang terbentuk di PostgreSQL Docker, lalu uji `migrate down 1` dan naikkan lagi dengan `migrate up`.

<details>
<summary>Lihat solusi</summary>

```bash
make migrate-up
docker exec -it todo_postgres psql -U postgres -d todo_db -c "\dt"
make migrate-down
make migrate-up
```

Output `\dt` harus menampilkan `schema_migrations`, `users`, `refresh_tokens`, dan `todos`.

</details>

### Challenge 2: Buat Migrasi Baru untuk Menambah Kolom `due_date` pada `todos`

Buat migrasi ke-4 yang menambahkan kolom opsional `due_date TIMESTAMPTZ NULL` pada tabel `todos` beserta script rollback-nya.

<details>
<summary>Lihat solusi</summary>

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

## Ringkasan

- `golang-migrate` menjaga perubahan skema database terversi dan bisa di-rollback lewat file `.up.sql` dan `.down.sql`.
- Tabel `refresh_tokens` menyimpan `token_hash` (SHA-256) beserta `expires_at` dan `revoked` untuk mendukung rotasi dan logout aman.
- Entity di `internal/entity` memetakan langsung struktur tabel PostgreSQL ke struct Go.

Lanjut ke [Security: Password Hashing, JWT Access Token, dan Refresh Token](/blog/golang-clean-api-03-jwt-refresh-token).
