---
title: "Security: Password Hashing, JWT Access Token, dan Refresh Token"
---

# Security: Password Hashing, JWT Access Token, dan Refresh Token

Sistem autentikasi modern tidak cukup hanya mengeluarkan satu JWT berumur panjang. Jika token bocor, kamu tidak bisa mencabutnya sampai expired. Solusinya adalah pasangan **Access Token** berumur pendek (15 menit) dan **Refresh Token** berumur lebih panjang (7 hari) yang tersimpan dalam bentuk hash di PostgreSQL sehingga bisa dirotasi dan dicabut saat logout.

## Alur Access Token dan Refresh Token

1. Saat **Login**, server mengeluarkan `access_token` (15 menit) dan `refresh_token` (7 hari), menyimpan `SHA-256(refresh_token)` ke tabel `refresh_tokens`, serta menanamkan keduanya sebagai **HttpOnly Cookie** (untuk client web agar aman dari XSS) sekaligus mengembalikan JSON (untuk client mobile seperti Flutter, Kotlin, dan React Native).
2. Client web mengirim HttpOnly cookie otomatis (`withCredentials: true`), sedangkan client mobile mengirim header `Authorization: Bearer <access_token>` ke endpoint terproteksi (Profile & Todo).
3. Ketika `access_token` kedaluwarsa (`401 Unauthorized`), client memanggil `POST /api/v1/auth/refresh` (via HttpOnly cookie `refresh_token` di web, atau JSON body di mobile).
4. Server memvalidasi signature `refresh_token`, mencocokkan hash-nya di database, menandai token lama sebagai `revoked = true`, lalu menerbitkan pasangan token dan cookie baru (**Refresh Token Rotation**).
5. Saat **Logout**, server menandai `refresh_token` tersebut `revoked = true` dan menghapus HttpOnly cookie di browser sehingga sesi tidak bisa dipakai lagi.

## Password Hashing dengan `bcrypt`

Buat `pkg/security/password.go`:

```go
package security

import "golang.org/x/crypto/bcrypt"

func HashPassword(plain string) (string, error) {
	hashed, err := bcrypt.GenerateFromPassword([]byte(plain), bcrypt.DefaultCost)
	if err != nil {
		return "", err
	}
	return string(hashed), nil
}

func VerifyPassword(hash, plain string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(plain)) == nil
}
```

## Helper JWT dan Token Hashing (`pkg/security/jwt.go`)

Gunakan `github.com/golang-jwt/jwt/v5` dengan secret berbeda untuk Access Token dan Refresh Token, serta claim `token_type` agar Refresh Token tidak bisa disalahgunakan sebagai Access Token:

```go
package security

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

type TokenType string

const (
	TokenTypeAccess  TokenType = "access"
	TokenTypeRefresh TokenType = "refresh"
)

type Claims struct {
	UserID    uint      `json:"user_id"`
	Email     string    `json:"email"`
	TokenType TokenType `json:"token_type"`
	jwt.RegisteredClaims
}

type JWTManager struct {
	accessSecret  []byte
	refreshSecret []byte
	accessTTL     time.Duration
	refreshTTL    time.Duration
}

func NewJWTManager(accessSecret, refreshSecret string, accessTTL, refreshTTL time.Duration) *JWTManager {
	return &JWTManager{
		accessSecret:  []byte(accessSecret),
		refreshSecret: []byte(refreshSecret),
		accessTTL:     accessTTL,
		refreshTTL:    refreshTTL,
	}
}

func (m *JWTManager) GenerateAccessToken(userID uint, email string) (string, time.Time, error) {
	return m.generate(userID, email, TokenTypeAccess, m.accessSecret, m.accessTTL)
}

func (m *JWTManager) GenerateRefreshToken(userID uint, email string) (string, time.Time, error) {
	return m.generate(userID, email, TokenTypeRefresh, m.refreshSecret, m.refreshTTL)
}

func (m *JWTManager) generate(
	userID uint,
	email string,
	tokenType TokenType,
	secret []byte,
	ttl time.Duration,
) (string, time.Time, error) {
	now := time.Now().UTC()
	expiresAt := now.Add(ttl)

	claims := Claims{
		UserID:    userID,
		Email:     email,
		TokenType: tokenType,
		RegisteredClaims: jwt.RegisteredClaims{
			ID:        uuid.NewString(),
			Subject:   fmt.Sprintf("%d", userID),
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(expiresAt),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := token.SignedString(secret)
	return signed, expiresAt, err
}

func (m *JWTManager) ParseAccessToken(tokenStr string) (*Claims, error) {
	return m.parse(tokenStr, TokenTypeAccess, m.accessSecret)
}

func (m *JWTManager) ParseRefreshToken(tokenStr string) (*Claims, error) {
	return m.parse(tokenStr, TokenTypeRefresh, m.refreshSecret)
}

func (m *JWTManager) parse(tokenStr string, expectedType TokenType, secret []byte) (*Claims, error) {
	token, err := jwt.ParseWithClaims(tokenStr, &Claims{}, func(t *jwt.Token) (any, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("signing method tidak valid: %v", t.Header["alg"])
		}
		return secret, nil
	})
	if err != nil {
		return nil, err
	}

	claims, ok := token.Claims.(*Claims)
	if !ok || !token.Valid {
		return nil, errors.New("token tidak valid")
	}
	if claims.TokenType != expectedType {
		return nil, errors.New("tipe token tidak sesuai")
	}
	return claims, nil
}

func HashToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}
```

## Response Helper dan Auth Middleware Gin

Buat helper format JSON konsisten di `pkg/response/response.go`:

```go
package response

import "github.com/gin-gonic/gin"

type Envelope struct {
	Success bool   `json:"success"`
	Message string `json:"message"`
	Data    any    `json:"data,omitempty"`
	Error   any    `json:"error,omitempty"`
}

func OK(c *gin.Context, status int, message string, data any) {
	c.JSON(status, Envelope{
		Success: true,
		Message: message,
		Data:    data,
	})
}

func Err(c *gin.Context, status int, message string, detail any) {
	c.JSON(status, Envelope{
		Success: false,
		Message: message,
		Error:   detail,
	})
}
```

Lalu buat Auth Middleware di `internal/delivery/http/middleware/auth.go` yang membaca token dari header `Authorization: Bearer` (mobile/Swagger) atau fallback ke **HttpOnly Cookie `access_token`** (web/ReactTS):

```go
package middleware

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/username/go-todo-clean-api/pkg/response"
	"github.com/username/go-todo-clean-api/pkg/security"
)

const ContextUserIDKey = "auth_user_id"

func Auth(jwtMgr *security.JWTManager) gin.HandlerFunc {
	return func(c *gin.Context) {
		tokenStr := extractAccessToken(c)
		if tokenStr == "" {
			response.Err(c, http.StatusUnauthorized, "token otorisasi tidak ditemukan", nil)
			c.Abort()
			return
		}

		claims, err := jwtMgr.ParseAccessToken(tokenStr)
		if err != nil {
			response.Err(c, http.StatusUnauthorized, "access token tidak valid atau kedaluwarsa", nil)
			c.Abort()
			return
		}

		c.Set(ContextUserIDKey, claims.UserID)
		c.Next()
	}
}

func extractAccessToken(c *gin.Context) string {
	// 1. Prioritas header Authorization: Bearer (client mobile / Swagger)
	header := c.GetHeader("Authorization")
	parts := strings.SplitN(header, " ", 2)
	if len(parts) == 2 && strings.EqualFold(parts[0], "Bearer") && strings.TrimSpace(parts[1]) != "" {
		return strings.TrimSpace(parts[1])
	}

	// 2. Fallback HttpOnly Cookie (client web / ReactTS)
	if cookieToken, err := c.Cookie("access_token"); err == nil && strings.TrimSpace(cookieToken) != "" {
		return strings.TrimSpace(cookieToken)
	}
	return ""
}

func GetUserID(c *gin.Context) (uint, bool) {
	val, exists := c.Get(ContextUserIDKey)
	if !exists {
		return 0, false
	}
	id, ok := val.(uint)
	return id, ok
}
```

## Referensi Dokumentasi Resmi

- [Dokumentasi `golang-jwt/jwt/v5`](https://pkg.go.dev/github.com/golang-jwt/jwt/v5)
- [Dokumentasi `golang.org/x/crypto/bcrypt`](https://pkg.go.dev/golang.org/x/crypto/bcrypt)
- [Gin Custom Middleware](https://gin-gonic.com/docs/examples/custom-middleware/)

## Challenge

### Challenge 1: Uji Pemisahan Access Token vs Refresh Token

Buat unit test singkat di `pkg/security/jwt_test.go` yang memastikan token hasil `GenerateRefreshToken` akan ditolak jika diparse dengan `ParseAccessToken`.

<details>
<summary>Lihat solusi</summary>

```go
package security

import (
	"testing"
	"time"
)

func TestRefreshTokenRejectedAsAccessToken(t *testing.T) {
	mgr := NewJWTManager("access-secret-123", "refresh-secret-456", 15*time.Minute, 24*time.Hour)

	refreshToken, _, err := mgr.GenerateRefreshToken(1, "user@example.com")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if _, err := mgr.ParseAccessToken(refreshToken); err == nil {
		t.Fatal("refresh token seharusnya ditolak oleh ParseAccessToken")
	}
}
```

</details>

### Challenge 2: Kenapa Refresh Token di Database Disimpan sebagai Hash SHA-256?

Jelaskan mengapa kita memakai `SHA-256` (bukan plain text dan bukan `bcrypt`) untuk menyimpan refresh token di tabel `refresh_tokens`.

<details>
<summary>Lihat solusi</summary>

1. **Bukan plain text**: jika data tabel bocor, penyerang tidak bisa langsung menukar hash menjadi access token.
2. **SHA-256 alih-alih bcrypt**: JWT refresh token memiliki entropi tinggi dan ukurannya panjang (lebih dari 72 byte batas bcrypt), serta hash deterministik SHA-256 memungkinkan lookup langsung memakai index `WHERE token_hash = ?`.

</details>

## Ringkasan

- Password di-hash dengan `bcrypt` sebelum disimpan ke database.
- Access Token dan Refresh Token memakai secret dan `token_type` terpisah sehingga tidak bisa tertukar.
- `middleware.Auth` memverifikasi token dari header `Authorization: Bearer` maupun HttpOnly Cookie `access_token`, lalu menaruh `user_id` di `gin.Context`.

Lanjut ke [Implementasi Auth: Register, Login, Refresh Token, dan Logout](/blog/golang-clean-api-04-auth-register-login).
