---
title: "Security: Password Hashing, JWT Access Tokens, and Refresh Tokens"
---

# Security: Password Hashing, JWT Access Tokens, and Refresh Tokens

Issuing a single long-lived JWT is risky because leaked tokens cannot be revoked until they expire. The standard solution is pairing a short-lived **Access Token** (15 minutes) with a longer-lived **Refresh Token** (7 days) whose SHA-256 hash is tracked in PostgreSQL so it can be rotated and revoked on logout.

## Access Token and Refresh Token Flow

1. On **Login**, the server issues an `access_token` (15m) and a `refresh_token` (7d), stores `SHA-256(refresh_token)` in `refresh_tokens`, sets both as **HttpOnly Cookies** (for web clients to stay safe from XSS), and returns the JSON payload (for mobile clients like Flutter, Kotlin, and React Native).
2. Web clients send HttpOnly cookies automatically (`withCredentials: true`), while mobile clients send `Authorization: Bearer <access_token>` to protected endpoints (Profile and Todos).
3. Once `access_token` expires (`401 Unauthorized`), the client calls `POST /api/v1/auth/refresh` (via the `refresh_token` HttpOnly cookie on web, or JSON body on mobile).
4. The server validates the refresh token signature, checks its hash in PostgreSQL, marks the old token `revoked = true`, and issues a fresh pair of tokens and cookies (**Refresh Token Rotation**).
5. On **Logout**, the server marks the refresh token `revoked = true` and clears the browser's HttpOnly cookies so the session cannot be reused.

## Password Hashing with `bcrypt`

Create `pkg/security/password.go`:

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

## JWT Helper and Token Hashing (`pkg/security/jwt.go`)

Use `github.com/golang-jwt/jwt/v5` with distinct secrets and an explicit `token_type` claim so a refresh token can never be accepted as an access token:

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
			return nil, fmt.Errorf("unexpected signing method: %v", t.Header["alg"])
		}
		return secret, nil
	})
	if err != nil {
		return nil, err
	}

	claims, ok := token.Claims.(*Claims)
	if !ok || !token.Valid {
		return nil, errors.New("invalid token")
	}
	if claims.TokenType != expectedType {
		return nil, errors.New("unexpected token type")
	}
	return claims, nil
}

func HashToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}
```

## Response Envelope and Gin Auth Middleware

Create a consistent JSON response helper in `pkg/response/response.go`:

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

Then create the Gin auth middleware in `internal/delivery/http/middleware/auth.go`, reading the token from either the `Authorization: Bearer` header (mobile/Swagger) or the **`access_token` HttpOnly Cookie** (web/ReactTS):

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
			response.Err(c, http.StatusUnauthorized, "authorization token not provided", nil)
			c.Abort()
			return
		}

		claims, err := jwtMgr.ParseAccessToken(tokenStr)
		if err != nil {
			response.Err(c, http.StatusUnauthorized, "invalid or expired access token", nil)
			c.Abort()
			return
		}

		c.Set(ContextUserIDKey, claims.UserID)
		c.Next()
	}
}

func extractAccessToken(c *gin.Context) string {
	// 1. Prefer Authorization: Bearer header (mobile clients / Swagger)
	header := c.GetHeader("Authorization")
	parts := strings.SplitN(header, " ", 2)
	if len(parts) == 2 && strings.EqualFold(parts[0], "Bearer") && strings.TrimSpace(parts[1]) != "" {
		return strings.TrimSpace(parts[1])
	}

	// 2. Fallback to HttpOnly Cookie (web clients / ReactTS)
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

## Official Documentation

- [`golang-jwt/jwt/v5` Package Docs](https://pkg.go.dev/github.com/golang-jwt/jwt/v5)
- [`golang.org/x/crypto/bcrypt` Docs](https://pkg.go.dev/golang.org/x/crypto/bcrypt)
- [Gin Custom Middleware](https://gin-gonic.com/docs/examples/custom-middleware/)

## Challenges

### Challenge 1: Verify Access vs Refresh Token Isolation

Write a unit test in `pkg/security/jwt_test.go` asserting that a token generated by `GenerateRefreshToken` is rejected by `ParseAccessToken`.

<details>
<summary>Show solution</summary>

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
		t.Fatal("expected refresh token to be rejected by ParseAccessToken")
	}
}
```

</details>

### Challenge 2: Why Hash Refresh Tokens with SHA-256?

Explain why `SHA-256` is preferred over both plaintext and `bcrypt` for storing refresh tokens in PostgreSQL.

<details>
<summary>Show solution</summary>

1. **Not plaintext**: leaked database rows cannot be replayed directly to mint new access tokens.
2. **SHA-256 over bcrypt**: JWT refresh tokens have high entropy and exceed bcrypt's 72-byte limit, and deterministic SHA-256 hashing allows fast indexed lookups via `WHERE token_hash = ?`.

</details>

## Summary

- User passwords are hashed with `bcrypt` before persistence.
- Access and refresh tokens use distinct signing secrets and `token_type` claims so they cannot be confused.
- `middleware.Auth` verifies tokens from either `Authorization: Bearer` or the `access_token` HttpOnly Cookie and stores `user_id` on `gin.Context`.

Next: [Implementing Auth: Register, Login, Refresh Token, and Logout](/en/blog/golang-clean-api-04-auth-register-login).
