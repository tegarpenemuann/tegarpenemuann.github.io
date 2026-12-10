---
title: "Machine-to-Machine (Client Credentials Flow), OAuth Security Pitfalls, Mock Provider Testing, & Production Checklist"
---

# Machine-to-Machine (`Client Credentials Flow`), OAuth Security Pitfalls, Mock Provider Testing, & Production Checklist

In the finale of our **OAuth 2.0 & OIDC with Golang** series, we complete the picture with 3 production essentials:
1. **`Client Credentials Flow`** for **Machine-to-Machine (M2M)** microservice communication with no human user.
2. **5 Fatal OAuth 2.0 Security Pitfalls** and how to eliminate them in Go.
3. **Offline Automated OAuth Testing with a Mock Provider (`httptest`)** + **Production Launch Checklist**.

## 1. Machine-to-Machine (M2M): `Client Credentials Flow` in Golang

Not every API call has a human user clicking a login button. Suppose a midnight **Go Invoice Worker** needs to call your **Notification Service API** to email invoices. There is no browser, no redirect, and no user!

This is what **OAuth 2.0 Client Credentials Grant (RFC 6749 Section 4.4)** was designed for:

```mermaid
sequenceDiagram
    participant Cron as Invoice Worker (Golang Client)
    participant Auth as Authorization Server (Auth0 / Keycloak)
    participant API as Notification Service API

    Cron->>Auth: 1. POST /oauth/token (grant_type=client_credentials, client_id, client_secret, scope)
    Auth-->>Cron: 2. JSON { access_token (JWT), expires_in: 3600 }
    Cron->>API: 3. POST /v1/send-invoice (Authorization: Bearer <access_token>)
    API->>API: 4. Verify JWT via JWKS + check scope "invoice:send"
    API-->>Cron: 5. 200 OK
```

Go's `golang.org/x/oauth2/clientcredentials` package makes this effortless and **automatically caches and refreshes tokens before expiry** via `cfg.Client(ctx)`!

```go
package main

import (
	"context"
	"fmt"
	"io"
	"log"
	"os"
	"time"

	"golang.org/x/oauth2/clientcredentials"
)

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	cfg := &clientcredentials.Config{
		ClientID:     os.Getenv("M2M_CLIENT_ID"),
		ClientSecret: os.Getenv("M2M_CLIENT_SECRET"),
		TokenURL:     os.Getenv("M2M_TOKEN_URL"), // e.g., https://auth.company.com/oauth/token
		Scopes:       []string{"invoice:send"},
	}

	// httpClient automatically fetches the Access Token, caches it in memory,
	// injects "Authorization: Bearer ...", and refreshes it before expiration!
	httpClient := cfg.Client(ctx)

	resp, err := httpClient.Get("https://api.company.com/v1/health-m2m")
	if err != nil {
		log.Fatalf("M2M API request failed: %v", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	fmt.Printf("Status: %d\nBody: %s\n", resp.StatusCode, string(body))
}
```

## 2. 5 Fatal OAuth 2.0 Security Pitfalls (and How Go Stops Them)

| Security Pitfall | Attack Impact | How to Fix It in Go |
|---|---|---|
| **1. Skipping `state` validation** | Login CSRF (victim is logged into the attacker's account) | Store random 32-byte `state` in an `HttpOnly` Cookie & check with `subtle.ConstantTimeCompare` |
| **2. Omitting PKCE (`S256`)** | Authorization Code interception | Always pass `oauth2.S256ChallengeOption(verifier)` + `oauth2.VerifierOption(verifier)` |
| **3. Open Redirect on `?next=` param** | Victim gets redirected to phishing site `https://evil.com` after login | Strictly allow relative paths starting with a single `/` (reject `//evil.com`!) |
| **4. Putting tokens in Redirect URL** | Token leaks via Browser History, proxy logs, and `Referer` | Use **BFF + `HttpOnly` Cookies** and redirect cleanly to `/dashboard` |
| **5. Auto-linking unverified emails** | Pre-Account Takeover | Key accounts by `(provider, provider_user_id)` and require `email_verified == true` |

### Anti-Open-Redirect Helper in Go

If you support *"return to the page the user visited before login (`?next=/settings`)"*, always sanitize the redirect target:

```go
func sanitizeNextPath(raw string) string {
	// Must start with a single "/", NEVER "//evil.com" or "https://evil.com"
	if raw == "" || raw[0] != '/' || (len(raw) > 1 && raw[1] == '/') {
		return "/dashboard"
	}
	return raw
}
```

## 3. Offline Automated OAuth Testing with a Mock Provider (`httptest`)

How do you test your entire OAuth redirect + PKCE + `state` callback in CI/CD without hitting live Google servers? Spin up an **`httptest.NewServer` Mock OAuth Provider** and point `oauth2.Config.Endpoint` to it!

```go
package auth_test

import (
	"encoding/json"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"testing"

	"golang.org/x/oauth2"
)

func TestOAuthFlowWithMockProvider(t *testing.T) {
	// 1. Mock OAuth Provider simulating Google/GitHub /authorize and /token
	mockIdP := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/authorize":
			redirectURI := r.URL.Query().Get("redirect_uri")
			state := r.URL.Query().Get("state")
			if r.URL.Query().Get("code_challenge_method") != "S256" {
				t.Errorf("PKCE S256 challenge must be sent!")
			}
			http.Redirect(w, r, redirectURI+"?code=mock-auth-code&state="+state, http.StatusFound)

		case "/token":
			if err := r.ParseForm(); err != nil {
				http.Error(w, "bad form", http.StatusBadRequest)
				return
			}
			if r.FormValue("code") != "mock-auth-code" || r.FormValue("code_verifier") == "" {
				http.Error(w, "invalid code or missing pkce verifier", http.StatusBadRequest)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]any{
				"access_token": "mock-provider-access-token",
				"token_type":   "Bearer",
				"expires_in":   3600,
			})
		}
	}))
	defer mockIdP.Close()

	// 2. Our app server wired to mockIdP
	var appServer *httptest.Server
	oauthCfg := &oauth2.Config{
		ClientID:     "test-client-id",
		ClientSecret: "test-client-secret",
		Endpoint: oauth2.Endpoint{
			AuthURL:  mockIdP.URL + "/authorize",
			TokenURL: mockIdP.URL + "/token",
		},
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /auth/login", func(w http.ResponseWriter, r *http.Request) {
		state := "test-state-123"
		verifier := oauth2.GenerateVerifier()
		http.SetCookie(w, &http.Cookie{Name: "oauth_state", Value: state, Path: "/", HttpOnly: true})
		http.SetCookie(w, &http.Cookie{Name: "oauth_verifier", Value: verifier, Path: "/", HttpOnly: true})
		http.Redirect(w, r, oauthCfg.AuthCodeURL(state, oauth2.S256ChallengeOption(verifier)), http.StatusFound)
	})

	mux.HandleFunc("GET /auth/callback", func(w http.ResponseWriter, r *http.Request) {
		st, err := r.Cookie("oauth_state")
		if err != nil || st.Value != r.URL.Query().Get("state") {
			http.Error(w, "state mismatch", http.StatusForbidden)
			return
		}
		vf, err := r.Cookie("oauth_verifier")
		if err != nil {
			http.Error(w, "missing verifier", http.StatusBadRequest)
			return
		}
		tok, err := oauthCfg.Exchange(r.Context(), r.URL.Query().Get("code"), oauth2.VerifierOption(vf.Value))
		if err != nil {
			http.Error(w, err.Error(), http.StatusUnauthorized)
			return
		}
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("logged_in:" + tok.AccessToken))
	})

	appServer = httptest.NewServer(mux)
	defer appServer.Close()
	oauthCfg.RedirectURL = appServer.URL + "/auth/callback"

	// 3. Execute the full browser redirect chain via cookiejar!
	jar, _ := cookiejar.New(nil)
	client := &http.Client{Jar: jar}

	resp, err := client.Get(appServer.URL + "/auth/login")
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK after full OAuth + PKCE redirect, got %d", resp.StatusCode)
	}
}
```

Run `go test -v -race ./...` and your entire OAuth + PKCE + `state` pipeline is verified in under 50 milliseconds offline!

## 4. Production OAuth 2.0 & OIDC Launch Checklist (Golang)

- **HTTPS Everywhere:** Production `RedirectURL` values must use `https://` and all cookies must enable `Secure: true`.
- **Secrets Management:** Load `CLIENT_SECRET` from env vars or Secret Manager; never commit to Git.
- **PKCE (`S256`) + `state` + `nonce`:** Always enabled, stored in short-lived `HttpOnly; SameSite=Lax` Cookies (5 min) and cleared immediately on callback (`MaxAge: -1`).
- **OIDC Verification:** Validate `id_token` via `coreos/go-oidc/v3/oidc` (JWKS signature, `aud`, `iss`, `exp`, `nonce`).
- **Safe Account Linking:** Store `(provider, provider_user_id)` in a dedicated `oauth_accounts` table; never auto-link unless `email_verified == true`.
- **Own App Sessions:** Mint your own short-lived Access JWT + Refresh Token Rotation inside **`HttpOnly` Cookies**, then redirect cleanly to the frontend without tokens in the URL.
- **Safe Error Handling:** Log raw `Exchange()` errors server-side with request IDs; never leak internal provider error details to end users.

## 5. Official References

- [Go `golang.org/x/oauth2/clientcredentials` Documentation](https://pkg.go.dev/golang.org/x/oauth2/clientcredentials)
- [RFC 9700 - OAuth 2.0 Security Best Current Practice](https://datatracker.ietf.org/doc/html/rfc9700)
- [OWASP OAuth 2.0 Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/OAuth2_Cheat_Sheet.html)

---

## Mini Challenges

### Challenge 1: Writing a CSRF State Mismatch Test
How would you add a second test `TestOAuthCallback_RejectsStateMismatch` to guarantee `/auth/callback` returns `403 Forbidden` when `?state=hacker-state` does not match the browser cookie?

<details>
<summary>Show solution</summary>

Send a direct `GET` request to `appServer.URL + "/auth/callback?code=mock-auth-code&state=hacker-state"` with a mismatched `oauth_state=real-state-123` cookie (or no cookie at all), and assert `resp.StatusCode == http.StatusForbidden` (`403`). This verifies your anti-CSRF guard cannot be bypassed.

</details>

### Challenge 2: Choosing `Client Credentials` vs `Authorization Code + PKCE`
Pick the right OAuth 2.0 flow for each scenario:
1. A SaaS web dashboard allowing employees to sign in with their company Google account.
2. A background Go warehouse-sync daemon polling a partner ERP API every 5 minutes.

<details>
<summary>Show solution</summary>

1. **SaaS web dashboard (human user):** Use **Authorization Code Flow + PKCE (OIDC)** with the BFF + JWT `HttpOnly` Cookie pattern.
2. **Background Go sync daemon (Machine-to-Machine, no user):** Use **Client Credentials Flow** (`golang.org/x/oauth2/clientcredentials`) so the daemon authenticates itself with `client_id` and `client_secret`.

</details>

---

**Previous part:** [Part 5 - Connecting OAuth Callbacks to JWT `HttpOnly` Cookies (SPA & Mobile)](/en/blog/oauth-go-05-menghubungkan-oauth-dengan-jwt-session-spa)

**Want to master JWT signing, Refresh Token Rotation, & Asymmetric `RS256` + `JWKS`?** Read the companion series: **[Learn JWT (JSON Web Token) Step-by-Step with Golang (Part 1)](/en/blog/jwt-go-01-pengenalan-struktur-jwt-session)**!
