---
title: "Step-by-Step Casbin Project (4/4): Wiring main.go, Local Run, Multi-Stage Dockerfile, & Live curl Testing"
---

# Step-by-Step Casbin Project (4/4): Wiring `main.go`, Local Run, Multi-Stage `Dockerfile`, & Live `curl` Testing

Time to complete the final 3 files (`project_handler.go`, `router.go`, and `cmd/api/main.go`), run our API locally, package it in Docker, and **prove live via `curl`** how Multi-Tenant RBAC, Deny-Override, and zero-downtime policy updates work!

## 1. Step 1: Create `internal/delivery/http/project_handler.go` & `router.go`

Create `internal/delivery/http/project_handler.go`:

```go
package httpdelivery

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/username/go-casbin-clean-api/internal/usecase"
)

type ProjectHandler struct {
	uc *usecase.ProjectUsecase
}

func NewProjectHandler(uc *usecase.ProjectUsecase) *ProjectHandler {
	return &ProjectHandler{uc: uc}
}

func (h *ProjectHandler) Create(c *gin.Context) {
	var req struct {
		Name string `json:"name" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	p, err := h.uc.Create(c.Request.Context(), c.GetString(CtxTenantKey), c.GetString(CtxUserKey), req.Name)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, p)
}

func (h *ProjectHandler) List(c *gin.Context) {
	projects, err := h.uc.List(c.Request.Context(), c.GetString(CtxTenantKey))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, projects)
}

func (h *ProjectHandler) GetByID(c *gin.Context) {
	p, err := h.uc.GetByID(c.Request.Context(), c.GetString(CtxTenantKey), c.Param("id"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "project not found"})
		return
	}
	c.JSON(http.StatusOK, p)
}

func (h *ProjectHandler) Update(c *gin.Context) {
	var req struct {
		Name string `json:"name" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.uc.UpdateName(c.Request.Context(), c.GetString(CtxTenantKey), c.Param("id"), req.Name); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"updated": true})
}

func (h *ProjectHandler) Delete(c *gin.Context) {
	if err := h.uc.Delete(c.Request.Context(), c.GetString(CtxTenantKey), c.Param("id")); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"deleted": true})
}
```

Create `internal/delivery/http/router.go` (notice `/healthz` is public, `/me/permissions` requires AuthN only, while all `/projects` and `/admin/*` routes enforce **AuthN + Casbin AuthZ**!):

```go
package httpdelivery

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/username/go-casbin-clean-api/internal/authz"
	"github.com/username/go-casbin-clean-api/internal/usecase"
)

func NewRouter(projectUC *usecase.ProjectUsecase, authzSvc *authz.Service) *gin.Engine {
	r := gin.New()
	r.Use(gin.Logger(), gin.Recovery())

	r.GET("/healthz", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})

	projectHandler := NewProjectHandler(projectUC)
	adminHandler := NewAdminAuthzHandler(authzSvc)

	authGroup := r.Group("/api/v1")
	authGroup.Use(AuthIdentityMiddleware())
	{
		// Any authenticated user can inspect their own effective permissions
		authGroup.GET("/me/permissions", adminHandler.MyPermissions)

		// All routes below are strictly enforced by Casbin!
		protected := authGroup.Group("")
		protected.Use(CasbinAuthzMiddleware(authzSvc))
		{
			protected.GET("/projects", projectHandler.List)
			protected.POST("/projects", projectHandler.Create)
			protected.GET("/projects/:id", projectHandler.GetByID)
			protected.PUT("/projects/:id", projectHandler.Update)
			protected.DELETE("/projects/:id", projectHandler.Delete)

			protected.POST("/admin/roles/assign", adminHandler.AssignRole)
			protected.POST("/admin/policies", adminHandler.AddPolicy)
		}
	}

	return r
}
```

## 2. Step 2: Entrypoint `cmd/api/main.go` & Local Run

Create `cmd/api/main.go`:

```go
package main

import (
	"log"
	"net/http"

	"github.com/username/go-casbin-clean-api/internal/authz"
	"github.com/username/go-casbin-clean-api/internal/config"
	httpdelivery "github.com/username/go-casbin-clean-api/internal/delivery/http"
	"github.com/username/go-casbin-clean-api/internal/repository"
	"github.com/username/go-casbin-clean-api/internal/usecase"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("load config: %v", err)
	}

	db, err := repository.NewPostgresDB(cfg.Database.DSN())
	if err != nil {
		log.Fatalf("init db: %v", err)
	}

	enforcer, err := authz.NewSyncedEnforcer(db, cfg.Casbin)
	if err != nil {
		log.Fatalf("init casbin: %v", err)
	}
	if err := authz.SeedDefaultPolicies(enforcer); err != nil {
		log.Fatalf("seed policies: %v", err)
	}

	authzSvc := authz.NewService(enforcer)
	projectRepo := repository.NewProjectPostgresRepo(db)
	projectUC := usecase.NewProjectUsecase(projectRepo)
	router := httpdelivery.NewRouter(projectUC, authzSvc)

	srv := &http.Server{
		Addr:              ":" + cfg.App.Port,
		Handler:           router,
		ReadHeaderTimeout: cfg.App.ReadHeaderTimeout,
	}

	log.Printf("Casbin API running on :%s (env=%s)", cfg.App.Port, cfg.App.Env)
	if err := srv.ListenAndServe(); err != nil {
		log.Fatalf("server error: %v", err)
	}
}
```

Run the API locally now (make sure PostgreSQL from Part 4 is running!):

```bash
go mod tidy
go run ./cmd/api
```

## 3. Step 3: Test 4 Real Authorization Scenarios Live with `curl`!

Open a second terminal and run these real-world scenarios:

```bash
# Scenario 1: alice (admin in tenant_a) -> CREATE project in tenant_a -> 201 Created!
curl -i -X POST http://localhost:8080/api/v1/projects \
  -H "Content-Type: application/json" \
  -H "X-User-ID: alice" -H "X-Tenant-ID: tenant_a" \
  -d '{"name":"Q4 Cloud Migration"}'

# Scenario 2: alice (viewer only in tenant_b) -> TRY to create in tenant_b -> 403 Forbidden!
curl -i -X POST http://localhost:8080/api/v1/projects \
  -H "Content-Type: application/json" \
  -H "X-User-ID: alice" -H "X-Tenant-ID: tenant_b" \
  -d '{"name":"Unauthorized Project"}'

# Scenario 3: bob (editor in tenant_a) -> fetch UI permissions via /me/permissions
curl http://localhost:8080/api/v1/me/permissions \
  -H "X-User-ID: bob" -H "X-Tenant-ID: tenant_a"

# Scenario 4: LIVE DENY-OVERRIDE!
# superadmin explicitly blocks alice from DELETE in tenant_a WITHOUT revoking her admin role!
curl -i -X POST http://localhost:8080/api/v1/admin/policies \
  -H "Content-Type: application/json" \
  -H "X-User-ID: superadmin" -H "X-Tenant-ID: tenant_a" \
  -d '{"subject":"alice","domain":"tenant_a","object":"/api/v1/projects/:id","action":"DELETE","effect":"deny"}'

# Immediately afterward, alice receives 403 when attempting to DELETE a project!
curl -i -X DELETE http://localhost:8080/api/v1/projects/123 \
  -H "X-User-ID: alice" -H "X-Tenant-ID: tenant_a"
```

## 4. Step 4: Multi-Stage `Dockerfile` & Full `docker-compose.yml` Run

Create `Dockerfile` (remember to copy `config/casbin_model.conf` into the final image!):

```dockerfile
FROM golang:1.23-alpine AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o /bin/casbin-api ./cmd/api

FROM alpine:3.20
WORKDIR /app
RUN apk --no-cache add ca-certificates tzdata
COPY --from=builder /bin/casbin-api /app/casbin-api
COPY --from=builder /app/config/casbin_model.conf /app/config/casbin_model.conf
EXPOSE 8080
ENTRYPOINT ["/app/casbin-api"]
```

Add `api` to your `docker-compose.yml`:

```yaml
  api:
    build: .
    container_name: casbin-api
    environment:
      APP_PORT: "8080"
      APP_ENV: "docker"
      DATABASE_HOST: "postgres"
      DATABASE_PORT: "5432"
      DATABASE_USER: "app"
      DATABASE_PASSWORD: "secret"
      DATABASE_NAME: "casbin_app"
      CASBIN_MODEL_PATH: "/app/config/casbin_model.conf"
    ports:
      - "8080:8080"
    depends_on:
      postgres:
        condition: service_healthy
```

Launch everything via `docker compose up -d --build`!

## 5. Official References

- [Casbin Official Documentation - Enforcers & SyncedEnforcer](https://casbin.org/docs/enforcers)
- [Docker Multi-Stage Builds for Go](https://docs.docker.com/build/building/multi-stage/)

---

## Mini Challenges

### Challenge 1: Why Must `Dockerfile` Copy `config/casbin_model.conf`?
What startup error occurs inside the container if you forget `COPY --from=builder /app/config/casbin_model.conf ...`?

<details>
<summary>Show solution</summary>

The app crashes immediately at boot with `init casbin synced enforcer: open /app/config/casbin_model.conf: no such file or directory` because the clean `alpine:3.20` runtime stage only holds your compiled binary! A clean alternative is Go's `//go:embed casbin_model.conf` combined with `model.NewModelFromString(confText)`.

</details>

### Challenge 2: Inspecting `casbin_rule` Rows Directly in PostgreSQL
What 1-line `docker compose exec` command displays all persisted `p` and `g` policy rows stored in PostgreSQL?

<details>
<summary>Show solution</summary>

```bash
docker compose exec postgres psql -U app -d casbin_app -c "SELECT id, ptype, v0, v1, v2, v3, v4 FROM casbin_rule ORDER BY ptype, id;"
```

You will see every seeded policy plus `alice`'s explicit `deny` row stored durably in PostgreSQL!

</details>

---

**Previous part:** [Part 6 - Gin AuthZ Middleware & Admin Role/Policy API](/en/blog/casbin-dasar-06-gin-middleware-authz-multi-tenant-rbac-api) | **Next part:** [Part 8 - Production Ready Casbin: Multi-Pod Redis Watcher, Table-Driven Unit Tests, Performance, & Security Checklist](/en/blog/casbin-dasar-08-scaling-redis-watcher-testing-security-checklist)
