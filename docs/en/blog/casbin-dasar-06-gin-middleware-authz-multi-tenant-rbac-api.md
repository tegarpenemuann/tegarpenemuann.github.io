---
title: "Step-by-Step Casbin Project (3/4): Gin AuthZ Middleware, Admin CRUD Role/Policy API, & /me/permissions Endpoint"
---

# Step-by-Step Casbin Project (3/4): Gin AuthZ Middleware, Admin CRUD Role/Policy API, & `/me/permissions` Endpoint

With `SyncedEnforcer` backed by PostgreSQL, let us build the application layers:
1. **Domain, GORM Repository, & Usecase for `Project`** (strictly scoped by `tenant_id`).
2. **Gin AuthZ Middleware**: intercepts every request and evaluates `authzSvc.Enforce(user, tenant, path, method)` -> returns **`403 Forbidden`** immediately when unauthorized!
3. **Admin AuthZ REST API + `GET /api/v1/me/permissions`**: lets admins change roles/policies live and lets Frontend apps (React/Vue/Flutter) render only permitted UI actions!

## 1. Step 1: Domain, Repository, & Usecase (`Project`)

Create `internal/domain/project.go`:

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

Create `internal/repository/project_postgres.go`:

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

Create `internal/usecase/project_usecase.go`:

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

## 2. Step 2: AuthN + Casbin AuthZ Middleware (`internal/delivery/http/middleware.go`)

So you can immediately test every multi-tenant scenario with `curl` in Part 7 (and swap in your real JWT middleware in production!), we split authentication and authorization cleanly into two middlewares:
1. **`AuthIdentityMiddleware`**: reads `X-User-ID` & `X-Tenant-ID` -> *in production, extract these from verified JWT claims!*
2. **`CasbinAuthzMiddleware`**: calls `authzSvc.Enforce(userID, tenantID, c.Request.URL.Path, c.Request.Method)`.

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

// AuthIdentityMiddleware simulates AuthN (in production, read sub & tenant from verified JWT claims!).
func AuthIdentityMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		user := c.GetHeader("X-User-ID")
		tenant := c.GetHeader("X-Tenant-ID")
		if user == "" || tenant == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "X-User-ID and X-Tenant-ID headers are required",
			})
			return
		}
		c.Set(CtxUserKey, user)
		c.Set(CtxTenantKey, tenant)
		c.Next()
	}
}

// CasbinAuthzMiddleware enforces (sub, dom, obj, act) on every incoming request!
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
				"error":  "forbidden: you lack permission for this action",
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

## 3. Step 3: Admin Policy/Role Handler & `/me/permissions` (`internal/delivery/http/admin_authz_handler.go`)

Two high-value endpoints for real SaaS apps:
- **`GET /api/v1/me/permissions`**: Frontend (React/Vue/Flutter) fetches this on login to know the caller's roles & effective permissions inside the active tenant (for hiding unauthorized buttons!).
- **`POST /api/v1/admin/roles/assign`** & **`POST /api/v1/admin/policies`**: Admins assign roles or add *deny-override* rules live with **zero downtime**!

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
		Effect  string `json:"effect" binding:"required"` // "allow" or "deny"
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

## 4. Official References

- [Gin Web Framework - Custom Middleware Docs](https://gin-gonic.com/docs/examples/custom-middleware/)
- [Casbin RBAC Implicit Permissions API (`GetImplicitPermissionsForUser`)](https://casbin.org/docs/rbac-api)

---

## Mini Challenges

### Challenge 1: Why Can `/api/v1/me/permissions` Never Replace Backend Enforcement?
Your React frontend calls `/api/v1/me/permissions` and hides the **Delete Project** button for `viewer` users. Do you still need `CasbinAuthzMiddleware` on the backend?

<details>
<summary>Show solution</summary>

**ABSOLUTELY!** Hiding UI buttons is purely for **UX**. Anyone can still invoke `curl -X DELETE /api/v1/projects/123` directly against your API! Real security (**Source of Truth**) must always be enforced server-side by `CasbinAuthzMiddleware`!

</details>

### Challenge 2: Preventing Cross-Tenant Privilege Escalation in `AssignRole`
Notice `AssignRole` above: a `tenant_a` admin could send `{"user":"alice","role":"admin","tenant":"tenant_b"}` unless validated! How do you close that vulnerability?

<details>
<summary>Show solution</summary>

Inside `AssignRole` and `AddPolicy`, compare `req.Tenant` (or `req.Domain`) against `callerTenant := c.GetString(CtxTenantKey)`: if the caller is not `"superadmin"` and `req.Tenant != callerTenant`, reject with **`403 Forbidden`**! Also forbid tenant admins from assigning `"superadmin"` or wildcard `"*"` domains.

</details>

---

**Previous part:** [Part 5 - `SyncedEnforcer`, GORM PostgreSQL Adapter, & Seeder](/en/blog/casbin-dasar-05-enforcer-gorm-adapter-postgresql-seeder) | **Next part:** [Part 7 - Step-by-Step Casbin Project (4/4): Wiring `main.go`, Local Run, Docker, & Live `curl` Testing](/en/blog/casbin-dasar-07-wiring-main-docker-uji-live-curl-skenario-nyata)
