---
title: "Celah Keamanan Klasik JWT, Unit Testing (httptest), & Checklist Produksi Golang"
---

# Celah Keamanan Klasik JWT, Unit Testing (`httptest`), & Checklist Produksi Golang

Di bagian penutup seri JWT + Golang ini, kita mengulas **5 celah keamanan JWT paling sering dieksploitasi di dunia nyata**, menulis **automated integration test** untuk seluruh alur auth memakai `net/http/httptest`, dan merangkum **Checklist Produksi JWT**!

## 1. 5 Celah Keamanan JWT Paling Mematikan & Cara Menutupnya

| Celah Keamanan | Apa yang Terjadi? | Cara Menutupnya di Go |
|---|---|---|
| **1. `alg: none` & Algorithm Confusion** | Penyerang mengganti algoritma header jadi `none` atau `HS256` memakai Public Key | Wajib `jwt.WithValidMethods([]string{"HS256"})` (atau `"RS256"`) di `ParseWithClaims`! |
| **2. Secret Lemah** | `JWT_SECRET="rahasia"` dipecahkan dalam 2 detik lewat brute-force offline | Wajib random kriptografis >= 256-bit (`openssl rand -base64 32`) dari env/Secret Manager |
| **3. Token Disimpan di `localStorage`** | Script XSS mencuri token dalam 1 baris `localStorage.getItem('token')` | Simpan JWT web di **`HttpOnly; Secure; SameSite=Lax` Cookie**! |
| **4. Missing `exp` / `iss` / `aud`** | Token hidup selamanya atau token dari app staging diterima di app produksi! | Wajib `jwt.WithExpirationRequired()`, `jwt.WithIssuer(...)`, & `jwt.WithAudience(...)` |
| **5. Refresh Token Tidak Di-Rotate** | Refresh token bocor bisa dipakai diam-diam selamanya selama 30 hari | Simpan hash SHA-256 di DB + **Rotation + Reuse Detection**! |

## 2. Unit & Integration Test Alur Auth Lengkap (`cmd/api/auth_test.go`)

Kita uji seluruh alur dari Register -> Login -> Akses `/api/me` pakai Cookie -> Akses `/api/admin/stats` (harus `403`) -> Logout -> Akses `/api/me` lagi (harus `401`) memakai **`httptest`** + `cookiejar`:

```go
package main

import (
	"bytes"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"testing"
	"time"

	"jwt-go-starter/internal/token"
)

func TestFullJWTAuthFlow(t *testing.T) {
	mgr, err := token.NewManager("test-secret-super-panjang-minimal-32-karakter!!", "todo-api", 15*time.Minute)
	if err != nil {
		t.Fatal(err)
	}

	srv := &Server{users: make(map[string]User), tokenMgr: mgr, isProd: false}
	mux := srv.Routes() // asumsikan wiring mux dipisah ke method Routes()

	ts := httptest.NewServer(mux)
	defer ts.Close()

	// CookieJar mensimulasikan browser yang otomatis menyimpan & mengirim HttpOnly Cookie!
	jar, _ := cookiejar.New(nil)
	client := &http.Client{Jar: jar}

	// 1. Register
	regBody := bytes.NewBufferString(`{"email":"bima@example.com","password":"Password123!"}`)
	resp, err := client.Post(ts.URL+"/api/register", "application/json", regBody)
	if err != nil || resp.StatusCode != http.StatusCreated {
		t.Fatalf("register gagal: status=%d err=%v", resp.StatusCode, err)
	}

	// 2. Akses /api/me sebelum login -> WAJIB 401
	resp, _ = client.Get(ts.URL + "/api/me")
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 before login, got %d", resp.StatusCode)
	}

	// 3. Login -> browser menerima HttpOnly Cookie
	loginBody := bytes.NewBufferString(`{"email":"bima@example.com","password":"Password123!"}`)
	resp, err = client.Post(ts.URL+"/api/login", "application/json", loginBody)
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("login gagal: status=%d err=%v", resp.StatusCode, err)
	}

	// 4. Akses /api/me setelah login -> WAJIB 200!
	resp, _ = client.Get(ts.URL + "/api/me")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 after login, got %d", resp.StatusCode)
	}

	// 5. Member coba akses /api/admin/stats -> WAJIB 403 Forbidden!
	resp, _ = client.Get(ts.URL + "/api/admin/stats")
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for non-admin, got %d", resp.StatusCode)
	}
}
```

Jalankan dengan race detector:

```bash
go test -v -race ./...
```

## 3. Checklist Produksi JWT di Golang

- Access Token TTL pendek (`10-15 menit`), Refresh Token disimpan hash SHA-256 di DB dengan Rotation + Reuse Detection.
- Flag Cookie produksi lengkap: `HttpOnly: true`, `Secure: true` (HTTPS), `SameSite: http.SameSiteLaxMode`.
- Wajib `WithValidMethods`, `WithIssuer`, dan `WithExpirationRequired` pada parser JWT.
- Pasang Rate Limiting pada `/api/login` & `/api/auth/refresh` (cegah brute-force password).
- Jangan pernah mencatat nilai Cookie atau Header `Authorization` di application log!

## Referensi Dokumentasi Resmi

- [RFC 8725: JSON Web Token Best Current Practices](https://datatracker.ietf.org/doc/html/rfc8725)
- [Go `net/http/cookiejar` & `httptest` Docs](https://pkg.go.dev/net/http/cookiejar)

## Challenge

### Challenge 1: Kenapa Kita Tidak Boleh Mencetak `r.Header` atau `r.Cookie` Mentah ke Log Server?

Apa dampak keamanan jika logging middleware mencetak seluruh isi header HTTP termasuk `Cookie: access_token=...`?

<details>
<summary>Lihat solusi</summary>

Log aplikasi biasanya dikirim ke sistem agregasi log (Datadog, ELK, Loki) yang dapat dibaca banyak orang di tim support/infra. Jika token JWT atau refresh token masuk ke log, siapa pun yang memiliki akses baca log dapat langsung membajak sesi akun pengguna mana pun! Selalu *redact* header `Authorization` dan `Cookie`.

</details>

### Challenge 2: Tambahkan Test Case untuk Memverifikasi Token Kedaluwarsa (`exp`) Ditolak dengan `401`

Bagaimana menguji secara cepat di unit test (tanpa menunggu 15 menit!) bahwa `token.Manager.Verify()` menolak token yang sudah expired?

<details>
<summary>Lihat solusi</summary>

Buat `token.NewManager(secret, "todo-api", -1*time.Minute)` (TTL negatif `-1 menit`!) di dalam unit test, generate tokennya, lalu panggil `mgr.Verify(expiredToken)` dan pastikan error `errors.Is(err, jwt.ErrTokenExpired)` bernilai `true`!

</details>

## Ringkasan Seri Belajar JWT Step-by-Step dengan Golang

Selamat! Kamu telah menuntaskan seluruh 6 bagian **Belajar JWT Step-by-Step dengan Golang**:
- **Fondasi & Implementasi**: Anatomi `Header.Payload.Signature`, `golang-jwt/jwt/v5`, `bcrypt`, **`HttpOnly` Cookie**, & Auth/Role Middleware.
- **Produksi & Skala**: **Refresh Token Rotation + Reuse Detection**, Asymmetric **`RS256` + `JWKS`**, pertahanan 5 celah klasik JWT, dan automated testing dengan `httptest` + `cookiejar`.

Lanjut ke seri pasangannya: [Pengenalan OAuth 2.0 & OpenID Connect (OIDC) dari Nol dengan Golang](/blog/oauth-go-01-pengenalan-oauth2-oidc-roles).
