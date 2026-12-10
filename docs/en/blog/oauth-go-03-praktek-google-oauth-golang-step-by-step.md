---
title: "Step-by-Step Practice: Implementing Login with Google in Golang (golang.org/x/oauth2 + PKCE + state)"
---

# Step-by-Step Practice: Implementing "Login with Google" in Golang (`golang.org/x/oauth2` + PKCE + `state`)

Time for real hands-on code! In this part, we will build a working **Golang** server that implements **"Login with Google"** securely using the official **`golang.org/x/oauth2`** library, complete with **PKCE (`S256`)** and **`state` anti-CSRF** stored in temporary **`HttpOnly` Cookies**.

## 1. Step 1: Register Your App in Google Cloud Console (3 Minutes)

Follow these exact steps to get your `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`:

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a new project (e.g., `go-oauth-lab`).
2. Go to **APIs & Services -> OAuth consent screen** (or **Google Auth Platform -> Overview**).
   - Choose **External** (so any Gmail account can test).
   - Fill in **App name** (e.g., `Go OAuth Lab`) and **User support email**.
   - Under **Test users**, add your own Gmail address so you can sign in while the app is in *Testing* mode.
3. Go to **Credentials -> Create Credentials -> OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized redirect URIs**: enter this exact URL (no trailing slash!):
     ```text
     http://localhost:8080/auth/google/callback
     ```
4. Click **Create**, then copy your **Client ID** and **Client Secret**.

> **Important:** Never hardcode `GOOGLE_CLIENT_SECRET` in your Go source code or commit it to Git! Always load it via environment variables.

## 2. Step 2: Initialize the Go Project & Install `golang.org/x/oauth2`

```bash
mkdir oauth-go-lab
cd oauth-go-lab
go mod init oauth-go-lab
go get golang.org/x/oauth2
```

Modern `golang.org/x/oauth2` ships with **built-in PKCE helpers**: `oauth2.GenerateVerifier()`, `oauth2.S256ChallengeOption(verifier)`, and `oauth2.VerifierOption(verifier)`!

## 3. Step 3: Writing the "Login with Google" Server (`cmd/google/main.go`)

Create `cmd/google/main.go`:

```go
package main

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"

	"golang.org/x/oauth2"
	"golang.org/x/oauth2/google"
)

const (
	cookieOAuthState    = "oauth_state"
	cookieOAuthVerifier = "oauth_pkce_verifier"
)

type GoogleUserInfo struct {
	Sub           string `json:"sub"`
	Email         string `json:"email"`
	EmailVerified bool   `json:"email_verified"`
	Name          string `json:"name"`
	Picture       string `json:"picture"`
}

type App struct {
	googleCfg *oauth2.Config
	isProd    bool
}

func randomState() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

func (a *App) setTempCookie(w http.ResponseWriter, name, value string) {
	http.SetCookie(w, &http.Cookie{
		Name:     name,
		Value:    value,
		Path:     "/auth/google/callback", // Scoped strictly to the callback endpoint!
		HttpOnly: true,
		Secure:   a.isProd,
		SameSite: http.SameSiteLaxMode, // MUST be Lax (NOT Strict!) so the browser sends it on Google's redirect
		MaxAge:   300,                  // Valid for 5 minutes
	})
}

func (a *App) clearTempCookie(w http.ResponseWriter, name string) {
	http.SetCookie(w, &http.Cookie{
		Name:     name,
		Value:    "",
		Path:     "/auth/google/callback",
		HttpOnly: true,
		Secure:   a.isProd,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})
}

// 1. Minimal home page with Login with Google link
func (a *App) handleHome(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	fmt.Fprint(w, `<h1>Go OAuth 2.0 Lab</h1><a href="/auth/google/login">Login with Google</a>`)
}

// 2. Starts Authorization Code Flow + PKCE (S256) + state
func (a *App) handleGoogleLogin(w http.ResponseWriter, r *http.Request) {
	state, err := randomState()
	if err != nil {
		http.Error(w, "failed to generate state", http.StatusInternalServerError)
		return
	}

	// Generate cryptographic PKCE code_verifier
	verifier := oauth2.GenerateVerifier()

	// Store state & verifier inside temporary HttpOnly Cookies
	a.setTempCookie(w, cookieOAuthState, state)
	a.setTempCookie(w, cookieOAuthVerifier, verifier)

	// Build Google consent URL with S256 code_challenge
	authURL := a.googleCfg.AuthCodeURL(
		state,
		oauth2.S256ChallengeOption(verifier),
		oauth2.AccessTypeOnline,
	)

	http.Redirect(w, r, authURL, http.StatusFound)
}

// 3. Handles Google callback, validates state, exchanges code -> tokens
func (a *App) handleGoogleCallback(w http.ResponseWriter, r *http.Request) {
	// Always clear temporary cookies once callback finishes
	defer a.clearTempCookie(w, cookieOAuthState)
	defer a.clearTempCookie(w, cookieOAuthVerifier)

	// Check if user cancelled consent on Google's screen
	if errMsg := r.URL.Query().Get("error"); errMsg != "" {
		http.Error(w, "login cancelled or denied: "+errMsg, http.StatusUnauthorized)
		return
	}

	// A. Validate anti-CSRF state (constant-time compare)
	stateCookie, err := r.Cookie(cookieOAuthState)
	if err != nil || stateCookie.Value == "" {
		http.Error(w, "missing or expired oauth state cookie", http.StatusBadRequest)
		return
	}
	queryState := r.URL.Query().Get("state")
	if subtle.ConstantTimeCompare([]byte(stateCookie.Value), []byte(queryState)) != 1 {
		http.Error(w, "invalid oauth state (possible CSRF)", http.StatusForbidden)
		return
	}

	// B. Read PKCE code_verifier from temporary cookie
	verifierCookie, err := r.Cookie(cookieOAuthVerifier)
	if err != nil || verifierCookie.Value == "" {
		http.Error(w, "missing pkce verifier cookie", http.StatusBadRequest)
		return
	}

	code := r.URL.Query().Get("code")
	if code == "" {
		http.Error(w, "missing authorization code", http.StatusBadRequest)
		return
	}

	// C. Back-Channel Exchange: swap code + client_secret + code_verifier for Google tokens
	tok, err := a.googleCfg.Exchange(
		r.Context(),
		code,
		oauth2.VerifierOption(verifierCookie.Value),
	)
	if err != nil {
		log.Printf("oauth exchange error: %v", err)
		http.Error(w, "failed to exchange authorization code", http.StatusUnauthorized)
		return
	}

	// D. Fetch user profile from Google's OIDC UserInfo endpoint
	client := a.googleCfg.Client(r.Context(), tok)
	resp, err := client.Get("https://openidconnect.googleapis.com/v1/userinfo")
	if err != nil {
		http.Error(w, "failed to fetch Google user profile", http.StatusBadGateway)
		return
	}
	defer resp.Body.Close()

	var profile GoogleUserInfo
	if err := json.NewDecoder(resp.Body).Decode(&profile); err != nil {
		http.Error(w, "failed to decode Google profile", http.StatusInternalServerError)
		return
	}

	// Display profile JSON for now (in Parts 4 & 5 we link DB users & issue JWT HttpOnly Cookies!)
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"message": "Login with Google succeeded!",
		"profile": profile,
	})
}

func main() {
	clientID := os.Getenv("GOOGLE_CLIENT_ID")
	clientSecret := os.Getenv("GOOGLE_CLIENT_SECRET")
	if clientID == "" || clientSecret == "" {
		log.Fatal("Please set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET env vars first!")
	}

	cfg := &oauth2.Config{
		ClientID:     clientID,
		ClientSecret: clientSecret,
		RedirectURL:  "http://localhost:8080/auth/google/callback",
		Scopes:       []string{"openid", "email", "profile"},
		Endpoint:     google.Endpoint,
	}

	app := &App{
		googleCfg: cfg,
		isProd:    os.Getenv("APP_ENV") == "production",
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /", app.handleHome)
	mux.HandleFunc("GET /auth/google/login", app.handleGoogleLogin)
	mux.HandleFunc("GET /auth/google/callback", app.handleGoogleCallback)

	log.Println("OAuth server running at http://localhost:8080")
	log.Fatal(http.ListenAndServe(":8080", mux))
}
```

## 4. Step 4: Run & Test in Your Browser!

Export your credentials and run the server:

```bash
# macOS / Linux
export GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
export GOOGLE_CLIENT_SECRET="your-client-secret"
go run ./cmd/google
```

```powershell
# Windows PowerShell
$env:GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
$env:GOOGLE_CLIENT_SECRET="your-client-secret"
go run ./cmd/google
```

Open `http://localhost:8080`, click **Login with Google**, pick your Gmail account, and you will receive a JSON response containing `sub`, `email`, `email_verified: true`, `name`, and `picture`!

> **Why MUST `SameSite` be `http.SameSiteLaxMode` (and NOT `SameSiteStrictMode`)?**
> When Google redirects the browser back to `/auth/google/callback`, that counts as a **cross-site top-level GET navigation**. If `oauth_state` uses `SameSite=Strict`, the browser **withholds the cookie**, causing every login attempt to fail with *"missing oauth state cookie"*!

## 5. Official References

- [Go `golang.org/x/oauth2` Package Documentation](https://pkg.go.dev/golang.org/x/oauth2)
- [Google Identity - OAuth 2.0 for Web Server Applications](https://developers.google.com/identity/protocols/oauth2/web-server)

---

## Mini Challenges

### Challenge 1: Debugging `Error 400: redirect_uri_mismatch`
After clicking **Login with Google**, Google shows `Error 400: redirect_uri_mismatch`. Name the 3 most common causes and how to fix them.

<details>
<summary>Show solution</summary>

Google performs a strict **exact string match** on `RedirectURL`:
1. Trailing slash mismatch (`http://localhost:8080/auth/google/callback/` vs without `/`).
2. Hostname or scheme mismatch (`127.0.0.1` vs `localhost`, or `http://` vs `https://`).
3. Port mismatch (`:8080` vs `:3000`) or forgetting to click **Save** in Google Cloud Console (allow 1 to 5 minutes for propagation).

</details>

### Challenge 2: Forcing the Account Chooser (`prompt=select_account`)
By default, if the browser only has 1 active Google account, Google silently logs it in without showing an account picker. Add one option to `a.googleCfg.AuthCodeURL(...)` so users can always choose which Gmail account to sign in with.

<details>
<summary>Show solution</summary>

Pass `oauth2.SetAuthURLParam("prompt", "select_account")` to `AuthCodeURL`:

```go
authURL := a.googleCfg.AuthCodeURL(
	state,
	oauth2.S256ChallengeOption(verifier),
	oauth2.AccessTypeOnline,
	oauth2.SetAuthURLParam("prompt", "select_account"),
)
```

</details>

---

**Previous part:** [Part 2 - Authorization Code Flow + PKCE (`S256`) & `state`](/en/blog/oauth-go-02-authorization-code-flow-pkce-state) | **Next part:** [Part 4 - Verifying OIDC `ID Tokens` (`coreos/go-oidc`), Login with GitHub, & Safe Database Account Linking](/en/blog/oauth-go-04-oidc-id-token-github-account-linking)
