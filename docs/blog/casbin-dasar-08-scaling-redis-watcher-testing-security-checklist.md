---
title: "Production Ready Casbin: Redis Watcher Multi-Pod, Unit Testing Model, Performa Caching, & Checklist Keamanan"
---

# Production Ready Casbin: Redis Watcher Multi-Pod, Unit Testing Model, Performa Caching, & Checklist Keamanan

Aplikasi Casbin kita sudah jalan mulus di 1 kontainer! Namun begitu kamu men-deploy ke produksi dengan **3 replika pod Kubernetes**, muncul masalah klasik yang sering membuat developer garuk-garuk kepala:

> *"Admin baru saja mencabut role `alice` lewat Pod 1 (berhasil tersimpan ke PostgreSQL!), tetapi saat `alice` mengirim request ke Pod 2 dan Pod 3, ia masih bisa masuk!"*

Di bagian penutup ini kita memecahkan masalah skala produksi tersebut dengan **Redis Watcher**, menulis **Table-Driven Unit Tests** untuk `casbin_model.conf` di CI/CD, dan merangkum checklist keamanan produksi!

## 1. Masalah Multi-Instance & Solusi Redis Watcher

Karena `SyncedEnforcer` menyimpan seluruh policy di **memori RAM** setiap pod agar `Enforce()` super cepat (`< 0.1ms`), perubahan policy di **Pod 1** hanya memperbarui RAM Pod 1 + PostgreSQL. **Pod 2 dan Pod 3 tidak tahu ada perubahan** sampai diberi sinyal!

```mermaid
flowchart LR
    ADMIN["Admin: POST /admin/policies -> Pod 1"] --> P1["Pod 1: Update RAM + PostgreSQL"]
    P1 -->|"Publish Event"| REDIS[("Redis Pub/Sub (Casbin Watcher)")]
    REDIS -->|"Notify Reload"| P2["Pod 2: Auto LoadPolicy()"]
    REDIS -->|"Notify Reload"| P3["Pod 3: Auto LoadPolicy()"]
```

### Implementasi Redis Watcher di Go (`github.com/casbin/redis-watcher/v2`)

```bash
go get github.com/casbin/redis-watcher/v2
```

Tambahkan 12 baris ini di `internal/authz/enforcer.go` saat produksi memakai Redis:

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

	// Setiap ada event dari pod lain, reload policy terbaru dari PostgreSQL otomatis!
	return w.SetUpdateCallback(func(msg string) {
		_ = e.LoadPolicy()
	})
}
```

## 2. Wajib di CI/CD: Table-Driven Unit Test untuk `casbin_model.conf`!

Salah ketik 1 karakter di baris `[matchers]` (misal lupa tanda kurung antara `&&` dan `||`) bisa membuka seluruh API ke user tanpa izin! Lindungi `config/casbin_model.conf` dengan **Table-Driven Unit Test** tanpa perlu menyalakan PostgreSQL (`internal/authz/model_test.go`):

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

Jalankan dengan `go test -v ./internal/authz/...` setiap kali kamu menyentuh `casbin_model.conf`!

## 3. Tips Performa Saat Policy Membesar (Puluhan Ribu Baris)

- **Gunakan `SyncedCachedEnforcer`:** Membungkus `Enforce()` dengan in-memory cache hasil evaluasi sehingga request berulang dari user & endpoint yang sama terjawab dalam nanodetik (cache otomatis ter-invalidate saat policy berubah!).
- **Filtered Adapter (`LoadFilteredPolicy`):** Untuk SaaS raksasa dengan jutaan baris policy, hanya muat policy milik tenant aktif alih-alih seluruh isi tabel `casbin_rule`.
- **Hindari `AddPolicy` per User:** Selalu tempel permission ke **Role** (`admin`, `editor`, `viewer`) dan hanya simpan `g` (user -> role) per user, sehingga jumlah baris `p` tetap kecil (ratusan baris, bukan jutaan!).

## 4. Checklist Keamanan Produksi Casbin

- **Gunakan `SyncedEnforcer` / `SyncedCachedEnforcer`:** Bebas *race condition* pada server HTTP konkuren.
- **Pisahkan AuthN & AuthZ:** Pastikan `sub` & `dom` diambil dari **JWT/Session terverifikasi**, bukan dari header mentah user seperti `X-User-ID`!
- **Cegah Cross-Tenant Escalation:** Admin `tenant_a` dilarang memanggil `AssignRole` atau `AddPolicy` untuk `tenant_b`, domain `"*"`, maupun role `"superadmin"`.
- **Audit Log Perubahan Policy:** Catat setiap pemanggilan `AddPolicy`, `RemovePolicy`, dan `AssignRole` (siapa mengubah, kapan, aturan lama/baru) ke log terstruktur / tabel audit!
- **Unit Test Model di CI/CD:** Setiap PR yang mengubah `casbin_model.conf` wajib lulus `go test ./internal/authz/...`.

## 5. Referensi Dokumentasi Resmi

- [Casbin Watchers & Redis Watcher (`github.com/casbin/redis-watcher`)](https://casbin.org/docs/watchers)
- [Casbin Performance & `SyncedCachedEnforcer`](https://casbin.org/docs/performance)

---

## Tantangan Mini

### Tantangan 1: Jebakan Operator Precedence (`&&` vs `||`) di Baris `[matchers]`
Perhatikan baris matcher ini:
`m = g(r.sub, p.sub, r.dom) && r.dom == p.dom || p.dom == "*" && r.obj == p.obj`
Mengapa menulis tanpa tanda kurung `(r.dom == p.dom || p.dom == "*")` menciptakan celah keamanan fatal?

<details>
<summary>Lihat solusi</summary>

Operator **`&&` punya prioritas lebih tinggi daripada `||`**! Tanpa tanda kurung, Casbin membacanya sebagai:
`(g(r.sub, p.sub, r.dom) && r.dom == p.dom) || (p.dom == "*" && r.obj == p.obj)`!
Akibatnya, siapa pun (bahkan user yang **tidak punya role sama sekali**) bisa lolos pada sisi kanan jika `p.dom == "*"` dan `r.obj == p.obj`! Selalu bungkus setiap ekspresi `||` dengan tanda kurung eksplisit: `(r.dom == p.dom || p.dom == "*")`!

</details>

### Tantangan 2: Kapan Harus Memakai `FilteredAdapter`?
Jika aplikasi SaaS kamu sudah memiliki 500.000 tenant dan 5 juta baris di tabel `casbin_rule`, apa yang terjadi saat startup pod jika kamu memanggil `enforcer.LoadPolicy()` biasa?

<details>
<summary>Lihat solusi</summary>

`LoadPolicy()` memuat seluruh 5 juta baris ke RAM setiap pod sehingga waktu startup menjadi lambat (puluhan detik hingga menit) dan penggunaan RAM tiap pod melonjak ratusan MB hingga OOM! Solusinya adalah memakai **`LoadFilteredPolicy`** untuk hanya memuat subset policy tenant yang relevan, atau memecah enforcer dengan cache LRU per-tenant.

</details>

---

**Bagian sebelumnya:** [Bagian 7 - Wiring `main.go`, Uji Jalan Lokal, Docker, & Simulasi Live `curl`](/blog/casbin-dasar-07-wiring-main-docker-uji-live-curl-skenario-nyata)

**Selamat!** Kamu sekarang sudah menguasai **Casbin & Casbin Editor dari nol sampai proyek Go Clean Architecture (Gin + GORM + Viper + PostgreSQL + Docker + Redis Watcher)** yang siap produksi!
