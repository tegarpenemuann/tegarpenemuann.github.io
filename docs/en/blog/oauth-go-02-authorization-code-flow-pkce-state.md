---
title: "Dissecting Authorization Code Flow + PKCE (S256) & CSRF Protection (state) Step-by-Step"
---

# Dissecting Authorization Code Flow + PKCE (`S256`) & CSRF Protection (`state`) Step-by-Step

Before writing our "Login with Google" Golang server in Part 3, you must understand **every single hop** in **Authorization Code Flow + PKCE + `state`**. Once these 6 steps click, debugging OAuth errors like `redirect_uri_mismatch`, `invalid_grant`, or `state mismatch` becomes effortless!

## 1. Why Use an "Authorization Code" Instead of Returning Tokens in the URL?

Why doesn't Google simply redirect the browser to `http://localhost:8080/callback?access_token=SECRET`?

Because **browser URLs leak everywhere**: Browser History, proxy/CDN logs, browser extensions, and HTTP `Referer` headers!

OAuth 2.0 solves this with **two separate channels**:
1. **Front-Channel (through the Browser):** Google only passes back a short-lived, single-use **Authorization Code** (valid for ~60 seconds).
2. **Back-Channel (Direct Server-to-Server HTTPS):** Our Golang backend exchanges that `code` directly with Google's token endpoint alongside `client_secret` and `code_verifier` (PKCE) to obtain the **Access Token & ID Token**, so tokens never touch the browser URL!

## 2. Complete Sequence Diagram: Authorization Code Flow + PKCE + `state`

```mermaid
sequenceDiagram
    participant U as User Browser
    participant Go as Our Golang Backend
    participant IdP as Google / GitHub (Auth Server)

    U->>Go: 1. GET /auth/google/login
    Note over Go: Generate random `state` + `code_verifier`<br/>Compute `code_challenge = BASE64URL(SHA256(verifier))`<br/>Save `state` & `verifier` in temporary HttpOnly Cookies
    Go-->>U: 2. 302 Redirect to IdP (+ state, code_challenge, S256)
    U->>IdP: 3. User signs in & clicks "Allow" on official IdP screen
    IdP-->>U: 4. 302 Redirect to /auth/google/callback?code=XYZ&state=ABC
    U->>Go: 5. Browser sends ?code=XYZ&state=ABC (+ HttpOnly Cookies)
    Note over Go: Verify URL `state` == Cookie `state` (Anti-CSRF!)
    Go->>IdP: 6. Back-Channel POST /token (code + client_secret + code_verifier)
    Note over IdP: Verify SHA256(code_verifier) == code_challenge
    IdP-->>Go: 7. JSON { access_token, id_token, refresh_token }
    Note over Go: Verify ID Token -> Issue App Session JWT HttpOnly Cookie!
    Go-->>U: 8. 302 Clean Redirect to /dashboard
```

## 3. Understanding `state` (Stopping Login CSRF Attacks)

What goes wrong if you **skip validating `state`**?

Consider a **Login CSRF** attack:
1. An attacker starts logging into your app using their own Google account, then pauses right before opening `/auth/google/callback?code=ATTACKER_CODE`.
2. The attacker sends that callback URL to a victim via chat or a hidden image tag.
3. The victim's browser visits the URL. Without `state` verification, your Go server exchanges `ATTACKER_CODE` and **logs the victim into the attacker's account!**
4. Any sensitive data or billing details the victim uploads next now belong to the attacker!

**How `state` blocks this completely:**
- On `/auth/google/login`, our Go backend generates a 32-byte random `state`, stores it in an **`HttpOnly` Cookie**, and sends it in the Google redirect URL.
- On `/callback?state=...`, our backend compares `query.Get("state")` against the `HttpOnly` Cookie using `subtle.ConstantTimeCompare`. Because the attacker's forged link does not match the victim's cookie, the attack is **100% blocked**!

## 4. Understanding PKCE (`S256`): Stopping Code Interception

**PKCE (Proof Key for Code Exchange - RFC 7636)** started as a mobile defense, and under **OAuth 2.1 it is recommended/required for ALL clients, including Golang web backends**!

Think of PKCE as a **one-time padlock and key**:
1. **Create the Key (`code_verifier`):** Backend generates a cryptographic random string (43 to 128 chars) and keeps it secret in an `HttpOnly` Cookie.
2. **Create the Padlock (`code_challenge`):** Compute its one-way SHA-256 hash:
   ```text
   code_challenge = Base64UrlNoPadding( SHA256(code_verifier) )
   ```
3. **Send the Padlock to Google:** Pass `code_challenge` and `code_challenge_method=S256` in the redirect URL. Google binds the padlock to the issued `code`.
4. **Present the Key at Token Exchange:** During the Back-Channel `POST /token` call, send the original `code_verifier`. Google hashes it and checks `SHA256(code_verifier) == code_challenge`.

Even if an attacker intercepts the `code`, they **cannot exchange it** without the secret `code_verifier`!

## 5. Mini Hands-On Go Lab: Building `state` & PKCE `S256` Helpers

In Part 3 we will use `golang.org/x/oauth2`'s built-in `oauth2.GenerateVerifier()` and `oauth2.S256ChallengeOption()`, but running this 35-line standard-library Go snippet once makes the math crystal clear:

```go
package main

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"fmt"
	"log"
)

func generateRandomURLSafe(numBytes int) (string, error) {
	b := make([]byte, numBytes)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

func computeS256Challenge(verifier string) string {
	sum := sha256.Sum256([]byte(verifier))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}

func verifyState(expected, actual string) bool {
	if expected == "" || actual == "" {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(expected), []byte(actual)) == 1
}

func main() {
	state, err := generateRandomURLSafe(32)
	if err != nil {
		log.Fatal(err)
	}
	verifier, err := generateRandomURLSafe(32) // 43 chars base64url
	if err != nil {
		log.Fatal(err)
	}
	challenge := computeS256Challenge(verifier)

	fmt.Println("state         :", state)
	fmt.Println("code_verifier :", verifier)
	fmt.Println("code_challenge:", challenge)
	fmt.Println("state valid?  :", verifyState(state, state))
}
```

Run `go run main.go` to see compliant unpadded Base64Url (`RawURLEncoding`) values matching RFC 7636!

## 6. Official References

- [RFC 7636 - Proof Key for Code Exchange (PKCE)](https://datatracker.ietf.org/doc/html/rfc7636)
- [RFC 9700 - OAuth 2.0 Security Best Current Practice](https://datatracker.ietf.org/doc/html/rfc9700)
- [Go `crypto/subtle` ConstantTimeCompare Documentation](https://pkg.go.dev/crypto/subtle)

---

## Mini Challenges

### Challenge 1: Why `S256` Instead of `plain`?
The PKCE spec technically defines two methods: `S256` and `plain` (where `code_challenge == code_verifier`). Why should `plain` never be used in production?

<details>
<summary>Show solution</summary>

With `plain`, the raw `code_verifier` is sent directly in the authorization URL query string (`?code_challenge=...`). Any attacker who observes the redirect URL or browser history steals both the `code_verifier` and the `code`, completely defeating PKCE. With `S256`, only a one-way SHA-256 hash travels in the URL, making it computationally impossible to reverse back into `code_verifier`.

</details>

### Challenge 2: Lifetime of `state` & `code_verifier` Cookies
What `MaxAge` should you set on the temporary `HttpOnly` Cookies holding `state` and `code_verifier`, and what must happen right after `/auth/google/callback` verifies them?

<details>
<summary>Show solution</summary>

Keep `MaxAge` short, around **5 to 10 minutes** (`300` to `600` seconds), which is plenty of time for the user to sign in and complete 2FA at Google. Immediately after the callback verifies `state` and exchanges the `code`, **delete both cookies (`MaxAge: -1`)** so they are strictly single-use and cannot be replayed.

</details>

---

**Previous part:** [Part 1 - Introduction to OAuth 2.0 & OpenID Connect (OIDC)](/en/blog/oauth-go-01-pengenalan-oauth2-oidc-roles) | **Next part:** [Part 3 - Step-by-Step Practice: Implementing "Login with Google" in Golang (`golang.org/x/oauth2` + PKCE + `state`)](/en/blog/oauth-go-03-praktek-google-oauth-golang-step-by-step)
