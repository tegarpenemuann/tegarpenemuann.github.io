---
title: "Step-by-Step Proyek Casbin (4/4): Wiring main.go, Uji Jalan Lokal, Multi-Stage Dockerfile, & Simulasi Live curl"
---

# Step-by-Step Proyek Casbin (4/4): Wiring `main.go`, Uji Jalan Lokal, Multi-Stage `Dockerfile`, & Simulasi Live `curl`

Saatnya menyelesaikan 3 file terakhir (`project_handler.go`, `router.go`, dan `cmd/api/main.go`), menjalankan aplikasi kita secara lokal, mem-build Docker image, lalu **membuktikan langsung lewat `curl`** bagaimana Multi-Tenant RBAC, Deny-Override, dan perubahan role *real-time* bekerja!

## 1. Step 1: Buat `internal/delivery/http/project_handler.go` & `router.go`

Buat `internal/delivery/http/project_handler.go`:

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

Buat `internal/delivery/http/router.go` (perhatikan `/healthz` publik, `/me/permissions` hanya butuh AuthN, sedangkan semua route `/projects` dan `/admin/*` dilindungi **AuthN + Casbin AuthZ**!):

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
		// User yang sudah login selalu boleh mengecek izin miliknya sendiri
		authGroup.GET("/me/permissions", adminHandler.MyPermissions)

		// Seluruh endpoint di bawah ini dijaga ketat oleh Casbin!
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

## 2. Step 2: Entrypoint `cmd/api/main.go` & Uji Jalan Lokal

Buat `cmd/api/main.go`:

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

Jalankan aplikasi secara lokal sekarang (pastikan PostgreSQL Bagian 4 sudah menyala!):

```bash
go mod tidy
go run ./cmd/api
```

## 3. Step 3: Uji Live 4 Skenario Hak Akses dengan `curl`!

Buka terminal kedua dan jalankan skenario nyata berikut satu per satu:

```bash
# Skenario 1: alice (admin di tenant_a) -> BUAT project di tenant_a -> 201 Created!
curl -i -X POST http://localhost:8080/api/v1/projects \
  -H "Content-Type: application/json" \
  -H "X-User-ID: alice" -H "X-Tenant-ID: tenant_a" \
  -d '{"name":"Migrasi Cloud Q4"}'

# Skenario 2: alice (hanya viewer di tenant_b) -> COBA buat project di tenant_b -> 403 Forbidden!
curl -i -X POST http://localhost:8080/api/v1/projects \
  -H "Content-Type: application/json" \
  -H "X-User-ID: alice" -H "X-Tenant-ID: tenant_b" \
  -d '{"name":"Project Ilegal"}'

# Skenario 3: bob (editor di tenant_a) -> cek izin UI-nya via /me/permissions
curl http://localhost:8080/api/v1/me/permissions \
  -H "X-User-ID: bob" -H "X-Tenant-ID: tenant_a"

# Skenario 4: DENY-OVERRIDE LIVE!
# superadmin memblokir khusus alice dari DELETE di tenant_a TANPA mencopot role admin-nya!
curl -i -X POST http://localhost:8080/api/v1/admin/policies \
  -H "Content-Type: application/json" \
  -H "X-User-ID: superadmin" -H "X-Tenant-ID: tenant_a" \
  -d '{"subject":"alice","domain":"tenant_a","object":"/api/v1/projects/:id","action":"DELETE","effect":"deny"}'

# Detik itu juga, alice langsung dapat 403 saat mencoba DELETE project!
curl -i -X DELETE http://localhost:8080/api/v1/projects/123 \
  -H "X-User-ID: alice" -H "X-Tenant-ID: tenant_a"
```

## 4. Step 4: Multi-Stage `Dockerfile` & Jalankan Full di `docker-compose.yml`

Buat `Dockerfile` (jangan lupa menyalin folder `config/` agar `config/casbin_model.conf` ikut terbawa ke container!):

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

Tambahkan service `api` ke `docker-compose.yml`:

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

Jalankan penuh dengan `docker compose up -d --build`!

## 5. Referensi Dokumentasi Resmi

- [Casbin Official Documentation - Enforcers & SyncedEnforcer](https://casbin.org/docs/enforcers)
- [Docker Multi-Stage Builds for Go](https://docs.docker.com/build/building/multi-stage/)

---

## Tantangan Mini

### Tantangan 1: Kenapa Kita Harus Menyalin `config/casbin_model.conf` di `Dockerfile`?
Apa pesan error yang muncul saat menjalankan container Docker jika baris `COPY --from=builder /app/config/casbin_model.conf ...` lupa ditulis?

<details>
<summary>Lihat solusi</summary>

Aplikasi akan langsung gagal start dengan error `init casbin synced enforcer: open /app/config/casbin_model.conf: no such file or directory` karena stage `alpine:3.20` kosong dan hanya berisi binary hasil compile! Alternatif modern lainnya adalah memakai directive Go `//go:embed casbin_model.conf` lalu memuatnya via `model.NewModelFromString(confText)`.

</details>

### Tantangan 2: Mengintip Isi Tabel `casbin_rule` Langsung di PostgreSQL
Bagaimana perintah 1 baris `docker compose exec` untuk melihat seluruh baris policy `p` dan grouping `g` yang tersimpan di PostgreSQL?

<details>
<summary>Lihat solusi</summary>

```bash
docker compose exec postgres psql -U app -d casbin_app -c "SELECT id, ptype, v0, v1, v2, v3, v4 FROM casbin_rule ORDER BY ptype, id;"
```

Kamu akan melihat seluruh baris seed ditambah baris explicit `deny` milik `alice` tersimpan persisten di PostgreSQL!

</details>

---

**Bagian sebelumnya:** [Bagian 6 - Gin AuthZ Middleware & Admin Role/Policy API](/blog/casbin-dasar-06-gin-middleware-authz-multi-tenant-rbac-api) | **Bagian berikutnya:** [Bagian 8 - Production Ready Casbin: Redis Watcher Multi-Pod, Unit Test Table-Driven, Performa, & Checklist Keamanan](/blog/casbin-dasar-08-scaling-redis-watcher-testing-security-checklist)
