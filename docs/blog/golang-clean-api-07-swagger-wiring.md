---
title: "Dokumentasi API dengan Swaggo Swagger dan Dependency Injection di main.go"
---

# Dokumentasi API dengan Swaggo Swagger dan Dependency Injection di main.go

Di bagian ini kita menyatukan seluruh lapisan Clean Architecture di `cmd/api/main.go` (dependency injection manual yang bersih dan transparan) serta menghasilkan dokumentasi interaktif OpenAPI/Swagger menggunakan **Swaggo (`swag`)** dan **`gin-swagger`**.

## Install CLI Swaggo

Install binary `swag` untuk memindai anotasi komentar Go menjadi spesifikasi OpenAPI di folder `docs/`:

```bash
go install github.com/swaggo/swag/cmd/swag@latest
swag --version
```

## Wiring Lengkap dan Anotasi Swagger di `cmd/api/main.go`

Tambahkan anotasi global Swagger di atas `func main()`, termasuk `@securityDefinitions.apikey BearerAuth` agar pengguna bisa menempelkan JWT Access Token lewat tombol **Authorize** di Swagger UI:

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
// @description                 REST API Todo CRUD, JWT Auth + Refresh Token, dan Update Profile dengan Avatar.
// @host                        localhost:8080
// @BasePath                    /
// @securityDefinitions.apikey  BearerAuth
// @in                          header
// @name                        Authorization
// @description                 Masukkan format: Bearer {access_token}
func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("gagal memuat config: %v", err)
	}

	if cfg.AppEnv == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	db, err := database.NewPostgres(cfg.DSN(), cfg.AppEnv == "production")
	if err != nil {
		log.Fatalf("gagal konek database: %v", err)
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
		AllowCredentials: true, // wajib true agar HttpOnly Cookie terkirim dari browser
		MaxAge:           12 * time.Hour,
	}))
	r.MaxMultipartMemory = cfg.MaxUploadMB << 20

	// Serve file avatar yang sudah diupload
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
		log.Printf("API berjalan di http://localhost:%s", cfg.AppPort)
		log.Printf("Swagger UI: http://localhost:%s/swagger/index.html", cfg.AppPort)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server error: %v", err)
		}
	}()

	// Graceful shutdown saat menerima SIGINT / SIGTERM
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		log.Fatalf("gagal shutdown server: %v", err)
	}
	log.Println("Server berhenti dengan rapi.")
}
```

## Generate Swagger dan Uji End-to-End

Jalankan perintah generate docs Swaggo lalu jalankan server:

```bash
swag init -g cmd/api/main.go -o docs
go run ./cmd/api
```

Buka browser ke `http://localhost:8080/swagger/index.html`, lalu uji alur lengkap langsung dari Swagger UI:

1. Panggil `POST /api/v1/auth/register` untuk membuat akun dan salin `access_token` serta `refresh_token`.
2. Klik tombol **Authorize** di kanan atas Swagger UI, lalu isi `Bearer <access_token>`.
3. Uji `PUT /api/v1/profile` untuk mengunggah file gambar avatar, lalu buka URL `http://localhost:8080/uploads/avatars/...` di browser.
4. Uji `POST`, `GET`, `PUT`, dan `DELETE /api/v1/todos`.
5. Uji `POST /api/v1/auth/refresh` untuk mendapatkan pasangan token baru, lalu pastikan refresh token lama otomatis ditolak jika dicoba lagi.

## Akses API dari Flutter / Perangkat Fisik (Satu IP LAN)

Server sudah di-bind ke `:` + `APP_PORT` (`0.0.0.0:8080`), artinya menerima koneksi dari semua network interface (bukan hanya `localhost`). Supaya aplikasi Flutter (HP fisik/emulator) bisa mengakses API Go lewat **satu IP address yang sama**:

1. **Pastikan bind ke semua interface**: konfigurasi `Addr: ":" + cfg.AppPort` sudah benar (setara `0.0.0.0`). Jangan ubah ke `localhost:8080`.
2. **Cek IP LAN PC kamu** (Windows):
   ```powershell
   ipconfig
   ```
   Catat `IPv4 Address`, misalnya `192.168.1.10`.
3. **Izinkan port di firewall Windows** (sekali saja):
   ```powershell
   netsh advfirewall firewall add rule name="Go API 8080" dir=in action=allow protocol=TCP localport=8080
   ```
4. **Jalankan Flutter dengan base URL ke IP tersebut**:
   ```bash
   flutter run --dart-define=API_BASE_URL=http://192.168.1.10:8080
   ```

Catatan per target:
- **HP fisik (Android/iOS)**: pakai IP LAN PC (`http://192.168.1.10:8080`) dan pastikan satu jaringan Wi‑Fi dengan PC.
- **Android Emulator (AVD)**: host PC = `http://10.0.2.2:8080`.
- **iOS Simulator**: bisa pakai `http://localhost:8080`.
- **Alternatif Android via USB**: `adb reverse tcp:8080 tcp:8080`, lalu pakai `http://localhost:8080`.

> Catatan: CORS relevan untuk frontend web (browser). Client mobile native seperti Flutter tidak dibatasi CORS browser, tetapi server tetap harus bisa dijangkau lewat jaringan.

## Referensi Dokumentasi Resmi

- [Repository Swaggo (`swag`)](https://github.com/swaggo/swag)
- [Repository `gin-swagger`](https://github.com/swaggo/gin-swagger)
- [Gin Graceful Shutdown](https://gin-gonic.com/docs/examples/graceful-restart-or-stop/)

## Challenge

### Challenge 1: Sembunyikan Swagger UI di Mode Production

Ubah pendaftaran rute `/swagger/*any` di `cmd/api/main.go` agar hanya aktif ketika `cfg.AppEnv != "production"`.

<details>
<summary>Lihat solusi</summary>

```go
if cfg.AppEnv != "production" {
	r.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))
}
```

</details>

### Challenge 2: Perbarui Dokumentasi Swagger Setelah Menambah Endpoint Baru

Sebutkan langkah agar endpoint baru (misalnya `PATCH /api/v1/todos/:id/toggle`) langsung muncul di Swagger UI.

<details>
<summary>Lihat solusi</summary>

1. Tambahkan blok komentar anotasi Swaggo (`@Summary`, `@Tags`, `@Security BearerAuth`, `@Param`, `@Success`, `@Router /api/v1/todos/{id}/toggle [patch]`) tepat di atas method handler.
2. Jalankan ulang `swag init -g cmd/api/main.go -o docs` (atau `make swagger`).
3. Restart server dan refresh halaman `/swagger/index.html`.

</details>

## Ringkasan

- Seluruh dependency dirakit di satu titik (`cmd/api/main.go`) dari lapisan terbawah (DB, storage) ke lapisan teratas (handler, router).
- Swaggo menghasilkan dokumentasi OpenAPI otomatis dari komentar handler, termasuk dukungan upload `multipart/form-data` dan autentikasi `BearerAuth`.
- Graceful shutdown menjaga request yang sedang diproses selesai dengan aman sebelum server berhenti.

Lanjut ke [Dockerize Aplikasi Go, Unit Testing Usecase, dan Checklist Produksi](/blog/golang-clean-api-08-docker-testing-deploy).
