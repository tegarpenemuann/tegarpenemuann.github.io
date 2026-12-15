---
title: "Step-by-Step Proyek Casbin (3/4): Gin AuthZ Middleware, Admin CRUD Role/Policy API, & Endpoint /me/permissions"
---

# Step-by-Step Proyek Casbin (3/4): Gin AuthZ Middleware, Admin CRUD Role/Policy API, & Endpoint `/me/permissions`

Sekarang mesin `SyncedEnforcer` sudah terhubung ke PostgreSQL! Di bagian ini kita membangun seluruh lapisan aplikasi:
1. **Domain, Repository GORM, & Usecase `Project`** (terisolasi per `tenant_id`).
2. **Gin AuthZ Middleware**: otomatis mencegat setiap request masuk dan mengecek `authzSvc.Enforce(user, tenant, path, method)` -> langsung tolak **`403 Forbidden`** jika tidak berhak!
3. **Admin AuthZ REST API + Endpoint `GET /api/v1/me/permissions`**: agar admin bisa mengubah role/policy secara *live* dan Frontend (React/Vue/Flutter) tahu tombol mana saja yang boleh ditampilkan!

## 1. Step 1: Domain, Repository, & Usecase (`Project`)

Buat `internal/domain/project.go`:

```go
package domain

import (
	"context"
	"time"
)

type Project struct {
	ID        string    `gorm:"primaryKey;type:varchar(36)" json:"id"`
	TenantID  string    `gorm:"type:varchar(64);index;not null" json:"tenant_id"`
	Name      string    `gorm:"type:varchar(120);not null" json:"name"`
	Owner     string    `gorm:"type:varchar(64);not null" json:"owner"`
	CreatedAt time.Time `json:"created_at"`
}

type ProjectRepository interface {
	Create(ctx context.Context, p *Project) error
	ListByTenant(ctx context.Context, tenantID string) ([]Project, error)
	FindByID(ctx context.Context, tenantID, id string) (*Project, error)
	UpdateName(ctx context.Context, tenantID, id, name string) error
	Delete(ctx context.Context, tenantID, id string) error
}
```

Buat `internal/repository/project_postgres.go`:

```go
package repository

import (
	"context"
	"fmt"

	"github.com/username/go-casbin-clean-api/internal/domain"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func NewPostgresDB(dsn string) (*gorm.DB, error) {
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		return nil, fmt.Errorf("connect postgres: %w", err)
	}
	if err := db.AutoMigrate(&domain.Project{}); err != nil {
		return nil, fmt.Errorf("migrate project: %w", err)
	}
	return db, nil
}

type projectPostgresRepo struct {
	db *gorm.DB
}

func NewProjectPostgresRepo(db *gorm.DB) domain.ProjectRepository {
	return &projectPostgresRepo{db: db}
}

func (r *projectPostgresRepo) Create(ctx context.Context, p *domain.Project) error {
	return r.db.WithContext(ctx).Create(p).Error
}

func (r *projectPostgresRepo) ListByTenant(ctx context.Context, tenantID string) ([]domain.Project, error) {
	var projects []domain.Project
	err := r.db.WithContext(ctx).Where("tenant_id = ?", tenantID).Order("created_at desc").Find(&projects).Error
	return projects, err
}

func (r *projectPostgresRepo) FindByID(ctx context.Context, tenantID, id string) (*domain.Project, error) {
	var p domain.Project
	if err := r.db.WithContext(ctx).First(&p, "tenant_id = ? AND id = ?", tenantID, id).Error; err != nil {
		return nil, err
	}
	return &p, nil
}

func (r *projectPostgresRepo) UpdateName(ctx context.Context, tenantID, id, name string) error {
	return r.db.WithContext(ctx).
		Model(&domain.Project{}).
		Where("tenant_id = ? AND id = ?", tenantID, id).
		Update("name", name).Error
}

func (r *projectPostgresRepo) Delete(ctx context.Context, tenantID, id string) error {
	return r.db.WithContext(ctx).Delete(&domain.Project{}, "tenant_id = ? AND id = ?", tenantID, id).Error
}
```

Buat `internal/usecase/project_usecase.go`:

```go
package usecase

import (
	"context"

	"github.com/google/uuid"
	"github.com/username/go-casbin-clean-api/internal/domain"
)

type ProjectUsecase struct {
	repo domain.ProjectRepository
}

func NewProjectUsecase(repo domain.ProjectRepository) *ProjectUsecase {
	return &ProjectUsecase{repo: repo}
}

func (u *ProjectUsecase) Create(ctx context.Context, tenantID, owner, name string) (*domain.Project, error) {
	p := &domain.Project{
		ID:       uuid.NewString(),
		TenantID: tenantID,
		Name:     name,
		Owner:    owner,
	}
	if err := u.repo.Create(ctx, p); err != nil {
		return nil, err
	}
	return p, nil
}

func (u *ProjectUsecase) List(ctx context.Context, tenantID string) ([]domain.Project, error) {
	return u.repo.ListByTenant(ctx, tenantID)
}

func (u *ProjectUsecase) GetByID(ctx context.Context, tenantID, id string) (*domain.Project, error) {
	return u.repo.FindByID(ctx, tenantID, id)
}

func (u *ProjectUsecase) UpdateName(ctx context.Context, tenantID, id, name string) error {
	return u.repo.UpdateName(ctx, tenantID, id, name)
}

func (u *ProjectUsecase) Delete(ctx context.Context, tenantID, id string) error {
	return u.repo.Delete(ctx, tenantID, id)
}
```

## 2. Step 2: Middleware AuthN + Casbin AuthZ (`internal/delivery/http/middleware.go`)

Agar kamu bisa langsung menguji semua skenario multi-tenant memakai `curl` di Bagian 7 (tanpa repot setup OAuth/JWT dulu, meski di produksi tinggal ganti `MockAuthMiddleware` dengan middleware JWT-mu!), kita buat 2 middleware terpisah yang jelas tanggung jawabnya:
1. **`AuthIdentityMiddleware`**: membaca identitas user (`X-User-ID`) & tenant aktif (`X-Tenant-ID`) -> *di produksi, ganti sumbernya dari claims JWT yang terverifikasi!*
2. **`CasbinAuthzMiddleware`**: memanggil `authzSvc.Enforce(userID, tenantID, c.Request.URL.Path, c.Request.Method)`.

```go
package httpdelivery

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/username/go-casbin-clean-api/internal/authz"
)

const (
	CtxUserKey   = "auth_user"
	CtxTenantKey = "auth_tenant"
)

// AuthIdentityMiddleware mensimulasikan AuthN (di produksi, ambil sub & tenant dari JWT valid!).
func AuthIdentityMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		user := c.GetHeader("X-User-ID")
		tenant := c.GetHeader("X-Tenant-ID")
		if user == "" || tenant == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "header X-User-ID dan X-Tenant-ID wajib diisi",
			})
			return
		}
		c.Set(CtxUserKey, user)
		c.Set(CtxTenantKey, tenant)
		c.Next()
	}
}

// CasbinAuthzMiddleware mengecek hak akses (sub, dom, obj, act) pada setiap request!
func CasbinAuthzMiddleware(authzSvc *authz.Service) gin.HandlerFunc {
	return func(c *gin.Context) {
		sub := c.GetString(CtxUserKey)
		dom := c.GetString(CtxTenantKey)
		obj := c.Request.URL.Path
		act := c.Request.Method

		allowed, err := authzSvc.Enforce(sub, dom, obj, act)
		if err != nil {
			c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{"error": "authz evaluation failed"})
			return
		}
		if !allowed {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
				"error":  "forbidden: kamu tidak memiliki izin untuk aksi ini",
				"user":   sub,
				"tenant": dom,
				"path":   obj,
				"method": act,
			})
			return
		}
		c.Next()
	}
}
```

## 3. Step 3: Handler Admin Policy/Role & `/me/permissions` (`internal/delivery/http/admin_authz_handler.go`)

Inilah endpoint yang bikin aplikasi SaaS terasa profesional:
- **`GET /api/v1/me/permissions`**: Frontend (React/Vue/Flutter) memanggil endpoint ini setelah login untuk tahu persis role & izin user di tenant aktif (untuk menyembunyikan tombol Delete jika user cuma `viewer`!).
- **`POST /api/v1/admin/roles/assign`** & **`POST /api/v1/admin/policies`**: Admin mengubah role atau menambahkan *deny-override* secara dinamis, dan **detik itu juga** aturan baru langsung berlaku!

```go
package httpdelivery

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/username/go-casbin-clean-api/internal/authz"
)

type AdminAuthzHandler struct {
	authzSvc *authz.Service
}

func NewAdminAuthzHandler(authzSvc *authz.Service) *AdminAuthzHandler {
	return &AdminAuthzHandler{authzSvc: authzSvc}
}

func (h *AdminAuthzHandler) MyPermissions(c *gin.Context) {
	user := c.GetString(CtxUserKey)
	tenant := c.GetString(CtxTenantKey)

	roles, perms, err := h.authzSvc.GetUserPermissions(user, tenant)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"user":        user,
		"tenant":      tenant,
		"roles":       roles,
		"permissions": perms,
	})
}

func (h *AdminAuthzHandler) AssignRole(c *gin.Context) {
	var req struct {
		User   string `json:"user" binding:"required"`
		Role   string `json:"role" binding:"required"`
		Tenant string `json:"tenant" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	added, err := h.authzSvc.AssignRole(req.User, req.Role, req.Tenant)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"assigned": added, "user": req.User, "role": req.Role, "tenant": req.Tenant})
}

func (h *AdminAuthzHandler) AddPolicy(c *gin.Context) {
	var req struct {
		Subject string `json:"subject" binding:"required"`
		Domain  string `json:"domain" binding:"required"`
		Object  string `json:"object" binding:"required"`
		Action  string `json:"action" binding:"required"`
		Effect  string `json:"effect" binding:"required"` // "allow" atau "deny"
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	added, err := h.authzSvc.AddPolicy(req.Subject, req.Domain, req.Object, req.Action, req.Effect)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"added": added})
}
```

## 4. Referensi Dokumentasi Resmi

- [Gin Web Framework - Custom Middleware Docs](https://gin-gonic.com/docs/examples/custom-middleware/)
- [Casbin RBAC Implicit Permissions API (`GetImplicitPermissionsForUser`)](https://casbin.org/docs/rbac-api)

---

## Tantangan Mini

### Tantangan 1: Kenapa Endpoint `/api/v1/me/permissions` Tidak Boleh Menjadi Satu-Satunya Pengecekan Keamanan?
Frontend React sudah memanggil `/api/v1/me/permissions` lalu menyembunyikan tombol **Hapus Project** untuk `viewer`. Apakah kita masih wajib memasang `CasbinAuthzMiddleware` di backend?

<details>
<summary>Lihat solusi</summary>

**WAJIB!** Menyembunyikan tombol di Frontend hanyalah demi **UX (User Experience)** agar tampilan rapi. Siapa pun tetap bisa menembak `curl -X DELETE /api/v1/projects/123` langsung ke backend! Pengecekan hak akses sejati (**Source of Truth**) harus selalu ditegakkan oleh `CasbinAuthzMiddleware` di server!

</details>

### Tantangan 2: Mencegah Tenant Admin Memberi Role di Tenant Lain (Cross-Tenant Privilege Escalation!)
Perhatikan handler `AssignRole` di atas: admin `tenant_a` bisa saja mengirim JSON `{"user":"alice","role":"admin","tenant":"tenant_b"}` jika tidak divalidasi! Bagaimana cara menutup celah tersebut?

<details>
<summary>Lihat solusi</summary>

Di dalam `AssignRole` dan `AddPolicy`, bandingkan `req.Tenant` (atau `req.Domain`) dengan `callerTenant := c.GetString(CtxTenantKey)`: jika pemanggil bukan `"superadmin"` dan `req.Tenant != callerTenant`, langsung tolak dengan **`403 Forbidden`**! Selain itu, pastikan tenant admin tidak boleh memberikan role `"superadmin"` atau domain `"*"`.

</details>

---

**Bagian sebelumnya:** [Bagian 5 - `SyncedEnforcer`, GORM Adapter PostgreSQL, & Seeder](/blog/casbin-dasar-05-enforcer-gorm-adapter-postgresql-seeder) | **Bagian berikutnya:** [Bagian 7 - Step-by-Step Proyek Casbin (4/4): Wiring `main.go`, Uji Jalan Lokal, Docker, & Simulasi Live `curl`](/blog/casbin-dasar-07-wiring-main-docker-uji-live-curl-skenario-nyata)
