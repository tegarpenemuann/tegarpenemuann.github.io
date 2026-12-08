---
title: "Setup Proyek Go Clean Architecture, Viper, dan PostgreSQL Docker"
---

# Setup Proyek Go Clean Architecture, Viper, dan PostgreSQL Docker

Di lanjutan seri **Belajar Golang dari Dasar** (bagian 09 sampai 16) ini, kita akan membangun REST API Go siap pakai dengan fitur lengkap: **Auth JWT + Refresh Token**, **Update Profile dengan CRUD gambar avatar**, dan **CRUD Todo per user**. Stack yang kita pakai adalah **Gin**, **GORM**, **Viper**, **Swaggo (Swagger)**, **golang-migrate**, dan **PostgreSQL di Docker** dengan struktur **Clean Architecture**.

## Gambaran Clean Architecture

Clean Architecture memisahkan kode ke beberapa lapisan agar logika bisnis tidak terkunci pada framework HTTP maupun detail database:

```text
HTTP Request (Gin)
  -> Delivery / Handler (validasi input, parse request, format response)
    -> Usecase / Service (aturan bisnis: auth, rotasi token, CRUD todo, avatar)
      -> Repository Interface (kontrak akses data)
        -> Repository GORM (implementasi query PostgreSQL)
```

Keuntungannya:

- **Mudah diuji**: usecase bisa di-unit test memakai mock repository tanpa database asli.
- **Mudah dirawat**: perubahan endpoint HTTP atau skema tabel terisolasi di lapisannya masing-masing.
- **Skalabel**: menambah fitur baru mengikuti pola folder yang sama.

## Struktur Folder Proyek

Susun folder proyek `go-todo-clean-api` seperti ini:

```text
go-todo-clean-api/
├── cmd/
│   └── api/
│       └── main.go
├── internal/
│   ├── config/
│   │   └── config.go
│   ├── database/
│   │   └── postgres.go
│   ├── entity/
│   │   ├── user.go
│   │   ├── refresh_token.go
│   │   └── todo.go
│   ├── repository/
│   │   ├── user_repository.go
│   │   ├── refresh_token_repository.go
│   │   └── todo_repository.go
│   ├── usecase/
│   │   ├── auth_usecase.go
│   │   ├── profile_usecase.go
│   │   └── todo_usecase.go
│   └── delivery/
│       └── http/
│           ├── dto/
│           ├── handler/
│           └── middleware/
├── migrations/
├── pkg/
│   ├── response/
│   ├── security/
│   └── storage/
├── uploads/
├── docs/              # Hasil generate Swaggo
├── .env.example
├── docker-compose.yml
├── Makefile
└── go.mod
```

## Inisialisasi Module dan Dependency

Buat folder proyek lalu pasang seluruh package inti yang akan digunakan di seri ini:

```bash
mkdir go-todo-clean-api
cd go-todo-clean-api
go mod init github.com/username/go-todo-clean-api

go get github.com/gin-gonic/gin
go get gorm.io/gorm
go get gorm.io/driver/postgres
go get github.com/spf13/viper
go get github.com/golang-jwt/jwt/v5
go get golang.org/x/crypto/bcrypt
go get github.com/google/uuid
go get github.com/swaggo/gin-swagger
go get github.com/swaggo/files
```

## Menjalankan PostgreSQL dengan Docker Compose

Buat file `docker-compose.yml` agar PostgreSQL langsung siap jalan tanpa perlu install database secara manual di host:

```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: todo_postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${DB_USER:-postgres}
      POSTGRES_PASSWORD: ${DB_PASSWORD:-postgres}
      POSTGRES_DB: ${DB_NAME:-todo_db}
    ports:
      - "${DB_PORT:-5432}:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER:-postgres} -d ${DB_NAME:-todo_db}"]
      interval: 5s
      timeout: 5s
      retries: 10

volumes:
  pgdata:
```

Jalankan container PostgreSQL:

```bash
docker compose up -d postgres
docker compose ps
```

## Konfigurasi Environment dengan Viper

Buat `.env.example` (lalu salin menjadi `.env` untuk lokal):

```dotenv
APP_PORT=8080
APP_ENV=development

DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=todo_db
DB_SSLMODE=disable

JWT_ACCESS_SECRET=ganti-dengan-secret-access-minimal-32-karakter
JWT_REFRESH_SECRET=ganti-dengan-secret-refresh-minimal-32-karakter
JWT_ACCESS_TTL_MINUTES=15
JWT_REFRESH_TTL_HOURS=168

UPLOAD_DIR=./uploads
MAX_UPLOAD_MB=2
```

Buat `internal/config/config.go` menggunakan **Viper** agar bisa membaca `.env` sekaligus mendukung override dari environment variable OS (penting untuk Docker & CI/CD):

```go
package config

import (
	"fmt"
	"time"

	"github.com/spf13/viper"
)

type Config struct {
	AppPort             string `mapstructure:"APP_PORT"`
	AppEnv              string `mapstructure:"APP_ENV"`
	DBHost              string `mapstructure:"DB_HOST"`
	DBPort              string `mapstructure:"DB_PORT"`
	DBUser              string `mapstructure:"DB_USER"`
	DBPassword          string `mapstructure:"DB_PASSWORD"`
	DBName              string `mapstructure:"DB_NAME"`
	DBSSLMode           string `mapstructure:"DB_SSLMODE"`
	JWTAccessSecret     string `mapstructure:"JWT_ACCESS_SECRET"`
	JWTRefreshSecret    string `mapstructure:"JWT_REFRESH_SECRET"`
	JWTAccessTTLMinutes int    `mapstructure:"JWT_ACCESS_TTL_MINUTES"`
	JWTRefreshTTLHours  int    `mapstructure:"JWT_REFRESH_TTL_HOURS"`
	UploadDir           string `mapstructure:"UPLOAD_DIR"`
	MaxUploadMB         int64  `mapstructure:"MAX_UPLOAD_MB"`
}

func Load() (*Config, error) {
	viper.SetConfigFile(".env")
	viper.SetConfigType("env")
	viper.AutomaticEnv()

	viper.SetDefault("APP_PORT", "8080")
	viper.SetDefault("APP_ENV", "development")
	viper.SetDefault("DB_SSLMODE", "disable")
	viper.SetDefault("JWT_ACCESS_TTL_MINUTES", 15)
	viper.SetDefault("JWT_REFRESH_TTL_HOURS", 168)
	viper.SetDefault("UPLOAD_DIR", "./uploads")
	viper.SetDefault("MAX_UPLOAD_MB", 2)

	// Abaikan error jika file .env tidak ada (misalnya saat jalan di Docker)
	_ = viper.ReadInConfig()

	var cfg Config
	if err := viper.Unmarshal(&cfg); err != nil {
		return nil, fmt.Errorf("gagal unmarshal config: %w", err)
	}
	return &cfg, nil
}

func (c *Config) DSN() string {
	return fmt.Sprintf(
		"host=%s port=%s user=%s password=%s dbname=%s sslmode=%s TimeZone=UTC",
		c.DBHost, c.DBPort, c.DBUser, c.DBPassword, c.DBName, c.DBSSLMode,
	)
}

func (c *Config) DatabaseURL() string {
	return fmt.Sprintf(
		"postgres://%s:%s@%s:%s/%s?sslmode=%s",
		c.DBUser, c.DBPassword, c.DBHost, c.DBPort, c.DBName, c.DBSSLMode,
	)
}

func (c *Config) AccessTTL() time.Duration {
	return time.Duration(c.JWTAccessTTLMinutes) * time.Minute
}

func (c *Config) RefreshTTL() time.Duration {
	return time.Duration(c.JWTRefreshTTLHours) * time.Hour
}
```

## Koneksi PostgreSQL dengan GORM

Buat `internal/database/postgres.go`:

```go
package database

import (
	"fmt"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func NewPostgres(dsn string, isProd bool) (*gorm.DB, error) {
	logLevel := logger.Info
	if isProd {
		logLevel = logger.Warn
	}

	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{
		Logger: logger.Default.LogMode(logLevel),
	})
	if err != nil {
		return nil, fmt.Errorf("gagal konek postgres: %w", err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		return nil, err
	}

	sqlDB.SetMaxIdleConns(10)
	sqlDB.SetMaxOpenConns(50)
	sqlDB.SetConnMaxLifetime(time.Hour)

	return db, nil
}
```

## Referensi Dokumentasi Resmi

- [Dokumentasi Gin Web Framework](https://gin-gonic.com/docs/)
- [Dokumentasi GORM](https://gorm.io/docs/)
- [Repository Viper](https://github.com/spf13/viper)
- [Image Resmi PostgreSQL di Docker Hub](https://hub.docker.com/_/postgres)

## Challenge

### Challenge 1: Jalankan PostgreSQL dan Uji Koneksi

Jalankan PostgreSQL via `docker compose up -d postgres`, salin `.env.example` ke `.env`, lalu buat program singkat yang memanggil `config.Load()` dan `database.NewPostgres(...)` untuk memastikan koneksi sukses.

<details>
<summary>Lihat solusi</summary>

```bash
cp .env.example .env
docker compose up -d postgres
```

Di `cmd/api/main.go` sementara:

```go
package main

import (
	"log"

	"github.com/username/go-todo-clean-api/internal/config"
	"github.com/username/go-todo-clean-api/internal/database"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}
	db, err := database.NewPostgres(cfg.DSN(), cfg.AppEnv == "production")
	if err != nil {
		log.Fatal(err)
	}
	sqlDB, _ := db.DB()
	if err := sqlDB.Ping(); err != nil {
		log.Fatal(err)
	}
	log.Println("PostgreSQL terkoneksi dengan sukses!")
}
```

</details>

### Challenge 2: Validasi Wajib Secret JWT di `config.Load()`

Tambahkan pengecekan pada `config.Load()` agar aplikasi langsung mengembalikan error saat `JWT_ACCESS_SECRET` atau `JWT_REFRESH_SECRET` kosong.

<details>
<summary>Lihat solusi</summary>

Tambahkan sebelum `return &cfg, nil` di `internal/config/config.go`:

```go
if cfg.JWTAccessSecret == "" || cfg.JWTRefreshSecret == "" {
	return nil, fmt.Errorf("JWT_ACCESS_SECRET dan JWT_REFRESH_SECRET wajib diisi")
}
```

</details>

## Ringkasan

- Clean Architecture memisahkan lapisan `delivery`, `usecase`, `repository`, dan `entity` agar kode modular dan mudah diuji.
- Viper memudahkan pengelolaan konfigurasi dari file `.env` maupun environment variable container.
- PostgreSQL dijalankan di Docker Compose lengkap dengan healthcheck dan volume persisten.
- Koneksi GORM dilengkapi pengaturan connection pool (`SetMaxIdleConns`, `SetMaxOpenConns`, `SetConnMaxLifetime`).

Lanjut ke [Database Migration dengan golang-migrate dan Entity GORM](/blog/golang-clean-api-02-migration-entity).
