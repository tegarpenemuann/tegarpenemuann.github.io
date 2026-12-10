---
title: "Classic JWT Attacks, Automated Testing (httptest + cookiejar), & Production Go Checklist"
---

# Classic JWT Attacks, Automated Testing (`httptest` + `cookiejar`), & Production Go Checklist

Building a JWT login endpoint is easy; making sure it survives real-world security audits is what separates a beginner project from production engineering. In this final part of our **JWT + Golang** series, we will study the **5 most infamous JWT attacks**, write **automated Go unit & integration tests** (`httptest` + `net/http/cookiejar`), and wrap up with a **Production Launch Checklist**.

## 1. The 5 Most Famous JWT Attacks (and How Our Go Code Stops Them)

| Attack Name | How Attackers Exploit It | How Our Go Code Blocks It |
|---|---|---|
| **1. `"alg": "none"` Bypass** | Attacker edits Header to `{"alg":"none"}`, removes the signature, and hopes the verifier accepts unsigned tokens | `jwt.WithValidMethods([]string{"HS256"})` (or `"RS256"`) explicitly rejects `"none"` |
| **2. Algorithm Confusion (`RS256` -> `HS256`)** | Attacker grabs your public key from JWKS, changes header to `HS256`, and signs a forged token using the public key bytes as an HMAC secret! | Type-checking `t.Method.(*jwt.SigningMethodRSA)` + `WithValidMethods([]string{"RS256"})` |
| **3. XSS Token Theft (`localStorage`)** | Malicious JS reads `localStorage.getItem("token")` and exfiltrates the JWT | Store Access & Refresh Tokens inside **`HttpOnly; Secure; SameSite=Lax` Cookies** |
| **4. Weak Secret Brute Force** | Attacker cracks short `HS256` secret (`"secret123"`) offline using Hashcat in seconds | Enforce minimum 32 random bytes (`openssl rand -hex 32`) or migrate to `RS256` |
| **5. Stolen Refresh Token Replay** | Attacker steals a refresh token and keeps minting fresh access tokens silently | **Refresh Token Rotation + Reuse Detection** revokes the entire session family |

## 2. Step 1: Automated Unit Tests for `token.Manager` (`internal/token/jwt_test.go`)

Always test the **unhappy paths** (tampered signature, wrong secret, `"alg": "none"`, expired token, wrong issuer/audience)!

Create `internal/token/jwt_test.go`:

```go
package token

import (
	"encoding/base64"
	"errors"
	"strings"
	"testing"
	"time"
)

const testSecret = "unit-test-secret-key-at-least-32-characters-long"

func TestSignAndVerify_HappyPath(t *testing.T) {
	mgr, err := NewManager(testSecret, "auth.local", "todo-api", 5*time.Minute)
	if err != nil {
		t.Fatalf("NewManager failed: %v", err)
	}

	tok, err := mgr.Sign("usr-100", "budi@example.com", "admin")
	if err != nil {
		t.Fatalf("Sign failed: %v", err)
	}

	claims, err := mgr.Verify(tok)
	if err != nil {
		t.Fatalf("Verify failed: %v", err)
	}

	if claims.Subject != "usr-100" || claims.Role != "admin" {
		t.Errorf("unexpected claims: got sub=%s role=%s", claims.Subject, claims.Role)
	}
}

func TestVerify_RejectsAlgNoneAttack(t *testing.T) {
	mgr, _ := NewManager(testSecret, "auth.local", "todo-api", 5*time.Minute)

	header := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"none","typ":"JWT"}`))
	payload := base64.RawURLEncoding.EncodeToString([]byte(`{"sub":"usr-1","role":"admin","iss":"auth.local","aud":["todo-api"],"exp":9999999999}`))
	forged := header + "." + payload + "."

	if _, err := mgr.Verify(forged); err == nil {
		t.Fatal("SECURITY FAILURE: alg=none token was accepted!")
	}
}

func TestVerify_RejectsTamperedPayload(t *testing.T) {
	mgr, _ := NewManager(testSecret, "auth.local", "todo-api", 5*time.Minute)
	tok, _ := mgr.Sign("usr-1", "user@example.com", "member")

	parts := strings.Split(tok, ".")
	// Replace payload with escalated role="admin" while keeping original signature
	fakePayload := base64.RawURLEncoding.EncodeToString([]byte(`{"sub":"usr-1","role":"admin","iss":"auth.local","aud":["todo-api"],"exp":9999999999}`))
	tampered := parts[0] + "." + fakePayload + "." + parts[2]

	if _, err := mgr.Verify(tampered); err == nil {
		t.Fatal("SECURITY FAILURE: tampered token was accepted!")
	}
}

func TestVerify_RejectsExpiredToken(t *testing.T) {
	// Negative TTL creates an already-expired token well past the 5s leeway
	mgr, _ := NewManager(testSecret, "auth.local", "todo-api", -1*time.Minute)
	tok, _ := mgr.Sign("usr-1", "user@example.com", "member")

	_, err := mgr.Verify(tok)
	if !errors.Is(err, ErrExpiredToken) {
		t.Fatalf("expected ErrExpiredToken, got: %v", err)
	}
}
```

## 3. Step 2: End-to-End HTTP Integration Test with `httptest` + `cookiejar`

With Go's `net/http/httptest` and `net/http/cookiejar`, you can test the entire browser cookie flow (Register -> Login -> Access `/api/me` -> Refresh -> Logout) in milliseconds without even opening a port!

```go
package main

import (
	"bytes"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"testing"
	"time"

	"jwt-go-lab/internal/middleware"
	"jwt-go-lab/internal/token"
)

func TestFullCookieAuthFlow(t *testing.T) {
	mgr, _ := token.NewManager("integration-test-secret-key-32-chars-minimum", "auth.local", "todo-api", 15*time.Minute)
	srv := &AuthServer{
		store:     NewUserStore(),
		tokens:    mgr,
		isProd:    false,
		accessTTL: 15 * time.Minute,
	}

	mux := http.NewServeMux()
	mux.HandleFunc("POST /auth/register", srv.handleRegister)
	mux.HandleFunc("POST /auth/login", srv.handleLogin)
	mux.Handle("GET /api/me", middleware.RequireAuth(mgr)(http.HandlerFunc(srv.handleMe)))

	ts := httptest.NewServer(mux)
	defer ts.Close()

	jar, _ := cookiejar.New(nil)
	client := &http.Client{Jar: jar}

	// 1. Unauthenticated /api/me -> 401
	resp, err := client.Get(ts.URL + "/api/me")
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 before login, got %d", resp.StatusCode)
	}
	resp.Body.Close()

	// 2. Register
	body := bytes.NewBufferString(`{"email":"alya@example.com","password":"password123"}`)
	resp, err = client.Post(ts.URL+"/auth/register", "application/json", body)
	if err != nil || resp.StatusCode != http.StatusCreated {
		t.Fatalf("register failed: status=%d err=%v", resp.StatusCode, err)
	}
	resp.Body.Close()

	// 3. Login (cookiejar automatically stores the HttpOnly access_token cookie!)
	loginBody := bytes.NewBufferString(`{"email":"alya@example.com","password":"password123"}`)
	resp, err = client.Post(ts.URL+"/auth/login", "application/json", loginBody)
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("login failed: status=%d err=%v", resp.StatusCode, err)
	}
	resp.Body.Close()

	// 4. Call /api/me with automatic HttpOnly cookie -> 200 OK
	resp, err = client.Get(ts.URL + "/api/me")
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 after login, got status=%d err=%v", resp.StatusCode, err)
	}
	resp.Body.Close()
}
```

Run all tests with Go's race detector enabled:

```bash
go test -v -race ./...
```

## 4. Production JWT Launch Checklist for Golang Teams

- **Secret & Keys:** Never hardcode keys in source code; load from env/Secret Manager (`>= 32` random bytes for `HS256`, or RSA-2048/ECDSA P-256 for `RS256`/`ES256`).
- **Strict Parsing:** Always enforce `WithValidMethods`, `WithIssuer`, `WithAudience`, and `WithExpirationRequired`.
- **Short Access Token TTL:** Keep Access JWTs short (5 to 15 minutes); never issue 30-day stateless Access Tokens.
- **Browser Storage:** Store tokens in **`HttpOnly; Secure; SameSite=Lax` Cookies**, never `localStorage` or `sessionStorage`.
- **Refresh Rotation:** Hash refresh tokens (`SHA-256`) in PostgreSQL/Redis, rotate on every use, and revoke the session family on reuse detection.
- **HTTPS Everywhere:** Always terminate TLS in production (`Secure: true` cookie flag) and set explicit CORS origins (`Access-Control-Allow-Credentials: true` without `*`).
- **Rate Limiting:** Protect `/auth/login` and `/auth/refresh` with IP/account rate limiting to prevent credential stuffing.

## 5. Official References

- [Go `net/http/httptest` Official Package](https://pkg.go.dev/net/http/httptest)
- [OWASP Top 10 & JWT Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_for_Java_Cheat_Sheet.html)
- [RFC 8725 - JSON Web Token Best Current Practices](https://datatracker.ietf.org/doc/html/rfc8725)

---

## Mini Challenges

### Challenge 1: Testing Wrong Audience Rejection
Add a unit test `TestVerify_RejectsWrongAudience` in `internal/token/jwt_test.go` where Manager A signs a token for `"billing-api"`, and Manager B (configured for `"todo-api"`) tries to verify it with the same secret. Verify that Manager B rejects it.

<details>
<summary>Show solution</summary>

```go
func TestVerify_RejectsWrongAudience(t *testing.T) {
	billingMgr, _ := NewManager(testSecret, "auth.local", "billing-api", 5*time.Minute)
	todoMgr, _ := NewManager(testSecret, "auth.local", "todo-api", 5*time.Minute)

	tok, err := billingMgr.Sign("usr-1", "alya@example.com", "member")
	if err != nil {
		t.Fatal(err)
	}

	if _, err := todoMgr.Verify(tok); err == nil {
		t.Fatal("expected token signed for billing-api to be rejected by todo-api")
	}
}
```

</details>

### Challenge 2: Why Add `-race` to `go test`?
Our `UserStore` and `refresh.Store` use `sync.RWMutex` / `sync.Mutex`. What bugs does `go test -race ./...` catch when testing concurrent login/refresh requests?

<details>
<summary>Show solution</summary>

Go's built-in **Race Detector** instruments memory reads and writes across goroutines at runtime. If two HTTP requests concurrently mutate a shared `map` without proper locking (which causes a fatal runtime panic in Go) or read/write a struct field unsafely during concurrent `/auth/refresh` calls, `go test -race` immediately flags the exact file and line numbers before it ever hits production.

</details>

---

**Previous part:** [Part 5 - Asymmetric `RS256`, Key Pair Generation, & `JWKS` Endpoints](/en/blog/jwt-go-05-asymmetric-rs256-jwks-microservice)

**Ready for the companion series?** Now that you master JWT in Golang, continue to **[Learn OAuth 2.0 & OpenID Connect (OIDC) Step-by-Step with Golang (Part 1)](/en/blog/oauth-go-01-pengenalan-oauth2-oidc-roles)** to build "Login with Google & GitHub" securely and connect it directly to your own JWT `HttpOnly` Cookie session!
