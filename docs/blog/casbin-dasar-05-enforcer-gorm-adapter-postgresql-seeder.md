---
title: "Step-by-Step Proyek Casbin (2/4): SyncedEnforcer, GORM Adapter PostgreSQL (casbin_rule), Seeder, & Authz Service"
---

# Step-by-Step Proyek Casbin (2/4): `SyncedEnforcer`, GORM Adapter PostgreSQL (`casbin_rule`), Seeder, & Authz Service

Di bagian ini kita menghubungkan Casbin ke **PostgreSQL** memakai **`gorm-adapter/v3`** sehingga semua role dan permission hidup secara persisten di database (bisa diubah kapan saja lewat API tanpa restart server!).

## 1. Memahami Tabel `casbin_rule` di PostgreSQL

Begitu `gormadapter.NewAdapterByDB(db)` dijalankan, ia otomatis membuat tabel **`casbin_rule`** dengan 7 kolom universal:

| `ptype` | `v0` (`sub`) | `v1` (`dom`) | `v2` (`obj`) | `v3` (`act`) | `v4` (`eft`) | Arti |
|---|---|---|---|---|---|---|
| `p` | `admin` | `tenant_a` | `/api/v1/projects/*` | `*` | `allow` | Role `admin` di `tenant_a` boleh akses semua sub-route projects |
| `p` | `viewer` | `*` | `/api/v1/projects` | `GET` | `allow` | Role `viewer` di tenant mana pun hanya boleh `GET` list projects |
| `p` | `alice` | `tenant_a` | `/api/v1/projects/:id` | `DELETE` | `deny` | Blokir khusus `alice` dari aksi `DELETE` di `tenant_a`! |
| `g` | `alice` | `admin` | `tenant_a` | *(kosong)* | *(kosong)* | `alice` memiliki role `admin` di `tenant_a` |
| `g` | `alice` | `viewer` | `tenant_b` | *(kosong)* | *(kosong)* | `alice` hanya memiliki role `viewer` di `tenant_b` |

> **Penting untuk Server Web Konkuren (Gin):** Jangan pernah memakai `casbin.NewEnforcer(...)` biasa di server HTTP Go yang melayani banyak goroutine sekaligus! Selalu gunakan **`casbin.NewSyncedEnforcer(...)`** yang sudah dilindungi `sync.RWMutex` agar 100% bebas *data race* saat ribuan request memanggil `Enforce()` bersamaan dengan admin yang memanggil `AddPolicy()`!

## 2. Step 1: Inisialisasi `SyncedEnforcer` & Seeder (`internal/authz/enforcer.go`)

Buat file `internal/authz/enforcer.go`:

```go
package authz

import (
	"fmt"

	"github.com/casbin/casbin/v2"
	gormadapter "github.com/casbin/gorm-adapter/v3"
	"github.com/username/go-casbin-clean-api/internal/config"
	"gorm.io/gorm"
)

// NewSyncedEnforcer menginisialisasi Casbin thread-safe memakai koneksi *gorm.DB yang sama!
func NewSyncedEnforcer(db *gorm.DB, cfg config.CasbinConfig) (*casbin.SyncedEnforcer, error) {
	adapter, err := gormadapter.NewAdapterByDB(db)
	if err != nil {
		return nil, fmt.Errorf("init casbin gorm adapter: %w", err)
	}

	enforcer, err := casbin.NewSyncedEnforcer(cfg.ModelPath, adapter)
	if err != nil {
		return nil, fmt.Errorf("init casbin synced enforcer: %w", err)
	}

	enforcer.EnableAutoSave(cfg.AutoSave)
	enforcer.EnableLog(cfg.EnableLog)

	if err := enforcer.LoadPolicy(); err != nil {
		return nil, fmt.Errorf("load casbin policies: %w", err)
	}

	return enforcer, nil
}

// SeedDefaultPolicies menanam policy awal secara idempoten (aman dijalankan berkali-kali!).
func SeedDefaultPolicies(e *casbin.SyncedEnforcer) error {
	policies := [][]string{
		// Role `admin` per tenant boleh kelola projects & policy di tenant-nya
		{"admin", "*", "/api/v1/projects", "GET", "allow"},
		{"admin", "*", "/api/v1/projects", "POST", "allow"},
		{"admin", "*", "/api/v1/projects/:id", "GET", "allow"},
		{"admin", "*", "/api/v1/projects/:id", "PUT", "allow"},
		{"admin", "*", "/api/v1/projects/:id", "DELETE", "allow"},
		{"admin", "*", "/api/v1/admin/*", "*", "allow"},

		// Role `editor` boleh baca, buat, & ubah, tetapi TIDAK boleh DELETE
		{"editor", "*", "/api/v1/projects", "GET", "allow"},
		{"editor", "*", "/api/v1/projects", "POST", "allow"},
		{"editor", "*", "/api/v1/projects/:id", "GET", "allow"},
		{"editor", "*", "/api/v1/projects/:id", "PUT", "allow"},

		// Role `viewer` hanya read-only
		{"viewer", "*", "/api/v1/projects", "GET", "allow"},
		{"viewer", "*", "/api/v1/projects/:id", "GET", "allow"},
	}

	for _, rule := range policies {
		// AddPolicy otomatis mengabaikan jika baris persis sama sudah ada di DB!
		if _, err := e.AddPolicy(rule); err != nil {
			return fmt.Errorf("seed policy %v: %w", rule, err)
		}
	}

	// Contoh penugasan user multi-tenant untuk simulasi Bagian 7:
	// - alice = admin di tenant_a, viewer di tenant_b
	// - bob   = editor di tenant_a
	groupings := [][]string{
		{"alice", "admin", "tenant_a"},
		{"alice", "viewer", "tenant_b"},
		{"bob", "editor", "tenant_a"},
	}

	for _, g := range groupings {
		if _, err := e.AddGroupingPolicy(g); err != nil {
			return fmt.Errorf("seed grouping %v: %w", g, err)
		}
	}

	return nil
}
```

## 3. Step 2: Wrapper Clean `AuthzService` (`internal/authz/service.go`)

Di Clean Architecture, jangan biarkan Handler memanggil method mentah Casbin ke mana-mana. Bungkus operasi umum (cek izin, tambah policy, assign role, hingga **mengambil daftar izin efektif milik user untuk Frontend UI**) dalam satu service bersih `internal/authz/service.go`:

```go
package authz

import (
	"fmt"

	"github.com/casbin/casbin/v2"
)

type PermissionItem struct {
	Subject string `json:"subject"`
	Domain  string `json:"domain"`
	Object  string `json:"object"`
	Action  string `json:"action"`
	Effect  string `json:"effect"`
}

type Service struct {
	enforcer *casbin.SyncedEnforcer
}

func NewService(enforcer *casbin.SyncedEnforcer) *Service {
	return &Service{enforcer: enforcer}
}

func (s *Service) Enforce(sub, dom, obj, act string) (bool, error) {
	return s.enforcer.Enforce(sub, dom, obj, act)
}

func (s *Service) AddPolicy(sub, dom, obj, act, eft string) (bool, error) {
	if eft != "allow" && eft != "deny" {
		return false, fmt.Errorf("effect harus 'allow' atau 'deny'")
	}
	return s.enforcer.AddPolicy(sub, dom, obj, act, eft)
}

func (s *Service) RemovePolicy(sub, dom, obj, act, eft string) (bool, error) {
	return s.enforcer.RemovePolicy(sub, dom, obj, act, eft)
}

func (s *Service) AssignRole(user, role, dom string) (bool, error) {
	return s.enforcer.AddGroupingPolicy(user, role, dom)
}

func (s *Service) RevokeRole(user, role, dom string) (bool, error) {
	return s.enforcer.RemoveGroupingPolicy(user, role, dom)
}

// GetUserPermissions mengembalikan role & daftar permission efektif user pada 1 tenant
// (sangat berguna bagi React/Vue/Flutter untuk menampilkan atau menyembunyikan tombol UI!).
func (s *Service) GetUserPermissions(user, dom string) ([]string, []PermissionItem, error) {
	roles := s.enforcer.GetRolesForUserInDomain(user, dom)
	rawPerms, err := s.enforcer.GetImplicitPermissionsForUser(user, dom)
	if err != nil {
		return nil, nil, err
	}

	// Sertakan pula policy global wildcard domain ("*") yang dimiliki role user
	for _, role := range roles {
		wildcardPerms, err := s.enforcer.GetFilteredPolicy(0, role, "*")
		if err == nil {
			rawPerms = append(rawPerms, wildcardPerms...)
		}
	}

	items := make([]PermissionItem, 0, len(rawPerms))
	for _, p := range rawPerms {
		if len(p) >= 5 {
			items = append(items, PermissionItem{
				Subject: p[0],
				Domain:  p[1],
				Object:  p[2],
				Action:  p[3],
				Effect:  p[4],
			})
		}
	}
	return roles, items, nil
}
```

## 4. Step 3: Verifikasi Kompilasi Package `authz`

```bash
go mod tidy
go build ./internal/config ./internal/authz
```

## 5. Referensi Dokumentasi Resmi

- [Casbin Adapters & GORM Adapter v3 (`github.com/casbin/gorm-adapter`)](https://github.com/casbin/gorm-adapter)
- [Casbin Management API & RBAC API Reference](https://casbin.org/docs/management-api)

---

## Tantangan Mini

### Tantangan 1: Kenapa `gormadapter.NewAdapterByDB(db)` Lebih Baik dari `gormadapter.NewAdapter("postgres", dsn)`?
Apa kelebihan mengoper instance `*gorm.DB` yang sudah dibuka aplikasi ke `NewAdapterByDB(db)`?

<details>
<summary>Lihat solusi</summary>

Dengan `NewAdapterByDB(db)`, Casbin **berbagi connection pool PostgreSQL yang sama** dengan repository aplikasi (tidak membuka pool koneksi tambahan yang boros memori & limit koneksi DB), serta otomatis mewarisi konfigurasi logger, timeout, dan tracing OpenTelemetry milik `*gorm.DB`!

</details>

### Tantangan 2: Apa Fungsi `enforcer.EnableAutoSave(true)`?
Apa yang terjadi jika `EnableAutoSave` diset `false` lalu admin memanggil `e.AddPolicy(...)` lewat REST API?

<details>
<summary>Lihat solusi</summary>

Jika `EnableAutoSave(false)`, policy baru hanya berubah di **memori RAM** dan **tidak otomatis disimpan ke tabel `casbin_rule` di PostgreSQL**, sehingga begitu server restart, semua perubahan role/policy yang dibuat admin akan lenyap (kecuali kamu memanggil `e.SavePolicy()` secara manual)! Dengan `EnableAutoSave(true)`, setiap `AddPolicy` / `RemovePolicy` / `AddGroupingPolicy` langsung mengeksekusi `INSERT`/`DELETE` ke PostgreSQL.

</details>

---

**Bagian sebelumnya:** [Bagian 4 - Setup Proyek Go Clean Architecture, Viper, & `casbin_model.conf`](/blog/casbin-dasar-04-step-by-step-setup-project-go-clean-arch-viper-docker) | **Bagian berikutnya:** [Bagian 6 - Step-by-Step Proyek Casbin (3/4): Gin Middleware AuthZ, Admin Role/Policy API, & Endpoint `/me/permissions`](/blog/casbin-dasar-06-gin-middleware-authz-multi-tenant-rbac-api)
