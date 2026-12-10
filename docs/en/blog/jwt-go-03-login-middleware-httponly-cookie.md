---
title: "Step-by-Step Register, Login (bcrypt), HttpOnly Cookies, & Auth/Role Middleware in Golang"
---

# Step-by-Step Register, Login (`bcrypt`), `HttpOnly` Cookies, & Auth/Role Middleware in Golang

In Part 2, we built a reusable `token.Manager` in Go. Now let's turn it into a real HTTP API with **Register**, **Login (`bcrypt` password hashing)**, **secure `HttpOnly` Cookies**, and **Authentication + Role-Based Access Control (RBAC) Middleware** using Go's standard `net/http` router (`Go 1.22+` method routing).

## 1. Installing `bcrypt`

Never store plaintext passwords or fast hashes like MD5/SHA256 in your database. Use **`golang.org/x/crypto/bcrypt`** (or Argon2id), which intentionally adds computational cost and a per-password random salt:

```bash
go get golang.org/x/crypto/bcrypt
```

## 2. Architecture of Our Auth Server

```mermaid
flowchart LR
    C["Browser / Client"] -->|"POST /auth/register"| R["Register Handler (bcrypt hash)"]
    C -->|"POST /auth/login"| L["Login Handler (Set HttpOnly Cookie)"]
    C -->|"GET /api/me (Cookie)"| M1["RequireAuth Middleware"]
    M1 -->|"context.WithValue(claims)"| P["Profile Handler"]
    C -->|"GET /api/admin/stats"| M2["RequireAuth -> RequireRole(admin)"]
    M2 --> A["Admin Handler"]
```

## 3. Step 1: Secure Auth & RBAC Middleware (`internal/middleware/auth.go`)

Our middleware will read the JWT from the **`access_token` `HttpOnly` Cookie** first, and optionally fall back to `Authorization: Bearer <token>` for non-browser API/mobile clients.

Create `internal/middleware/auth.go`:

```go
package middleware

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"

	"jwt-go-lab/internal/token"
)

type contextKey string

const claimsContextKey contextKey = "auth_claims"

// ClaimsFromContext retrieves verified JWT claims inside protected handlers.
func ClaimsFromContext(ctx context.Context) (*token.AccessClaims, bool) {
	claims, ok := ctx.Value(claimsContextKey).(*token.AccessClaims)
	return claims, ok
}

func extractToken(r *http.Request) string {
	// 1. Primary (Web Browser): HttpOnly Cookie
	if c, err := r.Cookie("access_token"); err == nil && c.Value != "" {
		return c.Value
	}

	// 2. Fallback (Mobile / CLI / Service): Authorization Bearer header
	authHeader := r.Header.Get("Authorization")
	if strings.HasPrefix(authHeader, "Bearer ") {
		return strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	}

	return ""
}

func RequireAuth(mgr *token.Manager) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			rawToken := extractToken(r)
			if rawToken == "" {
				writeJSONError(w, http.StatusUnauthorized, "missing authentication token")
				return
			}

			claims, err := mgr.Verify(rawToken)
			if err != nil {
				writeJSONError(w, http.StatusUnauthorized, "invalid or expired token")
				return
			}

			ctx := context.WithValue(r.Context(), claimsContextKey, claims)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func RequireRole(allowedRoles ...string) func(http.Handler) http.Handler {
	allowed := make(map[string]struct{}, len(allowedRoles))
	for _, role := range allowedRoles {
		allowed[role] = struct{}{}
	}

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			claims, ok := ClaimsFromContext(r.Context())
			if !ok {
				writeJSONError(w, http.StatusUnauthorized, "unauthenticated")
				return
			}

			if _, permitted := allowed[claims.Role]; !permitted {
				writeJSONError(w, http.StatusForbidden, "insufficient permissions")
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}

func writeJSONError(w http.ResponseWriter, status int, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{"error": msg})
}
```

## 4. Step 2: Register, Login (`HttpOnly` Cookie), & Protected Endpoints

Let's build a complete runnable server in `cmd/server/main.go`. We use an in-memory map protected by `sync.RWMutex` so you can run it immediately without setting up PostgreSQL yet (in real apps, swap the store with PostgreSQL).

```go
package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"golang.org/x/crypto/bcrypt"
	"jwt-go-lab/internal/middleware"
	"jwt-go-lab/internal/token"
)

type User struct {
	ID           string
	Email        string
	PasswordHash string
	Role         string
}

type UserStore struct {
	mu    sync.RWMutex
	users map[string]User // keyed by lowercase email
}

func NewUserStore() *UserStore {
	return &UserStore{users: make(map[string]User)}
}

type AuthServer struct {
	store      *UserStore
	tokens     *token.Manager
	isProd     bool
	accessTTL  time.Duration
}

func (s *AuthServer) handleRegister(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Email    string `json:"email"`
		Password string `json:"password"`
		Role     string `json:"role"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
		return
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))
	if email == "" || len(req.Password) < 8 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "valid email and min 8-char password required"})
		return
	}

	// Never trust role escalation in real production apps; default to "member"
	role := "member"
	if req.Role == "admin" && !s.isProd {
		role = "admin" // allowed only in local learning lab
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to hash password"})
		return
	}

	s.store.mu.Lock()
	if _, exists := s.store.users[email]; exists {
		s.store.mu.Unlock()
		writeJSON(w, http.StatusConflict, map[string]string{"error": "email already registered"})
		return
	}
	userID := fmt.Sprintf("usr-%d", len(s.store.users)+1)
	s.store.users[email] = User{
		ID:           userID,
		Email:        email,
		PasswordHash: string(hash),
		Role:         role,
	}
	s.store.mu.Unlock()

	writeJSON(w, http.StatusCreated, map[string]string{
		"id":    userID,
		"email": email,
		"role":  role,
	})
}

func (s *AuthServer) handleLogin(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
		return
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))

	s.store.mu.RLock()
	user, exists := s.store.users[email]
	s.store.mu.RUnlock()

	// Always return the SAME generic error message to avoid email enumeration!
	if !exists || bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)) != nil {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid email or password"})
		return
	}

	accessToken, err := s.tokens.Sign(user.ID, user.Email, user.Role)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not issue token"})
		return
	}

	// Store JWT safely in an HttpOnly Cookie (NEVER localStorage for web apps!)
	http.SetCookie(w, &http.Cookie{
		Name:     "access_token",
		Value:    accessToken,
		Path:     "/",
		HttpOnly: true,
		Secure:   s.isProd, // true in HTTPS production; false on http://localhost
		SameSite: http.SameSiteLaxMode,
		MaxAge:   int(s.accessTTL.Seconds()),
	})

	writeJSON(w, http.StatusOK, map[string]any{
		"message": "login successful",
		"user": map[string]string{
			"id":    user.ID,
			"email": user.Email,
			"role":  user.Role,
		},
	})
}

func (s *AuthServer) handleMe(w http.ResponseWriter, r *http.Request) {
	claims, _ := middleware.ClaimsFromContext(r.Context())
	writeJSON(w, http.StatusOK, map[string]string{
		"user_id": claims.Subject,
		"email":   claims.Email,
		"role":    claims.Role,
	})
}

func (s *AuthServer) handleAdminStats(w http.ResponseWriter, r *http.Request) {
	s.store.mu.RLock()
	totalUsers := len(s.store.users)
	s.store.mu.RUnlock()
	writeJSON(w, http.StatusOK, map[string]any{
		"total_registered_users": totalUsers,
	})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func main() {
	secret := os.Getenv("JWT_SECRET")
	if secret == "" {
		secret = "dev-only-secret-key-replace-in-production-32bytes"
	}

	accessTTL := 15 * time.Minute
	mgr, err := token.NewManager(secret, "auth.myapp.local", "todo-api", accessTTL)
	if err != nil {
		log.Fatal(err)
	}

	srv := &AuthServer{
		store:     NewUserStore(),
		tokens:    mgr,
		isProd:    os.Getenv("APP_ENV") == "production",
		accessTTL: accessTTL,
	}

	mux := http.NewServeMux()
	mux.HandleFunc("POST /auth/register", srv.handleRegister)
	mux.HandleFunc("POST /auth/login", srv.handleLogin)

	authMW := middleware.RequireAuth(mgr)
	adminMW := middleware.RequireRole("admin")

	mux.Handle("GET /api/me", authMW(http.HandlerFunc(srv.handleMe)))
	mux.Handle("GET /api/admin/stats", authMW(adminMW(http.HandlerFunc(srv.handleAdminStats))))

	log.Println("JWT Auth Server listening on http://localhost:8080")
	log.Fatal(http.ListenAndServe(":8080", mux))
}
```

## 5. Step-by-Step Testing with `curl` (Cookie Jar!)

Start the server:

```bash
go run ./cmd/server
```

Open another terminal and test the complete flow using `curl -c cookies.txt` (save cookies) and `curl -b cookies.txt` (send cookies):

```bash
# 1. Register a regular member
curl -s -X POST http://localhost:8080/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"alya@example.com","password":"password123"}'

# 2. Login and save the HttpOnly cookie to cookies.txt
curl -s -i -c cookies.txt -X POST http://localhost:8080/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alya@example.com","password":"password123"}'

# 3. Call /api/me using the saved HttpOnly cookie -> 200 OK
curl -s -b cookies.txt http://localhost:8080/api/me

# 4. Call /api/admin/stats as a member -> 403 Forbidden!
curl -s -i -b cookies.txt http://localhost:8080/api/admin/stats
```

Notice the response header on Step 2:
`Set-Cookie: access_token=eyJ...; Path=/; Max-Age=900; HttpOnly; SameSite=Lax`

And if you use a Frontend SPA (Vue/React) on another origin (e.g., `http://localhost:5173`), remember two essentials:
1. Enable CORS with explicit `Access-Control-Allow-Origin: http://localhost:5173` (NEVER `*`!) and `Access-Control-Allow-Credentials: true`.
2. In your frontend `fetch()` or Axios client, pass `credentials: "include"` / `withCredentials: true`.

## 6. Official References

- [Go `net/http` SetCookie & SameSite Documentation](https://pkg.go.dev/net/http#Cookie)
- [Go `golang.org/x/crypto/bcrypt` Documentation](https://pkg.go.dev/golang.org/x/crypto/bcrypt)
- [OWASP Session Management & Cookie Security](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#cookies)

---

## Mini Challenges

### Challenge 1: Avoiding Timing Attacks on Login
In `handleLogin`, if the email does not exist, `bcrypt.CompareHashAndPassword` is skipped and the server responds in ~0.1 ms, whereas a wrong password for an existing email takes ~80 ms. How can an attacker abuse this, and how do you mitigate it?

<details>
<summary>Show solution</summary>

An attacker can measure response latency (a **timing side-channel**) to enumerate which emails are registered. Mitigation: precompute a dummy bcrypt hash at startup and run `bcrypt.CompareHashAndPassword(dummyHash, []byte(req.Password))` even when the user is not found, so both code paths take roughly the same time.

</details>

### Challenge 2: Why `401` vs `403`?
In `middleware/auth.go`, `RequireAuth` returns `401 Unauthorized` while `RequireRole` returns `403 Forbidden`. Explain the difference between both status codes.

<details>
<summary>Show solution</summary>

- **`401 Unauthorized` (actually means Unauthenticated):** We do not know who you are because the token is missing, malformed, or expired. The client should refresh the token or redirect to login.
- **`403 Forbidden` (Authenticated, but Unauthorized):** We verified your identity via JWT, but your role (`member`) lacks permission to access this resource (`admin`). Re-logging in as the same user will not fix it.

</details>

---

**Previous part:** [Part 2 - Signing & Verifying Your First JWT in Golang](/en/blog/jwt-go-02-setup-golang-sign-verify-token) | **Next part:** [Part 4 - Step-by-Step Short-Lived Access Tokens + Refresh Token Rotation, Reuse Detection, & Safe Logout](/en/blog/jwt-go-04-refresh-token-rotation-logout)
