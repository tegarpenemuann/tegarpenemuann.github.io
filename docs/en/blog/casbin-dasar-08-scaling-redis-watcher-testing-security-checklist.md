---
title: "Production Ready Casbin: Multi-Pod Redis Watcher, Model Unit Testing, Caching Performance, & Security Checklist"
---

# Production Ready Casbin: Multi-Pod Redis Watcher, Model Unit Testing, Caching Performance, & Security Checklist

Our Casbin API runs smoothly in a single container! Yet the moment you scale to **3 Kubernetes replicas**, a classic distributed-cache bug appears:

> *"An admin just revoked `alice`'s role on Pod 1 (persisted cleanly to PostgreSQL!), yet when `alice` hits Pod 2 or Pod 3, she is still allowed in!"*

In this finale we solve multi-instance policy sync with **Redis Watcher**, protect `casbin_model.conf` with **Table-Driven Unit Tests** in CI/CD, and cover performance & production security checklists!

## 1. Multi-Instance Policy Sync with Redis Watcher

Because `SyncedEnforcer` caches policies in **each pod's local RAM** for sub-millisecond `Enforce()` checks (`< 0.1ms`), calling `AddPolicy` on **Pod 1** updates Pod 1's RAM and PostgreSQL, while **Pod 2 and Pod 3 keep stale policies** until notified!

```mermaid
flowchart LR
    ADMIN["Admin: POST /admin/policies -> Pod 1"] --> P1["Pod 1: Update RAM + PostgreSQL"]
    P1 -->|"Publish Event"| REDIS[("Redis Pub/Sub (Casbin Watcher)")]
    REDIS -->|"Notify Reload"| P2["Pod 2: Auto LoadPolicy()"]
    REDIS -->|"Notify Reload"| P3["Pod 3: Auto LoadPolicy()"]
```

### Wiring Redis Watcher in Go (`github.com/casbin/redis-watcher/v2`)

```bash
go get github.com/casbin/redis-watcher/v2
```

Add these 12 lines to `internal/authz/enforcer.go` for multi-pod production deployments:

```go
import (
	rediswatcher "github.com/casbin/redis-watcher/v2"
	"github.com/redis/go-redis/v9"
)

func AttachRedisWatcher(e *casbin.SyncedEnforcer, redisAddr string) error {
	w, err := rediswatcher.NewWatcher(redisAddr, rediswatcher.WatcherOptions{
		Options: redis.Options{
			Network: "tcp",
		},
		Channel: "/casbin-policy-updates",
	})
	if err != nil {
		return err
	}

	if err := e.SetWatcher(w); err != nil {
		return err
	}

	// Whenever another pod mutates a policy, reload fresh policies from PostgreSQL!
	return w.SetUpdateCallback(func(msg string) {
		_ = e.LoadPolicy()
	})
}
```

## 2. Mandatory in CI/CD: Table-Driven Unit Tests for `casbin_model.conf`!

One misplaced parenthesis between `&&` and `||` inside `[matchers]` can expose your entire API! Guard `config/casbin_model.conf` with fast, DB-free **Table-Driven Unit Tests** (`internal/authz/model_test.go`):

```go
package authz_test

import (
	"testing"

	"github.com/casbin/casbin/v2"
)

func TestCasbinModelPolicies(t *testing.T) {
	e, err := casbin.NewEnforcer("../../config/casbin_model.conf")
	if err != nil {
		t.Fatalf("failed to load model: %v", err)
	}

	_, _ = e.AddPolicy("admin", "*", "/api/v1/projects/:id", "DELETE", "allow")
	_, _ = e.AddPolicy("viewer", "*", "/api/v1/projects/:id", "GET", "allow")
	_, _ = e.AddPolicy("alice", "tenant_a", "/api/v1/projects/:id", "DELETE", "deny")
	_, _ = e.AddGroupingPolicy("alice", "admin", "tenant_a")
	_, _ = e.AddGroupingPolicy("alice", "viewer", "tenant_b")

	tests := []struct {
		name string
		sub  string
		dom  string
		obj  string
		act  string
		want bool
	}{
		{"superadmin bypasses all tenants", "superadmin", "tenant_b", "/api/v1/projects/9", "DELETE", true},
		{"alice deny-override blocks delete in tenant_a", "alice", "tenant_a", "/api/v1/projects/9", "DELETE", false},
		{"alice viewer can read tenant_b", "alice", "tenant_b", "/api/v1/projects/9", "GET", true},
		{"alice viewer cannot delete tenant_b", "alice", "tenant_b", "/api/v1/projects/9", "DELETE", false},
		{"unknown user denied by default", "charlie", "tenant_a", "/api/v1/projects/9", "GET", false},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := e.Enforce(tc.sub, tc.dom, tc.obj, tc.act)
			if err != nil {
				t.Fatalf("enforce error: %v", err)
			}
			if got != tc.want {
				t.Errorf("Enforce(%q,%q,%q,%q) = %v, want %v", tc.sub, tc.dom, tc.obj, tc.act, got, tc.want)
			}
		})
	}
}
```

Run `go test -v ./internal/authz/...` on every pull request touching `casbin_model.conf`!

## 3. Scaling Performance as Policies Grow

- **Use `SyncedCachedEnforcer`:** Caches `Enforce()` evaluation outcomes in memory so repeated checks resolve in nanoseconds (automatically invalidating cache entries whenever policies change!).
- **Filtered Adapter (`LoadFilteredPolicy`):** For massive multi-tenant platforms with millions of rows, load only active tenant subsets instead of the entire `casbin_rule` table.
- **Assign Permissions to Roles, Not Users:** Keep `p` rows attached to roles (`admin`, `editor`, `viewer`) and store only compact `g` mappings per user so your `p` policy set stays tiny!

## 4. Production Security Checklist

- **Always Use `SyncedEnforcer` / `SyncedCachedEnforcer`:** Eliminates concurrency race conditions under Gin.
- **Strictly Separate AuthN & AuthZ:** Derive `sub` & `dom` exclusively from **verified JWT/Session claims**, never raw client headers like `X-User-ID`!
- **Block Cross-Tenant Escalation:** Never allow a `tenant_a` admin to invoke `AssignRole` or `AddPolicy` for `tenant_b`, wildcard `"*"`, or `"superadmin"`.
- **Audit Every Policy Change:** Log who called `AddPolicy`, `RemovePolicy`, or `AssignRole`, along with timestamps and affected rules.
- **Gate `casbin_model.conf` in CI/CD:** Require `go test ./internal/authz/...` to pass on every PR.

## 5. Official References

- [Casbin Watchers & Redis Watcher (`github.com/casbin/redis-watcher`)](https://casbin.org/docs/watchers)
- [Casbin Performance & `SyncedCachedEnforcer`](https://casbin.org/docs/performance)

---

## Mini Challenges

### Challenge 1: Operator Precedence Trap (`&&` vs `||`) in `[matchers]`
Inspect this matcher line:
`m = g(r.sub, p.sub, r.dom) && r.dom == p.dom || p.dom == "*" && r.obj == p.obj`
Why does omitting parentheses around `(r.dom == p.dom || p.dom == "*")` create a critical security bypass?

<details>
<summary>Show solution</summary>

**`&&` binds tighter than `||`**! Without parentheses, Casbin evaluates it as:
`(g(r.sub, p.sub, r.dom) && r.dom == p.dom) || (p.dom == "*" && r.obj == p.obj)`!
That means **any user, even with zero roles**, passes the right-hand branch whenever `p.dom == "*"` and `r.obj == p.obj`! Always wrap every `||` clause in explicit parentheses: `(r.dom == p.dom || p.dom == "*")`!

</details>

### Challenge 2: When Do You Need `FilteredAdapter`?
Suppose a large SaaS grows to 500,000 tenants and 5 million rows in `casbin_rule`. What happens during pod startup if you keep calling full `enforcer.LoadPolicy()`?

<details>
<summary>Show solution</summary>

`LoadPolicy()` loads all 5 million rows into every pod's RAM, causing slow cold starts (tens of seconds to minutes) and hundreds of megabytes of RAM overhead per replica (risking OOM kills)! Use **`LoadFilteredPolicy`** to load only relevant tenant policies on demand, or maintain an LRU cache of per-tenant enforcers.

</details>

---

**Previous part:** [Part 7 - Wiring `main.go`, Local Run, Docker, & Live `curl` Testing](/en/blog/casbin-dasar-07-wiring-main-docker-uji-live-curl-skenario-nyata)

**Congratulations!** You have mastered **Casbin & Casbin Editor from zero to a production-ready Go Clean Architecture project (Gin + GORM + Viper + PostgreSQL + Docker + Redis Watcher)**!
