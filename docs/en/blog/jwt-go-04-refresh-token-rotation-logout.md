---
title: "Step-by-Step Short-Lived Access Tokens + Refresh Token Rotation, Reuse Detection, & Safe Logout"
---

# Step-by-Step Short-Lived Access Tokens + Refresh Token Rotation, Reuse Detection, & Safe Logout

One classic headache with stateless JWT is **revocation**: if you issue a JWT valid for 30 days and a user clicks **Logout** or gets hacked, that stateless JWT stays valid until it expires!

The production-grade solution used by top engineering teams is the **Dual-Token Architecture**:
1. **Short-lived Access Token (JWT, 10 to 15 minutes):** Stateless, fast CPU verification on every API call.
2. **Long-lived Refresh Token (Opaque Random String, 7 to 30 days):** Stored **hashed (SHA-256)** in PostgreSQL/Redis, sent strictly in an `HttpOnly` Cookie scoped to `/auth/refresh` and `/auth/logout`.

Even better, we will add **Refresh Token Rotation + Reuse Detection** so that if a hacker steals a refresh token and replays it, the server automatically revokes the entire session family!

## 1. Visual Flow: Rotation & Reuse Detection

```mermaid
sequenceDiagram
    participant U as User Browser
    participant API as Golang Auth API
    participant DB as Refresh Token Store
    U->>API: 1. POST /auth/login
    API->>DB: Store hash(RT_1), family=F1, used=false
    API-->>U: Set-Cookie: access_token (15m) + refresh_token=RT_1 (7d)
    Note over U,API: 15 minutes pass... Access Token expires (401)
    U->>API: 2. POST /auth/refresh (Cookie: RT_1)
    API->>DB: Lookup hash(RT_1) -> valid & used=false!
    API->>DB: Mark RT_1 used=true; Insert hash(RT_2), family=F1
    API-->>U: Set-Cookie: new access_token + new refresh_token=RT_2
    Note over U,API: Suppose a thief replays stolen RT_1!
    U->>API: 3. POST /auth/refresh (Stolen RT_1)
    API->>DB: Lookup hash(RT_1) -> ALREADY USED!
    API->>DB: REUSE DETECTED -> Revoke ALL tokens in family=F1!
    API-->>U: 401 Unauthorized + Clear Cookies
```

## 2. Database Schema for Refresh Tokens (PostgreSQL)

When migrating from our in-memory lab to PostgreSQL, store **only the SHA-256 hash** of the refresh token (never the raw token string, just like passwords):

```sql
CREATE TABLE refresh_tokens (
    token_hash  CHAR(64) PRIMARY KEY,
    user_id     VARCHAR(64) NOT NULL,
    family_id   VARCHAR(64) NOT NULL,
    used        BOOLEAN NOT NULL DEFAULT FALSE,
    revoked     BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at  TIMESTAMPTZ NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_refresh_tokens_family ON refresh_tokens (family_id);
CREATE INDEX idx_refresh_tokens_user ON refresh_tokens (user_id);
```

## 3. Step 1: Refresh Token Store with Rotation & Reuse Detection

Create `internal/refresh/store.go`:

```go
package refresh

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"sync"
	"time"
)

var (
	ErrTokenNotFound = errors.New("refresh token not found")
	ErrTokenExpired  = errors.New("refresh token expired")
	ErrTokenRevoked  = errors.New("refresh token revoked")
	ErrReuseDetected = errors.New("refresh token reuse detected: session family revoked")
)

type Record struct {
	TokenHash string
	UserID    string
	Email     string
	Role      string
	FamilyID  string
	Used      bool
	Revoked   bool
	ExpiresAt time.Time
}

type Store struct {
	mu      sync.Mutex
	records map[string]*Record // keyed by SHA-256 hex hash
}

func NewStore() *Store {
	return &Store{records: make(map[string]*Record)}
}

func generateRandomToken(numBytes int) (string, error) {
	b := make([]byte, numBytes)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

func hashToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

// Issue creates a brand new refresh token in a new session family (used on Login).
func (s *Store) Issue(userID, email, role string, ttl time.Duration) (string, error) {
	raw, err := generateRandomToken(32)
	if err != nil {
		return "", err
	}
	familyID, err := generateRandomToken(16)
	if err != nil {
		return "", err
	}

	hash := hashToken(raw)
	s.mu.Lock()
	s.records[hash] = &Record{
		TokenHash: hash,
		UserID:    userID,
		Email:     email,
		Role:      role,
		FamilyID:  familyID,
		ExpiresAt: time.Now().UTC().Add(ttl),
	}
	s.mu.Unlock()

	return raw, nil
}

// Rotate validates an existing refresh token, marks it used, and issues a new token in the same family.
// If an already-used token is presented again, the ENTIRE family is immediately revoked!
func (s *Store) Rotate(raw string, ttl time.Duration) (newRaw string, rec Record, err error) {
	hash := hashToken(raw)

	s.mu.Lock()
	defer s.mu.Unlock()

	existing, ok := s.records[hash]
	if !ok {
		return "", Record{}, ErrTokenNotFound
	}
	if existing.Revoked {
		return "", Record{}, ErrTokenRevoked
	}
	if existing.Used {
		// Security incident! Revoke every token belonging to this session family.
		for _, r := range s.records {
			if r.FamilyID == existing.FamilyID {
				r.Revoked = true
			}
		}
		return "", Record{}, ErrReuseDetected
	}
	if time.Now().UTC().After(existing.ExpiresAt) {
		return "", Record{}, ErrTokenExpired
	}

	// Mark old token as consumed
	existing.Used = true

	// Mint replacement token in the same family
	newRaw, err = generateRandomToken(32)
	if err != nil {
		return "", Record{}, err
	}
	newHash := hashToken(newRaw)
	nextRec := &Record{
		TokenHash: newHash,
		UserID:    existing.UserID,
		Email:     existing.Email,
		Role:      existing.Role,
		FamilyID:  existing.FamilyID,
		ExpiresAt: time.Now().UTC().Add(ttl),
	}
	s.records[newHash] = nextRec

	return newRaw, *nextRec, nil
}

// RevokeFamily invalidates the entire session family (used on Logout).
func (s *Store) RevokeFamily(raw string) {
	hash := hashToken(raw)
	s.mu.Lock()
	defer s.mu.Unlock()

	existing, ok := s.records[hash]
	if !ok {
		return
	}
	for _, r := range s.records {
		if r.FamilyID == existing.FamilyID {
			r.Revoked = true
		}
	}
}
```

## 4. Step 2: Cookie Helpers, `/auth/refresh`, & `/auth/logout` Handlers

Add cookie helpers and handlers to your HTTP server:

```go
func (s *AuthServer) setAuthCookies(w http.ResponseWriter, accessJWT, refreshRaw string) {
	// 1. Access Token: sent to all API endpoints, short TTL (15m)
	http.SetCookie(w, &http.Cookie{
		Name:     "access_token",
		Value:    accessJWT,
		Path:     "/",
		HttpOnly: true,
		Secure:   s.isProd,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   int(s.accessTTL.Seconds()),
	})

	// 2. Refresh Token: scoped strictly to /auth paths, longer TTL (7d)
	http.SetCookie(w, &http.Cookie{
		Name:     "refresh_token",
		Value:    refreshRaw,
		Path:     "/auth",
		HttpOnly: true,
		Secure:   s.isProd,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   int(s.refreshTTL.Seconds()),
	})
}

func (s *AuthServer) clearAuthCookies(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     "access_token",
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		Secure:   s.isProd,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})
	http.SetCookie(w, &http.Cookie{
		Name:     "refresh_token",
		Value:    "",
		Path:     "/auth",
		HttpOnly: true,
		Secure:   s.isProd,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})
}

func (s *AuthServer) handleRefresh(w http.ResponseWriter, r *http.Request) {
	cookie, err := r.Cookie("refresh_token")
	if err != nil || cookie.Value == "" {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "missing refresh token"})
		return
	}

	newRefresh, rec, err := s.refreshStore.Rotate(cookie.Value, s.refreshTTL)
	if err != nil {
		// Always clear cookies if refresh fails or reuse is detected
		s.clearAuthCookies(w)
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": err.Error()})
		return
	}

	newAccess, err := s.tokens.Sign(rec.UserID, rec.Email, rec.Role)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "failed to issue access token"})
		return
	}

	s.setAuthCookies(w, newAccess, newRefresh)
	writeJSON(w, http.StatusOK, map[string]string{"message": "token rotated"})
}

func (s *AuthServer) handleLogout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie("refresh_token"); err == nil && cookie.Value != "" {
		s.refreshStore.RevokeFamily(cookie.Value)
	}
	s.clearAuthCookies(w)
	writeJSON(w, http.StatusOK, map[string]string{"message": "logged out"})
}
```

> **Why set `Path: "/auth"` on the `refresh_token` cookie?**
> The browser will ONLY attach `refresh_token` when calling `/auth/refresh` or `/auth/logout`. Normal API endpoints like `/api/todos` never even see the refresh token, drastically reducing its exposure surface!

## 5. Testing Rotation & Reuse Detection with `curl`

```bash
# 1. Login and save cookies (gets RT_1)
curl -s -c c1.txt -X POST http://localhost:8080/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alya@example.com","password":"password123"}'

# 2. Rotate RT_1 -> saves RT_2 into c2.txt
curl -s -b c1.txt -c c2.txt -X POST http://localhost:8080/auth/refresh

# 3. Simulate attacker replaying old RT_1 from c1.txt -> 401 Reuse Detected!
curl -s -i -b c1.txt -X POST http://localhost:8080/auth/refresh

# 4. Now even legitimate RT_2 in c2.txt is rejected because the entire family was revoked!
curl -s -i -b c2.txt -X POST http://localhost:8080/auth/refresh
```

## 6. Official References

- [Auth0 - Refresh Token Rotation & Reuse Detection](https://auth0.com/docs/secure/tokens/refresh-tokens/refresh-token-rotation)
- [RFC 6749 Section 1.5 - Refresh Tokens](https://datatracker.ietf.org/doc/html/rfc6749#section-1.5)
- [IETF OAuth 2.0 Security Best Current Practice (RFC 9700)](https://datatracker.ietf.org/doc/html/rfc9700)

---

## Mini Challenges

### Challenge 1: Why Hash Refresh Tokens with SHA-256 Instead of `bcrypt`?
In Part 3 we hashed user passwords with `bcrypt`, yet here we hashed refresh tokens with `SHA-256`. Why is `SHA-256` safe for refresh tokens here?

<details>
<summary>Show solution</summary>

User passwords have low entropy (humans choose short or predictable words), so they need a deliberately slow, salted algorithm like `bcrypt` to stop brute-force guessing. By contrast, a 32-byte `crypto/rand` refresh token has **256 bits of cryptographic entropy** (unfeasible to brute-force in the lifetime of the universe), and using deterministic `SHA-256` lets PostgreSQL perform an instant `O(1)` primary-key index lookup on `token_hash`.

</details>

### Challenge 2: Handling Logout on All Devices
Write a method `RevokeAllForUser(userID string)` on `refresh.Store` for a "Sign out of all devices" security button.

<details>
<summary>Show solution</summary>

```go
func (s *Store) RevokeAllForUser(userID string) {
	s.mu.Lock()
	defer s.mu.Unlock()

	for _, r := range s.records {
		if r.UserID == userID {
			r.Revoked = true
		}
	}
}
```

In PostgreSQL, this becomes a single query: `UPDATE refresh_tokens SET revoked = TRUE WHERE user_id = $1;`.

</details>

---

**Previous part:** [Part 3 - Register, Login (`bcrypt`), `HttpOnly` Cookies, & Middleware](/en/blog/jwt-go-03-login-middleware-httponly-cookie) | **Next part:** [Part 5 - Advanced JWT: Asymmetric `RS256`, Key Pair Generation, & `JWKS` Endpoints for Microservices](/en/blog/jwt-go-05-asymmetric-rs256-jwks-microservice)
