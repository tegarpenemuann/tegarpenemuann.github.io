---
title: "Introduction to OAuth 2.0 & OpenID Connect (OIDC) from Scratch: Hotel Key Analogy, 4 Roles, & Auth vs Authz"
---

# Introduction to OAuth 2.0 & OpenID Connect (OIDC) from Scratch: Hotel Key Analogy, 4 Roles, & Auth vs Authz

You have seen **"Login with Google"** and **"Continue with GitHub"** buttons across almost every modern web and mobile app. Behind that single button click sit two foundational industry standards: **OAuth 2.0 (RFC 6749)** and **OpenID Connect (OIDC)**.

Many beginners wonder: *"What is the difference between OAuth 2.0 and OIDC? And how do they relate to JWT?"* In this **6-part step-by-step beginner series**, you will master OAuth 2.0 & OIDC from scratch with runnable **Golang** code (`golang.org/x/oauth2` and `coreos/go-oidc/v3/oidc`), building Login with Google & GitHub, secure database Account Linking, **JWT `HttpOnly` Cookie** sessions, `Client Credentials Flow`, and automated tests!

## 1. The Hotel Key Card Analogy: What Problem Does OAuth 2.0 Solve?

Before OAuth 2.0 existed, if a photo-printing app wanted to access your Google Photos, it had to ask you for your **real Google email and password**! That was a disaster because:
1. The third-party app learned your real Google password.
2. It gained full access to your entire account (Gmail, Drive, Contacts), not just photos.
3. The only way to revoke its access was to change your Google password everywhere.

**OAuth 2.0 works like a Hotel Key Card (or Valet Key):**
- You go to the hotel front desk (**Authorization Server**, e.g., Google) and prove your identity directly to the hotel.
- The front desk gives the app a **scoped key card (Access Token)** that **only opens Room 405 and the swimming pool (Scopes)** until noon tomorrow.
- The card cannot open the hotel safe, and you can deactivate it at any time without replacing your passport!

## 2. OAuth 2.0 vs OpenID Connect (OIDC) vs JWT

Understanding how these three fit together clears up 90% of authentication confusion:

| Standard | Core Focus | Analogy | Primary Output |
|---|---|---|---|
| **OAuth 2.0** | **Authorization** (Delegated Access) | Hotel key card: *"Allowed to enter Room 405"* | **Access Token** (used to call APIs like Google Calendar or GitHub Repos) |
| **OpenID Connect (OIDC)** | **Authentication** (User Identity / Login) | Passport / ID card layered on top of OAuth 2.0 | **ID Token** (always a signed **JWT** containing `sub`, `email`, `email_verified`, `name`) |
| **JWT (RFC 7519)** | **Token Format** | Cryptographically stamped envelope | `Header.Payload.Signature` format used by OIDC ID Tokens & API sessions |

In short:
- **OAuth 2.0** answers: *"What is this app allowed to access on your behalf?"*
- **OIDC** (built on OAuth 2.0 using the `openid` scope) answers: *"Who are you?"*

## 3. The 4 Official OAuth 2.0 Roles

RFC 6749 defines 4 actors. Here is how they map directly to the Golang app we will build:

```mermaid
flowchart LR
    RO["1. Resource Owner (User / You)"] -->|"Clicks Login with Google"| CL["2. Client (Our Golang Backend)"]
    CL -->|"Redirects to consent screen"| AS["3. Authorization Server (accounts.google.com)"]
    RO -->|"Logs in & clicks Allow"| AS
    AS -->|"Authorization Code -> Access Token + ID Token"| CL
    CL -->|"Calls API with Access Token"| RS["4. Resource Server (Google UserInfo / Drive API)"]
```

1. **Resource Owner:** The human user who owns the Google/GitHub account.
2. **Client:** Our Golang backend application. It holds a public `client_id` and (for Confidential Clients) a secret `client_secret`.
3. **Authorization Server:** The identity provider (`accounts.google.com`, `github.com/login/oauth`, Auth0, Keycloak) that authenticates the user and issues tokens.
4. **Resource Server:** The API hosting protected data (`www.googleapis.com`, `api.github.com`) that accepts the Access Token.

## 4. Key Terminology You Will Use in Golang

| Term | Plain-English Meaning | Example |
|---|---|---|
| **Client ID** | Public identifier of our app registered with Google/GitHub | `123456-abc.apps.googleusercontent.com` |
| **Client Secret** | Backend password (NEVER ship inside frontend JS or mobile apps!) | `GOCSPX-xxxxxxxx` |
| **Redirect URI (Callback URL)** | Endpoint on our Go server where Google sends the user back with `code` | `http://localhost:8080/auth/google/callback` |
| **Scopes** | Exact list of permissions requested | `openid email profile` |
| **Confidential vs Public Client** | **Confidential** = backend server (can keep a secret). **Public** = SPA/Mobile app (cannot keep a secret, requires PKCE!) | Golang Backend = Confidential Client |

## 5. Which Flow Should You Use? (Modern OAuth 2.1)

In **OAuth 2.1**, legacy flows like *Implicit Flow* and *Resource Owner Password Credentials (ROPC)* are **deprecated/removed** due to security risks. Today you only need to master **2 flows**:

1. **Authorization Code Flow + PKCE:** For every app where a human user logs in (Go Web Backends, Vue/React SPAs, Flutter/Android/iOS Mobile). Covered in Parts 2 to 5!
2. **Client Credentials Flow:** For **Machine-to-Machine (M2M)** backend communication with no human user (e.g., Invoice Worker calling Notification Service). Covered in Part 6!

## 6. Official References

- [RFC 6749 - The OAuth 2.0 Authorization Framework](https://datatracker.ietf.org/doc/html/rfc6749)
- [OpenID Connect Core 1.0 Specification](https://openid.net/specs/openid-connect-core-1_0.html)
- [OAuth 2.1 Draft Specification](https://oauth.net/2.1/)

---

## Mini Challenges

### Challenge 1: OAuth 2.0 vs OIDC
A startup wants to add **"Login with Google"** so new users automatically get an account in their app (needing a permanent unique user ID and verified email status). Is plain OAuth 2.0 enough, or do they need OpenID Connect (OIDC)? Explain why.

<details>
<summary>Show solution</summary>

They need **OpenID Connect (OIDC)** on top of OAuth 2.0 (by requesting `openid email profile` scopes). Plain OAuth 2.0 only grants an Access Token to call APIs and does not define a standard user identity format. OIDC provides a cryptographically signed **ID Token (JWT)** containing `sub` (a permanent unique user ID that stays constant even if the user changes emails) and `email_verified`.

</details>

### Challenge 2: Confidential vs Public Clients
Why must a **React/Vue SPA** or **Flutter Mobile App** NEVER embed a Google OAuth `client_secret` inside its client code?

<details>
<summary>Show solution</summary>

Because SPA JavaScript bundles are downloaded directly to the user's browser (anyone can inspect them in DevTools) and mobile APK/IPA binaries can be decompiled in seconds, exposing `client_secret` publicly. Instead, handle OAuth on a backend server (Confidential Client / BFF pattern) or use **Authorization Code Flow + PKCE** without a client secret for Public Clients.

</details>

---

**Next part:** [Part 2 - Dissecting Authorization Code Flow + PKCE (`S256`) & CSRF Protection (`state`) Step-by-Step](/en/blog/oauth-go-02-authorization-code-flow-pkce-state)
