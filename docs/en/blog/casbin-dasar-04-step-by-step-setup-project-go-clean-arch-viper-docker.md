---
title: "Step-by-Step Casbin Project (1/4): Environment, Go Clean Architecture, Docker Postgres, Viper Nested Struct, & casbin_model.conf"
---

# Step-by-Step Casbin Project (1/4): Environment, Go Clean Architecture, Docker Postgres, Viper Nested Struct, & `casbin_model.conf`

Now that you understand PERM, Casbin Editor, and all 7 model families, Parts 4 through 7 walk you **step by step from an empty directory to a running Dockerized API**: a **Multi-Tenant Project Management API** built with **Go Clean Architecture (Gin + GORM + Viper + PostgreSQL + Casbin v2)**!

Follow each step in order so your project compiles cleanly at every checkpoint.

## 1. Step 0: Check Your Environment & Scaffold All Project Folders

Confirm **Go 1.23+** and **Docker Compose v2+** are ready:

```bash
go version
docker --version
docker compose version
```

Create the root `go-casbin-clean-api` directory and every sub-package in one command:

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

Here is the complete file map we will build across Parts 4 through 7:

```text
go-casbin-clean-api/
├── cmd/api/
│   └── main.go                       # DI wiring, Casbin Seeder, & HTTP Server
├── config/
│   └── casbin_model.conf             # Hybrid Model: RBAC + Domains + RESTful + Deny-Override
├── internal/
│   ├── config/
│   │   └── config.go                 # Viper nested struct (App, Database, Casbin)
│   ├── authz/
│   │   ├── enforcer.go               # SyncedEnforcer + gorm-adapter/v3 + Seeder
│   │   └── service.go                # Clean wrapper: AssignRole, AddPolicy, GetMyPermissions
│   ├── domain/
│   │   └── project.go                # Project entity & repository contract
│   ├── repository/
│   │   └── project_postgres.go       # GORM PostgreSQL repository
│   ├── usecase/
│   │   └── project_usecase.go        # Per-tenant Project business logic
│   └── delivery/http/
│       ├── middleware.go             # AuthN + Casbin AuthZ Middleware
│       ├── admin_authz_handler.go    # Admin Role/Policy REST API + /me/permissions
│       ├── project_handler.go        # Casbin-protected Project CRUD handlers
│       └── router.go                 # Gin route registration
├── config.yaml                       # Local defaults
├── docker-compose.yml                # PostgreSQL 16 (+ api container in Part 7)
├── Dockerfile
└── go.mod
```

## 2. Step 1: Initialize `go.mod` & Install Dependencies

```bash
go mod init github.com/username/go-casbin-clean-api

# HTTP, PostgreSQL ORM, & Viper Config
go get github.com/gin-gonic/gin
go get gorm.io/gorm gorm.io/driver/postgres
go get github.com/spf13/viper
go get github.com/google/uuid

# Casbin Go v2 & GORM Adapter v3
go get github.com/casbin/casbin/v2
go get github.com/casbin/gorm-adapter/v3
```

## 3. Step 2: Start PostgreSQL 16 with `docker-compose.yml`

Create `docker-compose.yml`:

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

Boot PostgreSQL and confirm it shows `healthy`:

```bash
docker compose up -d postgres
docker compose ps
```

## 4. Step 3: Create the Casbin Model File (`config/casbin_model.conf`)

Save our production Hybrid model from Part 3 (ready to verify in `editor.casbin.org`!) into `config/casbin_model.conf`:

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

## 5. Step 4: Viper Configuration with Nested Structs (`config.yaml` & `internal/config/config.go`)

Create `config.yaml` in the project root:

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

Create `internal/config/config.go` with clean nested structs, a `DSN()` helper, and `Validate()`:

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
		return errors.New("config: app.port is required")
	}
	if c.Database.Host == "" || c.Database.Name == "" {
		return errors.New("config: database.host and database.name are required")
	}
	if c.Casbin.ModelPath == "" {
		return errors.New("config: casbin.model_path is required")
	}
	return nil
}
```

## 6. Step 5: Verify Early Compilation

```bash
go mod tidy
go build ./internal/config
```

Zero errors means your foundation is solid and ready for **Casbin `SyncedEnforcer` + GORM PostgreSQL Adapter** in Part 5!

## 7. Official References

- [Viper Go Configuration Library (`github.com/spf13/viper`)](https://github.com/spf13/viper)
- [Casbin Model Storage & Syntax Docs](https://casbin.org/docs/model-storage)

---

## Mini Challenges

### Challenge 1: Why Is `setDefaults(v)` Mandatory in Viper for Docker Environment Variable Overrides?
If you remove `setDefaults(v)` and run your container **without** `config.yaml` (relying only on `DATABASE_HOST=postgres`), what happens during `v.Unmarshal(&cfg)`?

<details>
<summary>Show solution</summary>

`v.Unmarshal(&cfg)` produces `cfg.Database.Host == ""`! In Viper, `AutomaticEnv()` only checks environment variables for **keys already registered** via config files, `SetDefault`, or `BindEnv`. Calling `setDefaults(v)` for every nested field guarantees env vars like `DATABASE_HOST`, `CASBIN_MODEL_PATH`, and `APP_PORT` always override cleanly!

</details>

### Challenge 2: Why Keep `config/casbin_model.conf` Separate from Go Code?
What advantages come from storing PERM rules in `config/casbin_model.conf` rather than embedding raw multiline strings inside `.go` files?

<details>
<summary>Show solution</summary>

You can paste `config/casbin_model.conf` straight into **Casbin Online Editor (`editor.casbin.org`)** for visual testing with teammates, review clean Git diffs, and swap models in unit tests without modifying production enforcer code! (For single-binary deploys, Go's `//go:embed` works cleanly with the same `.conf` file too).

</details>

---

**Previous part:** [Part 3 - Complete Catalog of Casbin Models](/en/blog/casbin-dasar-03-peta-lengkap-model-casbin-acl-rbac-abac-restful) | **Next part:** [Part 5 - Step-by-Step Casbin Project (2/4): `SyncedEnforcer`, GORM PostgreSQL Adapter (`casbin_rule`), & Policy Seeder](/en/blog/casbin-dasar-05-enforcer-gorm-adapter-postgresql-seeder)
