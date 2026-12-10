---
title: "Introduction to JWT from Scratch: Stateful Sessions vs Stateless JWT, & Header.Payload.Signature Anatomy"
---

# Introduction to JWT from Scratch: Stateful Sessions vs Stateless JWT, & `Header.Payload.Signature` Anatomy

Every time you log in to a web or mobile app, how does the server know that your next request (`GET /api/todos`) truly comes from your account without asking for your email and password on every click? One of the most widely used authentication standards in modern backends is **JWT (JSON Web Token - RFC 7519)**.

In this **6-part step-by-step beginner series**, you will learn JWT from absolute scratch and build a production-grade authentication system in **Golang (`golang-jwt/jwt/v5`)**: covering token anatomy, signing and verification, `bcrypt` login with **`HttpOnly` Cookies**, **Refresh Token Rotation + Reuse Detection**, asymmetric **`RS256` + `JWKS`** for microservices, and classic security attack tests!

## 1. Beginner Analogy: Stateful Session vs Stateless JWT

Imagine walking into a music festival:

- **Stateful Session (Session ID stored in Database/Redis)**:
  The gatekeeper hands you ticket number `SID-98231` and writes your name in a ledger at the entrance. Every time you try to enter the VIP tent, security must **open the ledger (query Redis/DB)** to check who owns `SID-98231`.
- **Stateless JWT (Cryptographically Stamped Wristband)**:
  The gatekeeper gives you a wristband saying `Name: Alya, Role: VIP, Valid until: 22:00` sealed with a **tamper-proof cryptographic stamp (Signature)**. At every stage entrance, security simply **verifies the stamp mathematically** without calling the database!

| Aspect | Stateful Session | Stateless JWT |
|---|---|---|
| Session data stored in | Server (Redis / PostgreSQL) | Inside the token itself (signed) |
| Verification speed | Requires 1 Redis/DB lookup | **Instant on CPU** (signature check) |
| Instant Logout / Revocation | **Very easy** (delete key in Redis) | Needs short Access Token + DB Refresh Token! |
| Multi-microservice scaling | Every service needs shared Redis access | Any service can verify using a Public Key (**JWKS**) |

## 2. Dissecting the 3 Parts of a JWT (`Header.Payload.Signature`)

A JWT string always consists of **3 Base64Url-encoded segments separated by 2 dots (`.`)**:

```text
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3ItMDEiLCJyb2xlIjoibWVtYmVyIiwiZXhwIjoxNzY1NDMzMDAwfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c
|_____________ HEADER ______________| |________________________ PAYLOAD ________________________| |_______________ SIGNATURE ________________|
```

### A. Header (Metadata)
Describes the token type (`typ`) and the signing algorithm (`alg`), such as `HS256` (symmetric HMAC-SHA256) or `RS256` (asymmetric RSA-SHA256):

```json
{
  "alg": "HS256",
  "typ": "JWT"
}
```

### B. Payload (Claims / Data)
Contains statements (called **Claims**) about the user and token lifecycle. RFC 7519 defines standard **Registered Claims**:

| Claim | Full Name | Purpose |
|---|---|---|
| `sub` | Subject | Unique user ID (e.g., `"usr-01"` or UUID) |
| `iss` | Issuer | Who issued the token (e.g., `"auth-service"`) |
| `aud` | Audience | Intended recipient service (e.g., `"todo-api"`) |
| `exp` | Expiration Time | Unix timestamp when the token expires (REQUIRED!) |
| `iat` | Issued At | Unix timestamp when the token was created |
| `nbf` | Not Before | Token is rejected before this Unix timestamp |
| `jti` | JWT ID | Unique token identifier (for revocation / replay prevention) |

You can also add **Custom Claims** such as `"role": "admin"` or `"tier": "pro"`.

### C. Signature (Tamper-Proof Seal)
Computed by hashing the encoded Header + `.` + encoded Payload with a secret key (for `HS256`) or a Private Key (for `RS256`):

```text
Signature = HMAC_SHA256(
  base64UrlEncode(Header) + "." + base64UrlEncode(Payload),
  SECRET_KEY
)
```

If an attacker changes `"role": "member"` to `"role": "admin"` in the Payload, the server recomputes the signature, sees it does not match the third segment, and **immediately rejects the token (`401 Unauthorized`)**.

## 3. Crucial Myth to Bust: Signed Is NOT Encrypted!

Many beginners mistakenly think JWT hides data from the user. **False!**

- **Base64Url is encoding, NOT encryption.** Anyone who holds the JWT string can decode the Header and Payload in one second using `jwt.io` or a 3-line script.
- **NEVER store sensitive secrets inside a JWT Payload**: no passwords, no credit card numbers, no national ID numbers, and no API keys!
- Only put non-sensitive identifiers and authorization metadata (`sub`, `role`, `exp`, `iss`, `aud`). If you genuinely need an encrypted token, use **JWE (JSON Web Encryption - RFC 7516)**.

## 4. Visual Flow: How Browser + Golang Backend Use JWT Safely

```mermaid
sequenceDiagram
    participant B as Browser / Client
    participant API as Golang Backend API
    B->>API: 1. POST /auth/login (email + password)
    API->>API: 2. Verify bcrypt hash & sign short Access JWT (15m)
    API-->>B: 3. 200 OK + Set-Cookie: access_token=...; HttpOnly; Secure; SameSite=Lax
    B->>API: 4. GET /api/profile (Cookie sent automatically by browser)
    API->>API: 5. Verify JWT signature + exp + iss
    API-->>B: 6. 200 OK (User profile JSON)
```

> **Why `HttpOnly` Cookie instead of `localStorage` for web apps?**
> Anything saved in `localStorage` can be read by JavaScript (`localStorage.getItem("token")`). If your frontend or any third-party script suffers an **XSS (Cross-Site Scripting)** vulnerability, attackers can steal the JWT instantly. Storing the JWT in an **`HttpOnly; Secure; SameSite=Lax` Cookie** blocks JavaScript from ever reading it (`document.cookie` cannot see it).

## 5. Official References

- [RFC 7519 - JSON Web Token (JWT) Specification](https://datatracker.ietf.org/doc/html/rfc7519)
- [jwt.io - Interactive JWT Debugger & Introduction](https://jwt.io/introduction)
- [OWASP JSON Web Token Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_for_Java_Cheat_Sheet.html)

---

## Mini Challenges

### Challenge 1: Spotting Dangerous Claims
A junior developer puts the following JSON inside a JWT Payload for a banking web app:

```json
{
  "sub": "usr-8812",
  "email": "budi@example.com",
  "password_hash": "$2a$12$abcdef...",
  "ktp_number": "3273010101990001",
  "role": "customer"
}
```

Identify **2 security mistakes** in this payload and explain how to fix it.

<details>
<summary>Show solution</summary>

1. **Sensitive data exposed in plaintext Base64Url:** `password_hash` and `ktp_number` (PII) must **never** be placed in a JWT payload because Base64Url is trivially decodable by anyone. Remove both fields immediately; if the backend needs them, query the database securely using `sub`.
2. **Missing `exp` (Expiration Time) claim:** Without `exp` (and ideally `iss`/`aud`), a leaked token would stay valid forever. Always include a short `exp` (e.g., 15 minutes from `iat`).

</details>

### Challenge 2: Tampering With the Payload
Suppose a user decodes their JWT, changes `"role": "member"` to `"role": "admin"`, re-encodes the payload in Base64Url, and sends it back with the original signature. Why does the Go server reject it, and what if the user tries to compute a brand new signature themselves?

<details>
<summary>Show solution</summary>

1. The Go server takes the received `Header.Payload`, hashes it using its server-side `SECRET_KEY` (or verifies it against the RSA Public Key), and compares the result with the attached signature. Because the payload bytes changed, the signatures will not match and the server returns `401 Unauthorized`.
2. The attacker cannot forge a valid new signature because they do not possess the server's secret key (`HS256`) or private key (`RS256`).

</details>

---

**Next part:** [Part 2 - Step-by-Step Signing & Verifying Your First JWT in Golang (`golang-jwt/jwt/v5`)](/en/blog/jwt-go-02-setup-golang-sign-verify-token)
