---
title: "API Documentation with Swaggo Swagger and Dependency Wiring in main.go"
---

# API Documentation with Swaggo Swagger and Dependency Wiring in main.go

In this part we wire every Clean Architecture layer cleanly inside `cmd/api/main.go` using explicit constructor injection, add graceful shutdown, and generate interactive OpenAPI/Swagger documentation with **Swaggo (`swag`)** and **`gin-swagger`**.

## Installing the Swaggo CLI

Install `swag` to scan Go doc comments and output OpenAPI specs into `docs/`:

```bash
go install github.com/swaggo/swag/cmd/swag@latest
swag --version
```

## Full Wiring and Swagger Annotations in `cmd/api/main.go`

Add top-level Swagger annotations above `func main()`, including `@securityDefinitions.apikey BearerAuth` so developers can paste their JWT Access Token into Swagger UI's **Authorize** button:

```go
package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"

	_ "github.com/username/go-todo-clean-api/docs"
	"github.com/username/go-todo-clean-api/internal/config"
	"github.com/username/go-todo-clean-api/internal/database"
	"github.com/username/go-todo-clean-api/internal/delivery/http/handler"
	"github.com/username/go-todo-clean-api/internal/delivery/http/middleware"
	"github.com/username/go-todo-clean-api/internal/repository"
	"github.com/username/go-todo-clean-api/internal/usecase"
	"github.com/username/go-todo-clean-api/pkg/security"
	"github.com/username/go-todo-clean-api/pkg/storage"
)

// @title                       Go Clean Todo & Auth API
// @version                     1.0
// @description                 REST API with Todo CRUD, JWT Auth + Refresh Token Rotation, and Profile Avatar Upload.
// @host                        localhost:8080
// @BasePath                    /
// @securityDefinitions.apikey  BearerAuth
// @in                          header
// @name                        Authorization
// @description                 Use format: Bearer {access_token}
func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("failed to load config: %v", err)
	}

	if cfg.AppEnv == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	db, err := database.NewPostgres(cfg.DSN(), cfg.AppEnv == "production")
	if err != nil {
		log.Fatalf("failed to connect database: %v", err)
	}

	// Security & Storage
	jwtMgr := security.NewJWTManager(
		cfg.JWTAccessSecret,
		cfg.JWTRefreshSecret,
		cfg.AccessTTL(),
		cfg.RefreshTTL(),
	)
	imgStorage := storage.NewLocalImageStorage(cfg.UploadDir, cfg.MaxUploadMB)

	// Repositories
	userRepo := repository.NewUserRepository(db)
	tokenRepo := repository.NewRefreshTokenRepository(db)
	todoRepo := repository.NewTodoRepository(db)

	// Usecases
	authUC := usecase.NewAuthUsecase(userRepo, tokenRepo, jwtMgr)
	profileUC := usecase.NewProfileUsecase(userRepo, imgStorage)
	todoUC := usecase.NewTodoUsecase(todoRepo)

	// Handlers
	authHandler := handler.NewAuthHandler(authUC, cfg.AppEnv == "production")
	profileHandler := handler.NewProfileHandler(profileUC)
	todoHandler := handler.NewTodoHandler(todoUC)

	// Router
	r := gin.New()
	r.Use(gin.Logger(), gin.Recovery())
	r.Use(cors.New(cors.Config{
		AllowOrigins:     []string{"http://localhost:5173"},
		AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Authorization"},
		AllowCredentials: true, // required so browsers send HttpOnly Cookies
		MaxAge:           12 * time.Hour,
	}))
	r.MaxMultipartMemory = cfg.MaxUploadMB << 20

	// Serve uploaded avatar images
	r.Static("/uploads", cfg.UploadDir)

	// Health check & Swagger UI
	r.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})
	r.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))

	v1 := r.Group("/api/v1")
	{
		auth := v1.Group("/auth")
		{
			auth.POST("/register", authHandler.Register)
			auth.POST("/login", authHandler.Login)
			auth.POST("/refresh", authHandler.Refresh)
			auth.POST("/logout", authHandler.Logout)
		}

		protected := v1.Group("")
		protected.Use(middleware.Auth(jwtMgr))
		{
			protected.GET("/profile", profileHandler.GetProfile)
			protected.PUT("/profile", profileHandler.UpdateProfile)
			protected.DELETE("/profile/avatar", profileHandler.DeleteAvatar)

			todos := protected.Group("/todos")
			{
				todos.POST("", todoHandler.Create)
				todos.GET("", todoHandler.List)
				todos.GET("/:id", todoHandler.GetByID)
				todos.PUT("/:id", todoHandler.Update)
				todos.DELETE("/:id", todoHandler.Delete)
			}
		}
	}

	srv := &http.Server{
		Addr:              ":" + cfg.AppPort,
		Handler:           r,
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		log.Printf("API listening on http://localhost:%s", cfg.AppPort)
		log.Printf("Swagger UI: http://localhost:%s/swagger/index.html", cfg.AppPort)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server error: %v", err)
		}
	}()

	// Graceful shutdown on SIGINT / SIGTERM
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		log.Fatalf("server forced to shutdown: %v", err)
	}
	log.Println("Server exited cleanly.")
}
```

## Generating Swagger Docs and Testing End-to-End

Generate the OpenAPI spec with Swaggo and start the server:

```bash
swag init -g cmd/api/main.go -o docs
go run ./cmd/api
```

Open `http://localhost:8080/swagger/index.html` and walk through the full flow:

1. Call `POST /api/v1/auth/register` to create an account and copy `access_token` and `refresh_token`.
2. Click **Authorize** in Swagger UI and enter `Bearer <access_token>`.
3. Call `PUT /api/v1/profile` to upload an avatar image, then view `http://localhost:8080/uploads/avatars/...` in your browser.
4. Test `POST`, `GET`, `PUT`, and `DELETE /api/v1/todos`.
5. Call `POST /api/v1/auth/refresh` to rotate tokens and verify reusing the old refresh token is rejected.

## Official Documentation

- [Swaggo (`swag`) Repository](https://github.com/swaggo/swag)
- [`gin-swagger` Repository](https://github.com/swaggo/gin-swagger)
- [Gin Graceful Restart or Stop](https://gin-gonic.com/docs/examples/graceful-restart-or-stop/)

## Challenges

### Challenge 1: Disable Swagger UI in Production

Guard the `/swagger/*any` route in `cmd/api/main.go` so it is only mounted when `cfg.AppEnv != "production"`.

<details>
<summary>Show solution</summary>

```go
if cfg.AppEnv != "production" {
	r.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))
}
```

</details>

### Challenge 2: Refresh Swagger Docs After Adding a New Endpoint

List the exact steps to make a newly added endpoint (such as `PATCH /api/v1/todos/:id/toggle`) appear in Swagger UI.

<details>
<summary>Show solution</summary>

1. Add Swaggo comment annotations (`@Summary`, `@Tags`, `@Security BearerAuth`, `@Param`, `@Success`, `@Router /api/v1/todos/{id}/toggle [patch]`) above the handler method.
2. Re-run `swag init -g cmd/api/main.go -o docs` (or `make swagger`).
3. Restart the API server and refresh `/swagger/index.html`.

</details>

## Summary

- All dependencies are assembled transparently in `cmd/api/main.go` from bottom layers (DB, storage) up to HTTP handlers.
- Swaggo generates interactive OpenAPI docs including `multipart/form-data` uploads and `BearerAuth`.
- Graceful shutdown ensures in-flight HTTP requests finish cleanly before process exit.

Next: [Dockerizing the Go App, Usecase Unit Testing, and Production Checklist](/en/blog/golang-clean-api-08-docker-testing-deploy).
