---
title: "Verifying OIDC ID Tokens (coreos/go-oidc), Login with GitHub, & Safe Database Account Linking"
---

# Verifying OIDC `ID Tokens` (`coreos/go-oidc`), Login with GitHub, & Safe Database Account Linking

In Part 3, we signed in with Google and called `/v1/userinfo`. In production, there is a faster, safer, OIDC-standard approach: **verifying the `id_token` (JWT) locally using `github.com/coreos/go-oidc/v3/oidc`** (which fetches and caches Google's JWKS automatically!), plus implementing **Login with GitHub** (plain OAuth 2.0, non-OIDC) and designing a **PostgreSQL Account Linking schema resistant to Account Takeover**!

## 1. Verifying OIDC `ID Tokens` with `coreos/go-oidc/v3/oidc`

When you include the `openid` scope, Google's `Exchange()` response already contains an `id_token` (an RS256-signed JWT). Why verify it directly instead of calling `/userinfo`?
- Eliminates an extra network round-trip to Google on every login (Google's JWKS keys are cached locally).
- `coreos/go-oidc` automatically validates the **RS256 JWKS signature**, **`iss`**, **`aud == ClientID`**, **`exp`**, and **`nonce`**!

Install the library:

```bash
go get github.com/coreos/go-oidc/v3/oidc
```

Complete Go implementation:

```go
package auth

import (
	"context"
	"errors"
	"fmt"

	"github.com/coreos/go-oidc/v3/oidc"
	"golang.org/x/oauth2"
)

type OIDCClaims struct {
	Subject       string `json:"sub"`
	Email         string `json:"email"`
	EmailVerified bool   `json:"email_verified"`
	Name          string `json:"name"`
	Picture       string `json:"picture"`
	Nonce         string `json:"nonce"`
}

type GoogleOIDC struct {
	OAuthConfig *oauth2.Config
	Verifier    *oidc.IDTokenVerifier
}

func NewGoogleOIDC(ctx context.Context, clientID, clientSecret, redirectURL string) (*GoogleOIDC, error) {
	// Automatically discovers https://accounts.google.com/.well-known/openid-configuration & JWKS!
	provider, err := oidc.NewProvider(ctx, "https://accounts.google.com")
	if err != nil {
		return nil, fmt.Errorf("init google oidc provider: %w", err)
	}

	cfg := &oauth2.Config{
		ClientID:     clientID,
		ClientSecret: clientSecret,
		RedirectURL:  redirectURL,
		Endpoint:     provider.Endpoint(),
		Scopes:       []string{oidc.ScopeOpenID, "email", "profile"},
	}

	verifier := provider.Verifier(&oidc.Config{
		ClientID: clientID, // MUST match the aud claim in the ID Token!
	})

	return &GoogleOIDC{
		OAuthConfig: cfg,
		Verifier:    verifier,
	}, nil
}

// VerifyIDToken validates the JWKS signature, aud, iss, exp, and nonce.
func (g *GoogleOIDC) VerifyIDToken(ctx context.Context, tok *oauth2.Token, expectedNonce string) (*OIDCClaims, error) {
	rawIDToken, ok := tok.Extra("id_token").(string)
	if !ok || rawIDToken == "" {
		return nil, errors.New("missing id_token in oauth response")
	}

	idToken, err := g.Verifier.Verify(ctx, rawIDToken)
	if err != nil {
		return nil, fmt.Errorf("verify id_token: %w", err)
	}

	var claims OIDCClaims
	if err := idToken.Claims(&claims); err != nil {
		return nil, fmt.Errorf("parse id_token claims: %w", err)
	}

	if expectedNonce != "" && claims.Nonce != expectedNonce {
		return nil, errors.New("nonce mismatch (possible replay attack)")
	}

	return &claims, nil
}
```

> **`nonce` Tip:** Just like `state`, generate a random `nonce`, save it in a temporary `HttpOnly` Cookie, and pass `oidc.Nonce(nonce)` to `AuthCodeURL(...)` to stop `id_token` replay attacks!

## 2. Login with GitHub in Golang (Pure OAuth 2.0, Non-OIDC)

Not every provider supports OIDC. **GitHub** uses plain OAuth 2.0: after `Exchange()`, there is no `id_token`. Instead, call 2 GitHub API endpoints using the Access Token:
1. `GET https://api.github.com/user` -> retrieves the permanent numeric `id`, `login`, and `name`.
2. `GET https://api.github.com/user/emails` -> **required** because many developers keep their email private (`email: null` in `/user`)! Always pick the entry where **`primary == true && verified == true`**.

Setup on GitHub: **Settings -> Developer settings -> OAuth Apps -> New OAuth App**, setting Callback URL to `http://localhost:8080/auth/github/callback`.

```go
package auth

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"

	"golang.org/x/oauth2"
	"golang.org/x/oauth2/github"
)

type OAuthIdentity struct {
	Provider       string // "google" or "github"
	ProviderUserID string // Google "sub" or GitHub numeric ID
	Email          string
	EmailVerified  bool
	Name           string
}

func NewGitHubConfig(clientID, clientSecret, redirectURL string) *oauth2.Config {
	return &oauth2.Config{
		ClientID:     clientID,
		ClientSecret: clientSecret,
		RedirectURL:  redirectURL,
		Scopes:       []string{"read:user", "user:email"},
		Endpoint:     github.Endpoint,
	}
}

func FetchGitHubIdentity(ctx context.Context, cfg *oauth2.Config, tok *oauth2.Token) (*OAuthIdentity, error) {
	client := cfg.Client(ctx, tok)

	// 1. Fetch basic GitHub profile
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, "https://api.github.com/user", nil)
	req.Header.Set("Accept", "application/vnd.github+json")
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	var ghUser struct {
		ID    int64  `json:"id"`
		Login string `json:"login"`
		Name  string `json:"name"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&ghUser); err != nil {
		return nil, err
	}
	if ghUser.ID == 0 {
		return nil, errors.New("empty github user id")
	}

	// 2. Fetch verified email addresses (requires user:email scope)
	emailReq, _ := http.NewRequestWithContext(ctx, http.MethodGet, "https://api.github.com/user/emails", nil)
	emailReq.Header.Set("Accept", "application/vnd.github+json")
	emailResp, err := client.Do(emailReq)
	if err != nil {
		return nil, err
	}
	defer emailResp.Body.Close()

	var emails []struct {
		Email    string `json:"email"`
		Primary  bool   `json:"primary"`
		Verified bool   `json:"verified"`
	}
	if err := json.NewDecoder(emailResp.Body).Decode(&emails); err != nil {
		return nil, err
	}

	var primaryEmail string
	var verified bool
	for _, e := range emails {
		if e.Primary && e.Verified {
			primaryEmail = e.Email
			verified = true
			break
		}
	}
	if primaryEmail == "" {
		return nil, fmt.Errorf("github account has no primary verified email")
	}

	name := ghUser.Name
	if name == "" {
		name = ghUser.Login
	}

	return &OAuthIdentity{
		Provider:       "github",
		ProviderUserID: strconv.FormatInt(ghUser.ID, 10),
		Email:          primaryEmail,
		EmailVerified:  verified,
		Name:           name,
	}, nil
}
```

## 3. Safe Database Account Linking Schema (Preventing Account Takeover!)

A classic beginner mistake is matching OAuth logins solely by `email` or adding `google_id` and `github_id` columns straight onto the `users` table.

### Clean PostgreSQL Schema: Separate `users` & `oauth_accounts`

```sql
CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           VARCHAR(255) UNIQUE NOT NULL,
    email_verified  BOOLEAN NOT NULL DEFAULT FALSE,
    password_hash   TEXT, -- NULL when user signed up purely via OAuth!
    name            VARCHAR(120) NOT NULL,
    role            VARCHAR(32) NOT NULL DEFAULT 'member',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE oauth_accounts (
    provider          VARCHAR(32) NOT NULL,  -- 'google', 'github'
    provider_user_id  VARCHAR(128) NOT NULL, -- Google 'sub' or GitHub numeric ID
    user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (provider, provider_user_id)
);

CREATE INDEX idx_oauth_accounts_user_id ON oauth_accounts (user_id);
```

### Golden Rules of Account Linking

When your callback receives `OAuthIdentity{Provider, ProviderUserID, Email, EmailVerified}`:

1. **Step 1 (Lookup by Provider Identity):** Query `(provider, provider_user_id)` in `oauth_accounts`.
   - If **found** -> sign in as `user_id` immediately! Even if the user changed their email on Google/GitHub, the immutable `sub` / `ghUser.ID` keeps their account intact!
2. **Step 2 (Auto-Link by Email Only When Verified):** If not in `oauth_accounts`, check if `email` already exists in `users`.
   - **HARD RULE:** Only auto-link when **`identity.EmailVerified == true`** AND the local account is verified (or you invalidate any unverified pre-created password)!
   - If **`EmailVerified == false`**, **NEVER auto-link!** Reject it or require password login first. Auto-linking unverified emails lets attackers register with a victim's email on another provider and **hijack the victim's account (Account Takeover)**!
3. **Step 3 (New User):** If `email` does not exist in `users`, run `INSERT INTO users` + `INSERT INTO oauth_accounts` inside a **single database transaction**.

## 4. Official References

- [coreos/go-oidc/v3/oidc Go Package Documentation](https://pkg.go.dev/github.com/coreos/go-oidc/v3/oidc)
- [GitHub Docs - Authorizing OAuth Apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps)
- [Google Identity - OpenID Connect (`sub` & `email_verified`)](https://developers.google.com/identity/openid-connect/openid-connect)

---

## Mini Challenges

### Challenge 1: Why Key on `sub` / `ghUser.ID` Instead of `email`?
A user first signs in with Google Workspace email `budi.old@gmail.com`. Six months later, their company renames their Google Workspace domain to `budi.new@company.com`. What happens if your app keys users on `email` vs `(provider='google', provider_user_id=sub)`?

<details>
<summary>Show solution</summary>

If you match only by `email`, your app treats `budi.new@company.com` as a brand-new account and the user loses access to all existing data. Storing `(provider, provider_user_id)` using Google's immutable `sub` claim guarantees the user is matched to the exact same local `users.id` even after changing email addresses.

</details>

### Challenge 2: Defending Against Pre-Account Takeover
An attacker knows the victim uses `ceo@startup.io`. Before the CEO ever visits your app, the attacker registers via email+password using `ceo@startup.io` (leaving `users.email_verified = FALSE` because the attacker cannot read the CEO's inbox). The next day, the CEO clicks **"Login with Google"** with `ceo@startup.io`. Why is blindly linking Google to that `users` row dangerous, and how do you fix it?

<details>
<summary>Show solution</summary>

If you simply link Google to the existing row, the attacker still knows the password they set on that row and can log in later to **read all of the CEO's private data**! Fix: whenever a verified OAuth login matches an existing row where `users.email_verified = FALSE`, **clear `password_hash = NULL`**, flip `email_verified = TRUE`, and revoke all prior sessions before inserting into `oauth_accounts`.

</details>

---

**Previous part:** [Part 3 - Implementing Login with Google in Golang](/en/blog/oauth-go-03-praktek-google-oauth-golang-step-by-step) | **Next part:** [Part 5 - Connecting OAuth Callbacks to Your Own App Session (JWT `HttpOnly` Cookies for Vue/React SPA + Mobile Deep Links)](/en/blog/oauth-go-05-menghubungkan-oauth-dengan-jwt-session-spa)
