---
title: "Step-by-Step Casbin Project (2/4): SyncedEnforcer, GORM PostgreSQL Adapter (casbin_rule), Seeder, & Authz Service"
---

# Step-by-Step Casbin Project (2/4): `SyncedEnforcer`, GORM PostgreSQL Adapter (`casbin_rule`), Seeder, & Authz Service

In this part we connect Casbin to **PostgreSQL** via **`gorm-adapter/v3`** so every role and permission lives persistently in your database and can be updated live via API without restarting the server!

## 1. Understanding the `casbin_rule` Table in PostgreSQL

As soon as `gormadapter.NewAdapterByDB(db)` runs, it auto-migrates a universal 7-column **`casbin_rule`** table:

| `ptype` | `v0` (`sub`) | `v1` (`dom`) | `v2` (`obj`) | `v3` (`act`) | `v4` (`eft`) | Meaning |
|---|---|---|---|---|---|---|
| `p` | `admin` | `tenant_a` | `/api/v1/projects/*` | `*` | `allow` | `admin` in `tenant_a` can access all project sub-routes |
| `p` | `viewer` | `*` | `/api/v1/projects` | `GET` | `allow` | `viewer` in any tenant can only `GET` the project list |
| `p` | `alice` | `tenant_a` | `/api/v1/projects/:id` | `DELETE` | `deny` | Explicitly block `alice` from `DELETE` in `tenant_a`! |
| `g` | `alice` | `admin` | `tenant_a` | *(empty)* | *(empty)* | `alice` holds role `admin` in `tenant_a` |
| `g` | `alice` | `viewer` | `tenant_b` | *(empty)* | *(empty)* | `alice` holds only role `viewer` in `tenant_b` |

> **Critical for Concurrent Web Servers (Gin):** Never use plain `casbin.NewEnforcer(...)` in a concurrent Go HTTP server! Always use **`casbin.NewSyncedEnforcer(...)`** protected by `sync.RWMutex` so thousands of concurrent `Enforce()` calls stay 100% free of *data races* while admins call `AddPolicy()`!

## 2. Step 1: Initialize `SyncedEnforcer` & Seeder (`internal/authz/enforcer.go`)

Create `internal/authz/enforcer.go`:

```go
package authz

import (
	"fmt"

	"github.com/casbin/casbin/v2"
	gormadapter "github.com/casbin/gorm-adapter/v3"
	"github.com/username/go-casbin-clean-api/internal/config"
	"gorm.io/gorm"
)

// NewSyncedEnforcer initializes a thread-safe Casbin enforcer sharing the app's *gorm.DB!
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

// SeedDefaultPolicies seeds starter policies idempotently (safe to run on every boot!).
func SeedDefaultPolicies(e *casbin.SyncedEnforcer) error {
	policies := [][]string{
		// Tenant `admin` can manage projects & policies inside their tenant
		{"admin", "*", "/api/v1/projects", "GET", "allow"},
		{"admin", "*", "/api/v1/projects", "POST", "allow"},
		{"admin", "*", "/api/v1/projects/:id", "GET", "allow"},
		{"admin", "*", "/api/v1/projects/:id", "PUT", "allow"},
		{"admin", "*", "/api/v1/projects/:id", "DELETE", "allow"},
		{"admin", "*", "/api/v1/admin/*", "*", "allow"},

		// `editor` can read, create, & update, but CANNOT DELETE
		{"editor", "*", "/api/v1/projects", "GET", "allow"},
		{"editor", "*", "/api/v1/projects", "POST", "allow"},
		{"editor", "*", "/api/v1/projects/:id", "GET", "allow"},
		{"editor", "*", "/api/v1/projects/:id", "PUT", "allow"},

		// `viewer` is read-only
		{"viewer", "*", "/api/v1/projects", "GET", "allow"},
		{"viewer", "*", "/api/v1/projects/:id", "GET", "allow"},
	}

	for _, rule := range policies {
		// AddPolicy safely ignores duplicate rows already present in PostgreSQL!
		if _, err := e.AddPolicy(rule); err != nil {
			return fmt.Errorf("seed policy %v: %w", rule, err)
		}
	}

	// Sample multi-tenant user assignments for Part 7 live testing:
	// - alice = admin in tenant_a, viewer in tenant_b
	// - bob   = editor in tenant_a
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

## 3. Step 2: Clean `AuthzService` Wrapper (`internal/authz/service.go`)

In Clean Architecture, avoid scattering raw Casbin calls across handlers. Wrap common operations (enforce, add/remove policy, assign role, and **fetching effective user permissions for Frontend UI**) inside `internal/authz/service.go`:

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
		return false, fmt.Errorf("effect must be 'allow' or 'deny'")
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

// GetUserPermissions returns a user's roles & effective permissions inside one tenant
// (ideal for React/Vue/Flutter to show or hide UI buttons dynamically!).
func (s *Service) GetUserPermissions(user, dom string) ([]string, []PermissionItem, error) {
	roles := s.enforcer.GetRolesForUserInDomain(user, dom)
	rawPerms, err := s.enforcer.GetImplicitPermissionsForUser(user, dom)
	if err != nil {
		return nil, nil, err
	}

	// Include global wildcard domain ("*") policies granted to the user's roles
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

## 4. Step 3: Verify `authz` Package Compilation

```bash
go mod tidy
go build ./internal/config ./internal/authz
```

## 5. Official References

- [Casbin Adapters & GORM Adapter v3 (`github.com/casbin/gorm-adapter`)](https://github.com/casbin/gorm-adapter)
- [Casbin Management API & RBAC API Reference](https://casbin.org/docs/management-api)

---

## Mini Challenges

### Challenge 1: Why Prefer `gormadapter.NewAdapterByDB(db)` Over `gormadapter.NewAdapter("postgres", dsn)`?
What benefits do you gain by passing your existing `*gorm.DB` into `NewAdapterByDB(db)`?

<details>
<summary>Show solution</summary>

`NewAdapterByDB(db)` **reuses your application's PostgreSQL connection pool** (instead of opening a separate pool that consumes extra DB connections and memory) and automatically inherits your `*gorm.DB` logger, timeouts, and OpenTelemetry tracing hooks!

</details>

### Challenge 2: What Does `enforcer.EnableAutoSave(true)` Control?
What happens if `EnableAutoSave` is `false` and an admin calls `e.AddPolicy(...)` through your REST API?

<details>
<summary>Show solution</summary>

With `EnableAutoSave(false)`, policy mutations only update **in-memory RAM** and are **never persisted to PostgreSQL `casbin_rule`**, meaning all role/policy edits vanish on the next server restart unless you call `e.SavePolicy()` manually! Setting `EnableAutoSave(true)` writes every `AddPolicy` / `RemovePolicy` / `AddGroupingPolicy` straight to PostgreSQL.

</details>

---

**Previous part:** [Part 4 - Go Clean Architecture Setup, Viper, & `casbin_model.conf`](/en/blog/casbin-dasar-04-step-by-step-setup-project-go-clean-arch-viper-docker) | **Next part:** [Part 6 - Step-by-Step Casbin Project (3/4): Gin AuthZ Middleware, Admin Role/Policy API, & `/me/permissions`](/en/blog/casbin-dasar-06-gin-middleware-authz-multi-tenant-rbac-api)
