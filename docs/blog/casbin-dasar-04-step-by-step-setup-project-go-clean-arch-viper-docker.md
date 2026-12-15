---
title: "Step-by-Step Proyek Casbin (1/4): Setup Environment, Folder Go Clean Architecture, Docker Postgres, Viper Nested Struct, & casbin_model.conf"
---

# Step-by-Step Proyek Casbin (1/4): Setup Environment, Folder Go Clean Architecture, Docker Postgres, Viper Nested Struct, & `casbin_model.conf`

Sekarang kamu sudah paham PERM, Casbin Editor, dan seluruh model hak akses! Mulai bagian ini hingga Bagian 7, kita membangun **proyek nyata step-by-step dari nol sampai berjalan di Docker**: **Multi-Tenant Project Management API** memakai **Go Clean Architecture (Gin + GORM + Viper + PostgreSQL + Casbin v2)**!

Ikuti setiap langkah secara berurutan agar aplikasimu langsung siap kompilasi dan jalan tanpa error.

## 1. Step 0: Cek Environment & Buat Seluruh Struktur Folder Proyek

Pastikan **Go 1.23+** dan **Docker Compose v2+** sudah tersedia:

```bash
go version
docker --version
docker compose version
```

Buat folder root `go-casbin-clean-api` sekaligus seluruh subfolder proyek dengan 1 perintah:

```bash
# macOS / Linux / Git Bash
mkdir -p go-casbin-clean-api/{cmd/api,config,internal/{config,authz,domain,repository,usecase,delivery/http}}
cd go-casbin-clean-api
```

```powershell
# Windows PowerShell
New-Item -ItemType Directory -Force -Path `
  go-casbin-clean-api\cmd\api, `
  go-casbin-clean-api\config, `
  go-casbin-clean-api\internal\config, `
  go-casbin-clean-api\internal\authz, `
  go-casbin-clean-api\internal\domain, `
  go-casbin-clean-api\internal\repository, `
  go-casbin-clean-api\internal\usecase, `
  go-casbin-clean-api\internal\delivery\http
Set-Location go-casbin-clean-api
```

Peta lengkap file proyek yang akan kita bangun dari Bagian 4 sampai Bagian 7:

```text
go-casbin-clean-api/
├── cmd/api/
│   └── main.go                       # Wiring DI, Seeder Casbin, & HTTP Server
├── config/
│   └── casbin_model.conf             # Model Hybrid: RBAC + Domains + RESTful + Deny-Override
├── internal/
│   ├── config/
│   │   └── config.go                 # Viper nested struct (App, Database, Casbin)
│   ├── authz/
│   │   ├── enforcer.go               # SyncedEnforcer + gorm-adapter/v3 + Seeder
│   │   └── service.go                # Wrapper clean: AssignRole, AddPolicy, GetMyPermissions
│   ├── domain/
│   │   └── project.go                # Entity Project & kontrak interface
│   ├── repository/
│   │   └── project_postgres.go       # GORM PostgreSQL repository
│   ├── usecase/
│   │   └── project_usecase.go        # Logika bisnis Project per tenant
│   └── delivery/http/
│       ├── middleware.go             # Mock/JWT AuthN + Casbin AuthZ Middleware
│       ├── admin_authz_handler.go    # REST API manajemen Role & Policy + /me/permissions
│       ├── project_handler.go        # REST API CRUD Project terproteksi Casbin
│       └── router.go                 # Registrasi semua route Gin
├── config.yaml                       # Konfigurasi default lokal
├── docker-compose.yml                # PostgreSQL 16 (+ app di Bagian 7)
├── Dockerfile
└── go.mod
```

## 2. Step 1: Inisialisasi `go.mod` & Install Dependensi

```bash
go mod init github.com/username/go-casbin-clean-api

# HTTP, ORM PostgreSQL, & Config Viper
go get github.com/gin-gonic/gin
go get gorm.io/gorm gorm.io/driver/postgres
go get github.com/spf13/viper
go get github.com/google/uuid

# Casbin Go v2 & GORM Adapter v3
go get github.com/casbin/casbin/v2
go get github.com/casbin/gorm-adapter/v3
```

## 3. Step 2: Jalankan PostgreSQL 16 dengan `docker-compose.yml`

Buat file `docker-compose.yml`:

```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: casbin-postgres
    environment:
      POSTGRES_USER: app
      POSTGRES_PASSWORD: secret
      POSTGRES_DB: casbin_app
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app -d casbin_app"]
      interval: 5s
      timeout: 5s
      retries: 10
    volumes:
      - casbin_pg_data:/var/lib/postgresql/data

volumes:
  casbin_pg_data:
```

Nyalakan database dan pastikan statusnya `healthy`:

```bash
docker compose up -d postgres
docker compose ps
```

## 4. Step 3: Buat File Model Casbin (`config/casbin_model.conf`)

Salin model Hybrid produksi kita dari Bagian 3 (yang sudah bisa langsung diuji di `editor.casbin.org`!) ke `config/casbin_model.conf`:

```ini
[request_definition]
r = sub, dom, obj, act

[policy_definition]
p = sub, dom, obj, act, eft

[role_definition]
g = _, _, _

[policy_effect]
e = some(where (p.eft == allow)) && !some(where (p.eft == deny))

[matchers]
m = (g(r.sub, p.sub, r.dom) && (r.dom == p.dom || p.dom == "*") && keyMatch2(r.obj, p.obj) && (r.act == p.act || p.act == "*")) || r.sub == "superadmin"
```

## 5. Step 4: Konfigurasi Viper dengan Nested Struct (`config.yaml` & `internal/config/config.go`)

Buat `config.yaml` di root proyek:

```yaml
app:
  port: "8080"
  env: "local"
  read_header_timeout: "5s"

database:
  host: "localhost"
  port: 5432
  user: "app"
  password: "secret"
  name: "casbin_app"
  ssl_mode: "disable"
  timezone: "Asia/Jakarta"

casbin:
  model_path: "config/casbin_model.conf"
  auto_save: true
  enable_log: false
```

Lalu buat `internal/config/config.go` dengan nested struct yang rapi, `DSN()` helper, dan `Validate()`:

```go
package config

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/spf13/viper"
)

type Config struct {
	App      AppConfig      `mapstructure:"app"`
	Database DatabaseConfig `mapstructure:"database"`
	Casbin   CasbinConfig   `mapstructure:"casbin"`
}

type AppConfig struct {
	Port              string        `mapstructure:"port"`
	Env               string        `mapstructure:"env"`
	ReadHeaderTimeout time.Duration `mapstructure:"read_header_timeout"`
}

type DatabaseConfig struct {
	Host     string `mapstructure:"host"`
	Port     int    `mapstructure:"port"`
	User     string `mapstructure:"user"`
	Password string `mapstructure:"password"`
	Name     string `mapstructure:"name"`
	SSLMode  string `mapstructure:"ssl_mode"`
	TimeZone string `mapstructure:"timezone"`
}

func (d DatabaseConfig) DSN() string {
	return fmt.Sprintf(
		"host=%s user=%s password=%s dbname=%s port=%d sslmode=%s TimeZone=%s",
		d.Host, d.User, d.Password, d.Name, d.Port, d.SSLMode, d.TimeZone,
	)
}

type CasbinConfig struct {
	ModelPath string `mapstructure:"model_path"`
	AutoSave  bool   `mapstructure:"auto_save"`
	EnableLog bool   `mapstructure:"enable_log"`
}

func Load() (*Config, error) {
	v := viper.New()
	v.SetConfigName("config")
	v.SetConfigType("yaml")
	v.AddConfigPath(".")

	setDefaults(v)
	v.SetEnvKeyReplacer(strings.NewReplacer(".", "_"))
	v.AutomaticEnv()

	if err := v.ReadInConfig(); err != nil {
		var notFound viper.ConfigFileNotFoundError
		if !errors.As(err, &notFound) {
			return nil, fmt.Errorf("read config: %w", err)
		}
	}

	var cfg Config
	if err := v.Unmarshal(&cfg); err != nil {
		return nil, fmt.Errorf("unmarshal config: %w", err)
	}
	if err := cfg.Validate(); err != nil {
		return nil, err
	}
	return &cfg, nil
}

func setDefaults(v *viper.Viper) {
	v.SetDefault("app.port", "8080")
	v.SetDefault("app.env", "local")
	v.SetDefault("app.read_header_timeout", 5*time.Second)

	v.SetDefault("database.host", "localhost")
	v.SetDefault("database.port", 5432)
	v.SetDefault("database.user", "app")
	v.SetDefault("database.password", "secret")
	v.SetDefault("database.name", "casbin_app")
	v.SetDefault("database.ssl_mode", "disable")
	v.SetDefault("database.timezone", "Asia/Jakarta")

	v.SetDefault("casbin.model_path", "config/casbin_model.conf")
	v.SetDefault("casbin.auto_save", true)
	v.SetDefault("casbin.enable_log", false)
}

func (c *Config) Validate() error {
	if c.App.Port == "" {
		return errors.New("config: app.port wajib diisi")
	}
	if c.Database.Host == "" || c.Database.Name == "" {
		return errors.New("config: database.host dan database.name wajib diisi")
	}
	if c.Casbin.ModelPath == "" {
		return errors.New("config: casbin.model_path wajib diisi")
	}
	return nil
}
```

## 6. Step 5: Verifikasi Kompilasi Awal

```bash
go mod tidy
go build ./internal/config
```

Jika selesai tanpa pesan error, fondasi proyek kita sudah bersih dan siap lanjut memasang **Casbin `SyncedEnforcer` + GORM Adapter PostgreSQL** di Bagian 5!

## 7. Referensi Dokumentasi Resmi

- [Viper Go Configuration Library (`github.com/spf13/viper`)](https://github.com/spf13/viper)
- [Casbin Model Storage & Syntax Docs](https://casbin.org/docs/model-storage)

---

## Tantangan Mini

### Tantangan 1: Kenapa `setDefaults(v)` Wajib Ada di Viper Jika Kita Ingin Override via Docker Env Vars?
Jika kamu menghapus `setDefaults(v)` dan menjalankan aplikasi di kontainer Docker **tanpa** file `config.yaml` (hanya memakai env var `DATABASE_HOST=postgres`), apa yang terjadi saat `v.Unmarshal(&cfg)` dijalankan?

<details>
<summary>Lihat solusi</summary>

`v.Unmarshal(&cfg)` akan menghasilkan `cfg.Database.Host == ""` (kosong)! Di Viper, `AutomaticEnv()` hanya memeriksa environment variable untuk **key yang sudah diketahui Viper** (dari file config, `SetDefault`, atau `BindEnv`). Dengan memanggil `setDefaults(v)` untuk semua field nested struct, setiap env var (`DATABASE_HOST`, `CASBIN_MODEL_PATH`, `APP_PORT`) dijamin 100% terbaca oleh `Unmarshal`!

</details>

### Tantangan 2: Mengapa Memisahkan `config/casbin_model.conf` dari Kode Go?
Apa keuntungan menaruh definisi PERM di file `config/casbin_model.conf` daripada menulis string model langsung di dalam kode `.go`?

<details>
<summary>Lihat solusi</summary>

Kamu bisa langsung menyalin `config/casbin_model.conf` ke **Casbin Online Editor (`editor.casbin.org`)** untuk diuji/divisualisasikan bersama tim, melakukan code review diff yang bersih di Git, dan bahkan menukarnya di unit test tanpa mengubah kode production enforcer! (Untuk deployment single-binary, kamu juga bisa memanfaatkan `//go:embed` di Go).

</details>

---

**Bagian sebelumnya:** [Bagian 3 - Peta Lengkap Model di Casbin](/blog/casbin-dasar-03-peta-lengkap-model-casbin-acl-rbac-abac-restful) | **Bagian berikutnya:** [Bagian 5 - Step-by-Step Proyek Casbin (2/4): `SyncedEnforcer`, GORM Adapter PostgreSQL (`casbin_rule`), & Seeder Policy](/blog/casbin-dasar-05-enforcer-gorm-adapter-postgresql-seeder)
