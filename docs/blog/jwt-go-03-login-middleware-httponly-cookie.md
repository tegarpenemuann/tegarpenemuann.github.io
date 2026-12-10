---
title: "Step-by-Step Endpoint Register, Login (bcrypt), HttpOnly Cookie, & Auth Middleware di Golang"
---

# Step-by-Step Endpoint Register, Login (`bcrypt`), `HttpOnly` Cookie, & Auth Middleware di Golang

Sekarang kita pasang `token.Manager` dari bagian 02 ke dalam **HTTP Server Golang** lengkap dengan:
1. `POST /api/register`: hash password aman dengan **`bcrypt`** (jangan pernah simpan password teks asli!).
2. `POST /api/login`: verifikasi password -> kirim JWT lewat **`HttpOnly; Secure; SameSite=Lax` Cookie** (aman dari pencurian XSS dibanding `localStorage`!).
3. **Auth Middleware & RBAC (`RequireRole`)**: melindungi `GET /api/me` dan `GET /api/admin/stats`.

## Langkah 1: Install Package `bcrypt` Resmi Go

```bash
go get golang.org/x/crypto/bcrypt
```

## Langkah 2: Membuat Auth Middleware & Role Guard (`internal/middleware/auth.go`)

```go
package middleware

import (
	"context"
	"net/http"

	"jwt-go-starter/internal/token"
)

type ctxKey string

const claimsKey ctxKey = "auth_claims"

func RequireAuth(mgr *token.Manager, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Baca JWT dari HttpOnly Cookie 'access_token'
		cookie, err := r.Cookie("access_token")
		if err != nil || cookie.Value == "" {
			http.Error(w, `{"error":"unauthorized: silakan login"}`, http.StatusUnauthorized)
			return
		}

		claims, err := mgr.Verify(cookie.Value)
		if err != nil {
			http.Error(w, `{"error":"unauthorized: token tidak valid atau kadaluwarsa"}`, http.StatusUnauthorized)
			return
		}

		// Simpan claims di context agar handler bisa membaca UserID & Role!
		ctx := context.WithValue(r.Context(), claimsKey, claims)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func RequireRole(allowedRole string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		claims := ClaimsFromContext(r.Context())
		if claims == nil || claims.Role != allowedRole {
			http.Error(w, `{"error":"forbidden: hak akses tidak mencukupi"}`, http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func ClaimsFromContext(ctx context.Context) *token.AccessClaims {
	c, _ := ctx.Value(claimsKey).(*token.AccessClaims)
	return c
}
```

## Langkah 3: Endpoint Register, Login (`Set-Cookie`), & Protected Routes (`cmd/api/main.go`)

```go
package main

import (
	"encoding/json"
	"log"
	"net/http"
	"os"
	"sync"
	"time"

	"golang.org/x/crypto/bcrypt"
	"jwt-go-starter/internal/middleware"
	"jwt-go-starter/internal/token"
)

type User struct {
	ID           string
	Email        string
	PasswordHash string
	Role         string
}

type Server struct {
	mu       sync.RWMutex
	users    map[string]User // key: email (di produksi pakai PostgreSQL!)
	tokenMgr *token.Manager
	isProd   bool
}

func (s *Server) handleRegister(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || len(body.Password) < 8 {
		http.Error(w, `{"error":"email valid & password min 8 karakter wajib diisi"}`, http.StatusBadRequest)
		return
	}

	// Hash password dengan bcrypt (cost 10-12 seimbang aman & cepat!)
	hash, err := bcrypt.GenerateFromPassword([]byte(body.Password), bcrypt.DefaultCost)
	if err != nil {
		http.Error(w, `{"error":"internal error"}`, http.StatusInternalServerError)
		return
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	if _, exists := s.users[body.Email]; exists {
		http.Error(w, `{"error":"email sudah terdaftar"}`, http.StatusConflict)
		return
	}

	user := User{
		ID:           "usr-" + time.Now().Format("150405"),
		Email:        body.Email,
		PasswordHash: string(hash),
		Role:         "member",
	}
	s.users[body.Email] = user

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(map[string]string{"id": user.ID, "email": user.Email})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, `{"error":"payload tidak valid"}`, http.StatusBadRequest)
		return
	}

	s.mu.RLock()
	user, exists := s.users[body.Email]
	s.mu.RUnlock()

	// Pesan error disamakan agar penyerang tidak bisa menebak email terdaftar (anti user enumeration!)
	if !exists || bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(body.Password)) != nil {
		http.Error(w, `{"error":"email atau password salah"}`, http.StatusUnauthorized)
		return
	}

	accessToken, err := s.tokenMgr.Generate(user.ID, user.Role)
	if err != nil {
		http.Error(w, `{"error":"gagal membuat token"}`, http.StatusInternalServerError)
		return
	}

	// Kirim JWT melalui HttpOnly Cookie (tidak bisa dicuri JavaScript XSS!)
	http.SetCookie(w, &http.Cookie{
		Name:     "access_token",
		Value:    accessToken,
		Path:     "/",
		HttpOnly: true,
		Secure:   s.isProd, // true di HTTPS produksi!
		SameSite: http.SameSiteLaxMode,
		MaxAge:   900, // 15 menit
	})

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"message": "login berhasil", "user_id": user.ID})
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	claims := middleware.ClaimsFromContext(r.Context())
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{
		"user_id": claims.Subject,
		"role":    claims.Role,
	})
}

func main() {
	secret := os.Getenv("JWT_SECRET")
	if secret == "" {
		secret = "dev-secret-minimal-32-karakter-ganti-di-produksi!!"
	}
	mgr, err := token.NewManager(secret, "todo-api", 15*time.Minute)
	if err != nil {
		log.Fatal(err)
	}

	srv := &Server{
		users:    make(map[string]User),
		tokenMgr: mgr,
		isProd:   os.Getenv("APP_ENV") == "production",
	}

	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/register", srv.handleRegister)
	mux.HandleFunc("POST /api/login", srv.handleLogin)
	mux.Handle("GET /api/me", middleware.RequireAuth(mgr, http.HandlerFunc(srv.handleMe)))
	mux.Handle("GET /api/admin/stats", middleware.RequireAuth(mgr,
		middleware.RequireRole("admin", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Write([]byte(`{"active_users":42}`))
		})),
	))

	log.Println("Server Auth JWT Go berjalan di http://localhost:8080")
	log.Fatal(http.ListenAndServe(":8080", mux))
}
```

## Langkah 4: Uji Step-by-Step Memakai `curl` (Dengan Cookie Jar `-c` & `-b`!)

```bash
# 1. Register akun baru
curl -i -X POST http://localhost:8080/api/register \
  -H "Content-Type: application/json" \
  -d '{"email":"alya@example.com","password":"Password123!"}'

# 2. Login dan simpan HttpOnly Cookie otomatis ke file cookies.txt (-c)
curl -i -c cookies.txt -X POST http://localhost:8080/api/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alya@example.com","password":"Password123!"}'

# 3. Akses endpoint terproteksi /api/me memakai cookies.txt (-b) -> 200 OK!
curl -i -b cookies.txt http://localhost:8080/api/me

# 4. Coba akses tanpa cookie -> 401 Unauthorized!
curl -i http://localhost:8080/api/me
```

## Referensi Dokumentasi Resmi

- [Go `golang.org/x/crypto/bcrypt` Docs](https://pkg.go.dev/golang.org/x/crypto/bcrypt)
- [OWASP: HttpOnly & SameSite Cookie Flags](https://owasp.org/www-community/HttpOnly)

## Challenge

### Challenge 1: Kenapa Kita Mengembalikan Pesan Sama `"email atau password salah"` Baik Saat Email Tidak Ada Maupun Password Salah?

Jelaskan jenis serangan yang dicegah oleh praktik ini.

<details>
<summary>Lihat solusi</summary>

Ini mencegah **User Enumeration Attack**! Jika server membedakan *"email tidak ditemukan"* vs *"password salah"*, penyerang bisa mengirim jutaan daftar email bocoran untuk memetakan akun mana saja yang terdaftar di aplikasimu.

</details>

### Challenge 2: Apa Perbedaan HTTP `401 Unauthorized` dan `403 Forbidden` pada Auth Middleware?

Kapan middleware Go kita mengembalikan `401` dan kapan mengembalikan `403`?

<details>
<summary>Lihat solusi</summary>

- **`401 Unauthorized` (Unauthenticated)**: identitas user tidak diketahui (cookie kosong, token kadaluwarsa, atau signature palsu) -> client harus login/refresh token.
- **`403 Forbidden` (Unauthorized Role/Ownership)**: identitas user sah dan terverifikasi (`role: member`), tetapi tidak punya izin untuk mengakses resource tertentu (misal endpoint `admin`).

</details>

## Ringkasan

- Selalu hash password dengan **`bcrypt`** dan kirim JWT web lewat **`HttpOnly; Secure; SameSite=Lax` Cookie**.
- Gunakan middleware `RequireAuth` + `RequireRole` dan teruskan `claims` secara aman lewat `context.Context`.

Lanjut ke [Step-by-Step Access Token Pendek + Refresh Token Rotation, Reuse Detection, & Logout Aman](/blog/jwt-go-04-refresh-token-rotation-logout).
