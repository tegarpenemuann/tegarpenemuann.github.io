---
title: "Connecting OAuth Callbacks to Your Own App Session (JWT HttpOnly Cookies for Vue/React SPA + Mobile Deep Links)"
---

# Connecting OAuth Callbacks to Your Own App Session (JWT `HttpOnly` Cookies for Vue/React SPA + Mobile Deep Links)

This is the bridge every fullstack engineer looks for, connecting our **[Learn JWT with Golang](/en/blog/jwt-go-01-pengenalan-struktur-jwt-session)** series directly to this **OAuth 2.0 & OIDC** series!

The big question: *"Once Google or GitHub finishes calling `/auth/google/callback` on my Golang backend, how does my Vue/React SPA (`http://localhost:5173`) safely know that the user is logged in?"*

## 1. The Anti-Pattern You MUST Avoid!

Many outdated tutorials end the OAuth callback like this:

```go
// NEVER DO THIS! MAJOR SECURITY FLAW!
http.Redirect(w, r, "http://localhost:5173/auth-success?token="+accessJWT, http.StatusFound)
```

And then the SPA reads `window.location.search` and saves the JWT in `localStorage`! **Why is this dangerous?**
1. The JWT is recorded permanently in **Browser History**, proxy/server logs, and leaked via HTTP `Referer` headers.
2. Any token saved in `localStorage` can be stolen instantly by **XSS** (`localStorage.getItem("token")`).

## 2. Production Architecture: BFF Pattern + JWT `HttpOnly` Cookies (Web SPA)

The gold-standard architecture for modern web apps (Vue / React / Next.js + Golang API) is **Backend-for-Frontend (BFF) + `HttpOnly` Cookies**:

```mermaid
sequenceDiagram
    participant SPA as Frontend SPA (localhost:5173)
    participant Go as Golang Backend (localhost:8080)
    participant IdP as Google OIDC

    SPA->>Go: 1. window.location.href = "http://localhost:8080/auth/google/login"
    Go-->>SPA: 2. Redirect to Google (+ state & PKCE in HttpOnly Cookies)
    SPA->>IdP: 3. User signs in & clicks Allow on Google
    IdP-->>Go: 4. Redirect to /auth/google/callback?code=...&state=...
    Go->>IdP: 5. Exchange code -> Verify ID Token -> Upsert User in DB
    Note over Go: Mint OUR OWN Access JWT (15m) & Refresh Token (7d)!
    Go-->>SPA: 6. Set-Cookie: access_token & refresh_token (HttpOnly; SameSite=Lax)<br/>+ 302 CLEAN Redirect to http://localhost:5173/dashboard (NO tokens in URL!)
    SPA->>Go: 7. fetch("http://localhost:8080/api/me", { credentials: "include" })
    Go-->>SPA: 8. 200 OK { id, email, name, role }
```

> **Key Distinction:** Do **NOT** use Google's Access Token as your own API's session token! Google's token is only for calling Google APIs. For your own API endpoints, your Golang backend mints **your own Access JWT + Refresh Token** (exactly as built in [JWT Series Part 4](/en/blog/jwt-go-04-refresh-token-rotation-logout))!

## 3. Step-by-Step Implementation in Golang

### A. Proper CORS Middleware for `HttpOnly` Cookies

When your SPA (`http://localhost:5173`) calls your Go API (`http://localhost:8080`) with `credentials: "include"`, browsers **forbid** `Access-Control-Allow-Origin: *`. Always specify the exact origin!

```go
func CORSMiddleware(allowedOrigin string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Access-Control-Allow-Origin", allowedOrigin)
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")

			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
```

### B. Finishing OAuth Login with `HttpOnly` Cookies + Clean Redirect

```go
func (a *App) finishOAuthLogin(w http.ResponseWriter, r *http.Request, user LocalUser) {
	// 1. Mint our own short-lived Access JWT (15m)
	accessJWT, err := a.jwtManager.Sign(user.ID, user.Email, user.Role)
	if err != nil {
		http.Error(w, "failed to mint access token", http.StatusInternalServerError)
		return
	}

	// 2. Mint Refresh Token (7d) & store SHA-256 hash in DB (with Rotation)
	refreshRaw, err := a.refreshStore.Issue(user.ID, user.Email, user.Role, 7*24*time.Hour)
	if err != nil {
		http.Error(w, "failed to mint refresh token", http.StatusInternalServerError)
		return
	}

	// 3. Save both in HttpOnly Cookies (XSS-safe, zero tokens in URL!)
	http.SetCookie(w, &http.Cookie{
		Name:     "access_token",
		Value:    accessJWT,
		Path:     "/",
		HttpOnly: true,
		Secure:   a.isProd,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   15 * 60,
	})
	http.SetCookie(w, &http.Cookie{
		Name:     "refresh_token",
		Value:    refreshRaw,
		Path:     "/auth",
		HttpOnly: true,
		Secure:   a.isProd,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   7 * 24 * 3600,
	})

	// 4. Clean redirect back to the SPA (no secrets in query params!)
	http.Redirect(w, r, a.frontendURL+"/dashboard", http.StatusFound)
}
```

### C. Clean SPA Frontend Code (Vue / React)

In your SPA, use a standard `<a>` navigation link (NEVER `fetch`/Axios XHR, because OAuth requires a full top-level browser redirect to Google!):

```html
<!-- Login Button inside your Vue / React SPA -->
<a href="http://localhost:8080/auth/google/login">
  Login with Google
</a>
```

When `/dashboard` mounts, simply call `GET /api/me` with `credentials: "include"` (or `withCredentials: true` in Axios):

```ts
// Works identically in Vue 3, React, Svelte, or Vanilla TypeScript
export async function fetchCurrentUser() {
  const res = await fetch("http://localhost:8080/api/me", {
    method: "GET",
    credentials: "include", // Browser automatically sends HttpOnly Cookies!
  });

  if (res.status === 401) {
    // Attempt silent token rotation via /auth/refresh before redirecting to /login
    const refreshed = await fetch("http://localhost:8080/auth/refresh", {
      method: "POST",
      credentials: "include",
    });
    if (!refreshed.ok) return null;

    const retry = await fetch("http://localhost:8080/api/me", {
      method: "GET",
      credentials: "include",
    });
    return retry.ok ? retry.json() : null;
  }

  return res.ok ? res.json() : null;
}
```

## 4. What About Mobile Apps (Flutter / Android / iOS)?

Native mobile apps do not rely on browser cookies. **RFC 8252 (OAuth 2.0 for Native Apps)** strictly forbids embedded `WebView` logins (Google actively blocks them!).

The standard native mobile flow with a Golang backend:
1. Launch the **System Browser** (`Chrome Custom Tabs` on Android / `ASWebAuthenticationSession` on iOS) with **PKCE** and a **Custom URI Scheme / App Link** (e.g., `myapp://auth/callback`).
2. Once the app receives the authorization `code` (or native Google ID Token), send it to your Go backend (`POST /auth/mobile/google`).
3. Your Go backend verifies it with Google and returns JSON `{ "access_token": "...", "refresh_token": "..." }`, which the mobile app stores in **iOS Keychain / Android Keystore (`flutter_secure_storage`)** and sends via `Authorization: Bearer <token>`.

## 5. Official References

- [IETF Draft - OAuth 2.0 for Browser-Based Applications (BFF Pattern)](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-browser-based-apps)
- [RFC 8252 - OAuth 2.0 for Native Apps](https://datatracker.ietf.org/doc/html/rfc8252)
- [MDN Web Docs - CORS `Access-Control-Allow-Credentials`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Access-Control-Allow-Credentials)

---

## Mini Challenges

### Challenge 1: Why Must OAuth Login Buttons NOT Use `fetch()` / `axios.get()`?
A frontend developer wires a button to `onClick={() => axios.get("http://localhost:8080/auth/google/login")}` and immediately hits a **CORS blocked by Access-Control-Allow-Origin** error from `accounts.google.com`. Why does this happen and how do you fix it?

<details>
<summary>Show solution</summary>

`axios.get` makes a background XHR request; when Go responds with `302 Redirect` to `https://accounts.google.com`, the browser tries to follow the redirect via cross-origin XHR, which Google blocks via CORS (and the user could never see Google's interactive consent UI anyway). Fix: trigger a full top-level navigation with `<a href="http://localhost:8080/auth/google/login">` or `window.location.href = "http://localhost:8080/auth/google/login"`.

</details>

### Challenge 2: Production Deployment Across Subdomains (`app.domain.com` & `api.domain.com`)
Locally, `localhost:5173` and `localhost:8080` are **same-site**, so `SameSite=Lax` works effortlessly. What happens in production when your frontend lives at `https://app.myshop.com` and your Go API lives at `https://api.myshop.com`?

<details>
<summary>Show solution</summary>

Because both subdomains share the same registrable site (`myshop.com`), browsers treat them as **same-site**! Therefore `SameSite: http.SameSiteLaxMode` + `Secure: true` continues working cleanly and securely. Only if frontend and API live on completely different root domains (e.g., `myshop.vercel.app` and `api.myshop.io`) do they become cross-site, in which case putting both behind one reverse proxy (recommended) or using `SameSite=None; Secure` + CSRF tokens is required.

</details>

---

**Previous part:** [Part 4 - Verifying OIDC `ID Tokens`, Login with GitHub, & Account Linking](/en/blog/oauth-go-04-oidc-id-token-github-account-linking) | **Next part:** [Part 6 - Machine-to-Machine (`Client Credentials Flow`), OAuth Security Pitfalls, Mock Provider Testing, & Production Checklist](/en/blog/oauth-go-06-client-credentials-security-testing-produksi)
