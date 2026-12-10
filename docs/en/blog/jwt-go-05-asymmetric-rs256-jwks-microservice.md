---
title: "Advanced JWT: Asymmetric RS256, Key Pair Generation, & JWKS Endpoints for Microservices"
---

# Advanced JWT: Asymmetric `RS256`, Key Pair Generation, & `JWKS` Endpoints for Microservices

So far, we used **`HS256` (Symmetric HMAC)**: one shared secret key does both signing and verifying. That works great for a **monolith** (one backend service).

Now imagine your company grows into **5 microservices**: Auth Service, Order Service, Payment Service, Notification Service, and Analytics Service. If you use `HS256`, every single service must possess the same `JWT_SECRET`. That creates a massive security flaw: **if ANY single service is compromised, the attacker can forge admin JWTs for the entire company!**

The solution? **Asymmetric Cryptography (`RS256` / `ES256`) + JWKS (JSON Web Key Set - RFC 7517)**!

## 1. Symmetric `HS256` vs Asymmetric `RS256`

| Feature | `HS256` (Symmetric) | `RS256` (Asymmetric RSA) |
|---|---|---|
| Keys involved | 1 shared secret key | **Key Pair**: 1 Private Key + 1 Public Key |
| Who can SIGN tokens? | Anyone holding the secret | **ONLY Auth Service** (holds Private Key) |
| Who can VERIFY tokens? | Anyone holding the secret | **ANY microservice** (uses Public Key) |
| Key distribution | Risky (secret copied everywhere) | Safe! Publish Public Keys at `/.well-known/jwks.json` |
| Best suited for | Single monolith backend | Microservices, API Gateways, OIDC/OAuth Providers |

```mermaid
flowchart LR
    Auth["Auth Service (Private Key ONLY here)"] -->|"1. Signs JWT (RS256 + kid)"| User["Client"]
    Auth -.->|"2. Publishes Public Keys"| JWKS["GET /.well-known/jwks.json"]
    User -->|"3. Sends JWT"| Order["Order Service"]
    User -->|"3. Sends JWT"| Pay["Payment Service"]
    JWKS -.->|"4. Fetch & Cache Public Key by kid"| Order
    JWKS -.->|"4. Fetch & Cache Public Key by kid"| Pay
```

## 2. Step 1: Generating an RSA-2048 Key Pair

You can generate an RSA key pair in 2 seconds with OpenSSL:

```bash
# 1. Generate 2048-bit Private Key (KEEP SECRET! Never commit to Git!)
openssl genpkey -algorithm RSA -out private.pem -pkeyopt rsa_keygen_bits:2048

# 2. Extract Public Key (safe to share with all services)
openssl rsa -pubout -in private.pem -out public.pem
```

## 3. Step 2: Auth Service Signer with `kid` + `/.well-known/jwks.json`

Notice the **`kid` (Key ID)** header field! Including `"kid": "key-2026-01"` inside the JWT Header lets you **rotate keys cleanly without downtime**: you can publish both `"key-2026-01"` and `"key-2026-02"` in your JWKS endpoint during a migration window.

Create `internal/rsajwt/signer.go`:

```go
package rsajwt

import (
	"crypto/rsa"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"math/big"
	"net/http"
	"os"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

type JWK struct {
	Kty string `json:"kty"` // "RSA"
	Use string `json:"use"` // "sig"
	Alg string `json:"alg"` // "RS256"
	Kid string `json:"kid"` // Key ID
	N   string `json:"n"`   // Modulus (Base64Url, no padding)
	E   string `json:"e"`   // Exponent (Base64Url, no padding)
}

type JWKS struct {
	Keys []JWK `json:"keys"`
}

type Signer struct {
	privateKey *rsa.PrivateKey
	kid        string
	issuer     string
	audience   string
	ttl        time.Duration
}

func NewSignerFromPEMFile(pemPath, kid, issuer, audience string, ttl time.Duration) (*Signer, error) {
	data, err := os.ReadFile(pemPath)
	if err != nil {
		return nil, fmt.Errorf("read private key: %w", err)
	}
	block, _ := pem.Decode(data)
	if block == nil {
		return nil, errors.New("invalid PEM block")
	}

	var privKey *rsa.PrivateKey
	if k, err := x509.ParsePKCS8PrivateKey(block.Bytes); err == nil {
		rsaKey, ok := k.(*rsa.PrivateKey)
		if !ok {
			return nil, errors.New("not an RSA private key")
		}
		privKey = rsaKey
	} else if k, err := x509.ParsePKCS1PrivateKey(block.Bytes); err == nil {
		privKey = k
	} else {
		return nil, errors.New("unsupported RSA private key format")
	}

	return &Signer{
		privateKey: privKey,
		kid:        kid,
		issuer:     issuer,
		audience:   audience,
		ttl:        ttl,
	}, nil
}

func (s *Signer) Sign(userID, role string) (string, error) {
	now := time.Now().UTC()
	claims := jwt.MapClaims{
		"sub":  userID,
		"role": role,
		"iss":  s.issuer,
		"aud":  s.audience,
		"iat":  now.Unix(),
		"exp":  now.Add(s.ttl).Unix(),
	}

	tok := jwt.NewWithClaims(jwt.SigningMethodRS256, claims)
	tok.Header["kid"] = s.kid // Attach Key ID so verifiers pick the right Public Key
	return tok.SignedString(s.privateKey)
}

// JWKSHandler serves GET /.well-known/jwks.json with the RSA Public Key.
func (s *Signer) JWKSHandler(w http.ResponseWriter, r *http.Request) {
	pub := &s.privateKey.PublicKey

	jwks := JWKS{
		Keys: []JWK{
			{
				Kty: "RSA",
				Use: "sig",
				Alg: "RS256",
				Kid: s.kid,
				N:   base64.RawURLEncoding.EncodeToString(pub.N.Bytes()),
				E:   base64.RawURLEncoding.EncodeToString(big.NewInt(int64(pub.E)).Bytes()),
			},
		},
	}

	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "public, max-age=300")
	_ = json.NewEncoder(w).Encode(jwks)
}
```

## 4. Step 3: Microservice Verifier Fetching & Caching `JWKS`

Now look how cleanly **Order Service** or **Payment Service** verifies tokens WITHOUT ever having the private key!

Create `internal/rsajwt/verifier.go`:

```go
package rsajwt

import (
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"net/http"
	"sync"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

type JWKSVerifier struct {
	jwksURL   string
	issuer    string
	audience  string
	mu        sync.RWMutex
	keys      map[string]*rsa.PublicKey
	fetchedAt time.Time
	cacheTTL  time.Duration
}

func NewJWKSVerifier(jwksURL, issuer, audience string, cacheTTL time.Duration) *JWKSVerifier {
	return &JWKSVerifier{
		jwksURL:  jwksURL,
		issuer:   issuer,
		audience: audience,
		keys:     make(map[string]*rsa.PublicKey),
		cacheTTL: cacheTTL,
	}
}

func (v *JWKSVerifier) refreshKeys() error {
	resp, err := http.Get(v.jwksURL)
	if err != nil {
		return fmt.Errorf("fetch jwks: %w", err)
	}
	defer resp.Body.Close()

	var set JWKS
	if err := json.NewDecoder(resp.Body).Decode(&set); err != nil {
		return fmt.Errorf("decode jwks: %w", err)
	}

	parsed := make(map[string]*rsa.PublicKey, len(set.Keys))
	for _, k := range set.Keys {
		if k.Kty != "RSA" || k.Kid == "" {
			continue
		}
		nBytes, err := base64.RawURLEncoding.DecodeString(k.N)
		if err != nil {
			continue
		}
		eBytes, err := base64.RawURLEncoding.DecodeString(k.E)
		if err != nil {
			continue
		}
		pub := &rsa.PublicKey{
			N: new(big.Int).SetBytes(nBytes),
			E: int(new(big.Int).SetBytes(eBytes).Int64()),
		}
		parsed[k.Kid] = pub
	}

	v.mu.Lock()
	v.keys = parsed
	v.fetchedAt = time.Now()
	v.mu.Unlock()
	return nil
}

func (v *JWKSVerifier) getPublicKey(kid string) (*rsa.PublicKey, error) {
	v.mu.RLock()
	pub, ok := v.keys[kid]
	stale := time.Since(v.fetchedAt) > v.cacheTTL
	v.mu.RUnlock()

	if ok && !stale {
		return pub, nil
	}

	// Cache miss (e.g., Auth Service rotated keys) or expired cache -> refetch
	if err := v.refreshKeys(); err != nil {
		return nil, err
	}

	v.mu.RLock()
	pub, ok = v.keys[kid]
	v.mu.RUnlock()
	if !ok {
		return nil, fmt.Errorf("unknown kid: %s", kid)
	}
	return pub, nil
}

func (v *JWKSVerifier) Verify(tokenStr string) (jwt.MapClaims, error) {
	claims := jwt.MapClaims{}
	parsed, err := jwt.ParseWithClaims(
		tokenStr,
		claims,
		func(t *jwt.Token) (any, error) {
			if _, ok := t.Method.(*jwt.SigningMethodRSA); !ok {
				return nil, fmt.Errorf("unexpected alg: %v", t.Header["alg"])
			}
			kid, ok := t.Header["kid"].(string)
			if !ok || kid == "" {
				return nil, errors.New("missing kid header")
			}
			return v.getPublicKey(kid)
		},
		jwt.WithValidMethods([]string{jwt.SigningMethodRS256.Alg()}),
		jwt.WithIssuer(v.issuer),
		jwt.WithAudience(v.audience),
		jwt.WithExpirationRequired(),
	)
	if err != nil || !parsed.Valid {
		return nil, fmt.Errorf("verify rs256 jwt: %w", err)
	}
	return claims, nil
}
```

> **Production Tip:** In production Go services, you can also use battle-tested JWKS client libraries like **`github.com/MicahParks/keyfunc/v3`** which adds rate-limited background refreshes automatically so attackers cannot trigger a DDoS by sending random bogus `kid` headers!

## 5. Official References

- [RFC 7517 - JSON Web Key (JWK) Specification](https://datatracker.ietf.org/doc/html/rfc7517)
- [MicahParks/keyfunc/v3 - Production JWKS Client for `golang-jwt/jwt/v5`](https://github.com/MicahParks/keyfunc)

---

## Mini Challenges

### Challenge 1: Zero-Downtime Key Rotation Strategy
Suppose you need to rotate your Auth Service RSA key from `key-2026-01` to `key-2026-02` without logging out active users whose Access Tokens expire in 15 minutes. List the exact 3 steps in order.

<details>
<summary>Show solution</summary>

1. **Publish both keys first:** Generate `key-2026-02` and serve BOTH `key-2026-01` and `key-2026-02` in `/.well-known/jwks.json`, while continuing to sign with `key-2026-01` briefly (so caches warm up).
2. **Switch signing to the new key:** Configure Auth Service to sign all new JWTs with `key-2026-02` while keeping `key-2026-01` in `/.well-known/jwks.json` for at least 15+ minutes (longer than Access Token TTL + JWKS cache TTL).
3. **Retire the old key:** Once all tokens signed by `key-2026-01` have expired, remove `key-2026-01` from `/.well-known/jwks.json` and destroy the old private key.

</details>

### Challenge 2: Preventing JWKS Cache-Miss DDoS
In `JWKSVerifier.getPublicKey`, every unknown `kid` triggers an HTTP call to `jwksURL`. How could an attacker abuse this, and how do you protect your Auth Service?

<details>
<summary>Show solution</summary>

An attacker can send 10,000 requests with fake headers like `"kid": "random-1"`, `"kid": "random-2"`, forcing your microservice to hammer the Auth Service's `/.well-known/jwks.json` endpoint. Fix: add a **minimum refresh cooldown** (e.g., allow `refreshKeys()` at most once every 30 seconds using a `lastRefresh` timestamp + `sync.Mutex` or `golang.org/x/sync/singleflight`).

</details>

---

**Previous part:** [Part 4 - Short-Lived Access Tokens & Refresh Token Rotation](/en/blog/jwt-go-04-refresh-token-rotation-logout) | **Next part:** [Part 6 - Classic JWT Attacks, Automated Testing (`httptest` + `cookiejar`), & Production Go Checklist](/en/blog/jwt-go-06-serangan-jwt-testing-checklist-produksi)
