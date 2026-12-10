---
title: "Step-by-Step Signing & Verifying Your First JWT in Golang (golang-jwt/jwt/v5)"
---

# Step-by-Step Signing & Verifying Your First JWT in Golang (`golang-jwt/jwt/v5`)

Now that you understand the `Header.Payload.Signature` structure, let's write real, runnable Golang code! In this part, we will create a Go project from scratch, install the industry-standard **`github.com/golang-jwt/jwt/v5`** library, generate a strong secret key, sign our first JWT with custom claims, and strictly verify it (including protection against algorithm-confusion attacks).

## 1. Prerequisites & Project Setup

Make sure you have **Go 1.22+** installed (`go version`). Let's initialize a clean workspace:

```bash
mkdir jwt-go-lab
cd jwt-go-lab
go mod init jwt-go-lab
go get github.com/golang-jwt/jwt/v5
```

> **Note:** Always use `github.com/golang-jwt/jwt/v5` (NOT the abandoned legacy `dgrijalva/jwt-go` package, which has unpatched security advisories).

## 2. Generating a Strong `HS256` Secret Key

Never hardcode weak strings like `"secret"` or `"mykey123"`! For HMAC-SHA256 (`HS256`), RFC 7518 requires a key of at least **256 bits (32 random bytes)**. Generate one using OpenSSL or Go:

```bash
# Option 1: OpenSSL (produces 64 hex chars = 32 random bytes)
openssl rand -hex 32
```

Store it in an environment variable (`JWT_SECRET`) rather than committing it into Git.

## 3. Creating a Reusable `internal/token/jwt.go` Package

Let's design a clean `Manager` struct with custom claims (`AccessClaims`) that embeds `jwt.RegisteredClaims`.

Create `internal/token/jwt.go`:

```go
package token

import (
	"errors"
	"fmt"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

var (
	ErrInvalidToken = errors.New("invalid or malformed token")
	ErrExpiredToken = errors.New("token has expired")
)

type AccessClaims struct {
	Role  string `json:"role"`
	Email string `json:"email"`
	jwt.RegisteredClaims
}

type Manager struct {
	secretKey []byte
	issuer    string
	audience  string
	ttl       time.Duration
}

func NewManager(secret string, issuer, audience string, ttl time.Duration) (*Manager, error) {
	if len(secret) < 32 {
		return nil, errors.New("JWT secret must be at least 32 characters")
	}
	return &Manager{
		secretKey: []byte(secret),
		issuer:    issuer,
		audience:  audience,
		ttl:       ttl,
	}, nil
}

// Sign creates a signed HS256 JWT string for a user.
func (m *Manager) Sign(userID, email, role string) (string, error) {
	now := time.Now().UTC()

	claims := AccessClaims{
		Role:  role,
		Email: email,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			Issuer:    m.issuer,
			Audience:  jwt.ClaimStrings{m.audience},
			IssuedAt:  jwt.NewNumericDate(now),
			NotBefore: jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(m.ttl)),
		},
	}

	t := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := t.SignedString(m.secretKey)
	if err != nil {
		return "", fmt.Errorf("sign jwt: %w", err)
	}
	return signed, nil
}

// Verify parses and validates the signature, algorithm, exp, iss, and aud.
func (m *Manager) Verify(tokenString string) (*AccessClaims, error) {
	claims := &AccessClaims{}

	parsed, err := jwt.ParseWithClaims(
		tokenString,
		claims,
		func(t *jwt.Token) (any, error) {
			// Guard against algorithm confusion attacks!
			if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
				return nil, fmt.Errorf("unexpected signing method: %v", t.Header["alg"])
			}
			return m.secretKey, nil
		},
		// Strict validation options provided by golang-jwt/jwt/v5
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
		jwt.WithIssuer(m.issuer),
		jwt.WithAudience(m.audience),
		jwt.WithExpirationRequired(),
		jwt.WithLeeway(5*time.Second),
	)

	if err != nil {
		if errors.Is(err, jwt.ErrTokenExpired) {
			return nil, ErrExpiredToken
		}
		return nil, fmt.Errorf("%w: %v", ErrInvalidToken, err)
	}

	if !parsed.Valid {
		return nil, ErrInvalidToken
	}

	return claims, nil
}
```

### Why Every Single Parser Option Above Matters

| Option | Security Protection |
|---|---|
| `jwt.WithValidMethods([]string{"HS256"})` | Blocks `"alg": "none"` and RS256-to-HS256 downgrade attacks |
| `jwt.WithIssuer(m.issuer)` | Rejects tokens minted by another service |
| `jwt.WithAudience(m.audience)` | Rejects tokens intended for a different API |
| `jwt.WithExpirationRequired()` | Rejects tokens that omit the `exp` claim |
| `jwt.WithLeeway(5 * time.Second)` | Tolerates tiny clock drift between servers |

## 4. Running Your First Sign & Verify Program

Create `cmd/demo/main.go`:

```go
package main

import (
	"errors"
	"fmt"
	"log"
	"strings"
	"time"

	"jwt-go-lab/internal/token"
)

func main() {
	secret := "super-long-random-secret-key-at-least-32-bytes-demo"
	mgr, err := token.NewManager(secret, "auth.myapp.local", "todo-api", 2*time.Second)
	if err != nil {
		log.Fatal(err)
	}

	// 1. Sign a token
	jwtStr, err := mgr.Sign("usr-42", "alya@example.com", "admin")
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println("Generated JWT:\n", jwtStr)

	// 2. Verify valid token
	claims, err := mgr.Verify(jwtStr)
	if err != nil {
		log.Fatal("expected valid token:", err)
	}
	fmt.Printf("\nVerified OK! sub=%s email=%s role=%s exp=%s\n",
		claims.Subject, claims.Email, claims.Role, claims.ExpiresAt.Time.Format(time.RFC3339))

	// 3. Simulate tampering with the payload (flip 1 character)
	parts := strings.Split(jwtStr, ".")
	tampered := parts[0] + "." + parts[1] + "X." + parts[2]
	if _, err := mgr.Verify(tampered); err != nil {
		fmt.Println("\nTampered token rejected as expected:", err)
	}

	// 4. Simulate expired token (wait past TTL + 5s leeway)
	fmt.Println("\nWaiting 8 seconds for token to expire...")
	time.Sleep(8 * time.Second)
	if _, err := mgr.Verify(jwtStr); errors.Is(err, token.ErrExpiredToken) {
		fmt.Println("Expired token rejected cleanly:", err)
	}
}
```

Run it from your terminal:

```bash
go run ./cmd/demo
```

Expected output:

```text
Generated JWT:
 eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYWRtaW4i...

Verified OK! sub=usr-42 email=alya@example.com role=admin exp=2026-12-11T06:20:02Z

Tampered token rejected as expected: invalid or malformed token: ...

Waiting 8 seconds for token to expire...
Expired token rejected cleanly: token has expired
```

## 5. Official References

- [golang-jwt/jwt/v5 Official Documentation](https://pkg.go.dev/github.com/golang-jwt/jwt/v5)
- [golang-jwt Parser Options Guide](https://golang-jwt.github.io/jwt/usage/parse/)

---

## Mini Challenges

### Challenge 1: Adding a Unique `jti` (JWT ID) Claim
Modify `Sign()` so every generated token includes a random 16-byte hex `ID` (`jti`) using Go's standard `crypto/rand` package (no external UUID library required).

<details>
<summary>Show solution</summary>

```go
import (
	"crypto/rand"
	"encoding/hex"
)

func generateJTI() (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

// Inside Sign():
jti, err := generateJTI()
if err != nil {
	return "", err
}
// Then set ID: jti inside jwt.RegisteredClaims
```

</details>

### Challenge 2: Why Not `jwt.MapClaims`?
`golang-jwt/jwt/v5` also supports `jwt.MapClaims` (`map[string]any`). Why is defining a typed struct (`AccessClaims`) embedding `jwt.RegisteredClaims` safer in production Go services?

<details>
<summary>Show solution</summary>

With `jwt.MapClaims`, every field requires manual type assertions (`claims["role"].(string)`), which can panic at runtime if a claim is missing or has an unexpected type (such as JSON numbers decoding as `float64`). A typed struct embedding `jwt.RegisteredClaims` gives compile-time type safety, automatic standard-claim parsing (`exp`, `iat`, `iss`, `aud`), and cleaner middleware code.

</details>

---

**Previous part:** [Part 1 - Introduction to JWT from Scratch](/en/blog/jwt-go-01-pengenalan-struktur-jwt-session) | **Next part:** [Part 3 - Step-by-Step Register, Login (`bcrypt`), `HttpOnly` Cookies, & Auth/Role Middleware in Golang](/en/blog/jwt-go-03-login-middleware-httponly-cookie)
