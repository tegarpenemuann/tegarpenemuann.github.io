---
title: "Verifikasi OIDC ID Token (coreos/go-oidc), Login with GitHub, & Account Linking di Database"
---

# Verifikasi OIDC `ID Token` (`coreos/go-oidc`), Login with GitHub, & Account Linking di Database

Di Part 3, kita berhasil login dengan Google lalu memanggil endpoint `/v1/userinfo`. Di produksi, ada cara yang jauh lebih cepat, lebih aman, dan standar OIDC: **memverifikasi `id_token` (JWT) langsung memakai `github.com/coreos/go-oidc/v3/oidc`** (yang otomatis mengambil JWKS Google!), ditambah implementasi **Login with GitHub** (yang memakai OAuth 2.0 murni, bukan OIDC) serta desain **database Account Linking yang anti Account Takeover**!

## 1. Verifikasi OIDC `ID Token` dengan `coreos/go-oidc/v3/oidc`

Saat kamu meminta scope `openid`, respon `Exchange()` dari Google sudah langsung mengandung field `id_token` (berbentuk JWT bertanda tangan RS256). Keuntungannya dibanding memanggil `/userinfo`:
- Tidak butuh ekstra HTTP round-trip ke Google di setiap login (JWKS Google di-cache lokal).
- `coreos/go-oidc` otomatis memverifikasi **signature RS256 (JWKS)**, **`iss`**, **`aud == ClientID`**, **`exp`**, dan **`nonce`**!

Install library resminya:

```bash
go get github.com/coreos/go-oidc/v3/oidc
```

Berikut potongan kode lengkap inisialisasi OIDC Provider & verifikasi `id_token` di Golang:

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
	// Otomatis membaca https://accounts.google.com/.well-known/openid-configuration & JWKS!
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
		ClientID: clientID, // WAJIB cocok dengan aud di ID Token!
	})

	return &GoogleOIDC{
		OAuthConfig: cfg,
		Verifier:    verifier,
	}, nil
}

// VerifyIDToken memverifikasi signature JWKS, aud, iss, exp, dan nonce.
func (g *GoogleOIDC) VerifyIDToken(ctx context.Context, tok *oauth2.Token, expectedNonce string) (*OIDCClaims, error) {
	rawIDToken, ok := tok.Extra("id_token").(string)
	if !ok || rawIDToken == "" {
		return nil, errors.New("id_token tidak ada di respon oauth")
	}

	idToken, err := g.Verifier.Verify(ctx, rawIDToken)
	if err != nil {
		return nil, fmt.Errorf("verifikasi id_token gagal: %w", err)
	}

	var claims OIDCClaims
	if err := idToken.Claims(&claims); err != nil {
		return nil, fmt.Errorf("parse claims id_token gagal: %w", err)
	}

	if expectedNonce != "" && claims.Nonce != expectedNonce {
		return nil, errors.New("nonce mismatch (indikasi replay attack)")
	}

	return &claims, nil
}
```

> **Tips `nonce`:** Sama seperti `state`, buat random `nonce`, simpan di `HttpOnly` Cookie sementara, lalu kirim lewat `oidc.Nonce(nonce)` di `AuthCodeURL(...)`. Ini mencegah serangan replay `id_token`!

## 2. Login with GitHub di Golang (OAuth 2.0 Murni, Non-OIDC)

Tidak semua provider mendukung OIDC. **GitHub** memakai OAuth 2.0 murni: setelah `Exchange()`, kita tidak mendapat `id_token`, melainkan memanggil 2 endpoint API GitHub memakai Access Token:
1. `GET https://api.github.com/user` -> mengambil `id` (integer stabil) dan `name`/`login`.
2. `GET https://api.github.com/user/emails` -> **wajib dipanggil** karena banyak developer menyembunyikan email publik mereka (`email: null` di `/user`)! Kita cari yang **`primary == true && verified == true`**.

Setup di GitHub: **Settings -> Developer settings -> OAuth Apps -> New OAuth App**, lalu isi Callback URL `http://localhost:8080/auth/github/callback`.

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
	Provider       string // "google" atau "github"
	ProviderUserID string // Google "sub" atau GitHub numeric ID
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

	// 1. Ambil profil dasar GitHub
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
		return nil, errors.New("github user id kosong")
	}

	// 2. Ambil daftar email terverifikasi (wajib scope user:email)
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
		return nil, fmt.Errorf("akun github tidak memiliki primary verified email")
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

## 3. Desain Database Account Linking yang Aman (Anti Account Takeover!)

Kesalahan fatal pemula saat menyimpan user OAuth adalah menjadikan **`email` sebagai satu-satunya kunci pencocokan** atau menyimpan kolom `google_id` dan `github_id` langsung di tabel `users`.

### Skema PostgreSQL yang Benar: Pisahkan `users` & `oauth_accounts`

```sql
CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           VARCHAR(255) UNIQUE NOT NULL,
    email_verified  BOOLEAN NOT NULL DEFAULT FALSE,
    password_hash   TEXT, -- NULL jika user daftar murni via OAuth!
    name            VARCHAR(120) NOT NULL,
    role            VARCHAR(32) NOT NULL DEFAULT 'member',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE oauth_accounts (
    provider          VARCHAR(32) NOT NULL,  -- 'google', 'github'
    provider_user_id  VARCHAR(128) NOT NULL, -- Google 'sub' atau GitHub numeric ID
    user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (provider, provider_user_id)
);

CREATE INDEX idx_oauth_accounts_user_id ON oauth_accounts (user_id);
```

### Aturan Emas Account Linking (Wajib Diikuti!)

Saat callback menerima `OAuthIdentity{Provider, ProviderUserID, Email, EmailVerified}`:

1. **Langkah 1 (Cek Identitas Provider):** Cari `(provider, provider_user_id)` di tabel `oauth_accounts`.
   - Jika **ketemu** -> langsung login ke `user_id` tersebut! (Walau user sudah mengganti email di Google/GitHub, akun tetap cocok karena kita mengunci `sub` / `ghUser.ID`!)
2. **Langkah 2 (Cek Email untuk Auto-Link):** Jika belum ada di `oauth_accounts`, cek apakah `email` sudah terdaftar di tabel `users`.
   - **SYARAT MUTLAK:** Hanya boleh auto-link jika **`identity.EmailVerified == true`** DAN akun lokal di `users` juga sudah `email_verified == true` (atau provider terpercaya seperti Google/GitHub)!
   - Jika **`EmailVerified == false`**, **JANGAN PERNAH auto-link!** Tolak atau minta user login manual dengan password dulu untuk menautkan akun. Kalau kamu nekat auto-link email yang belum diverifikasi, hacker bisa mendaftarkan akun di provider lain pakai email korban lalu **membajak akun korban (Pre-Account Takeover)**!
3. **Langkah 3 (User Baru):** Jika `email` belum ada di tabel `users`, jalankan dalam **1 Database Transaction**: `INSERT INTO users` lalu `INSERT INTO oauth_accounts`.

## 4. Referensi Dokumentasi Resmi

- [coreos/go-oidc/v3/oidc Go Package Documentation](https://pkg.go.dev/github.com/coreos/go-oidc/v3/oidc)
- [GitHub Docs - Authorizing OAuth Apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps)
- [Google Identity - OpenID Connect (`sub` & `email_verified`)](https://developers.google.com/identity/openid-connect/openid-connect)

---

## Tantangan Mini

### Tantangan 1: Kenapa Harus Simpan `sub` / `ghUser.ID`, Bukan Cuma `email`?
Seorang user login pertama kali dengan akun Google `budi.lama@gmail.com`. Enam bulan kemudian, perusahaan Budi mengganti domain Google Workspace menjadi `budi.baru@perusahaan.com`. Apa yang terjadi jika aplikasi menyimpan `email` sebagai primary identifier vs menyimpan `(provider='google', provider_user_id=sub)`?

<details>
<summary>Lihat solusi</summary>

Jika memakai `email`, aplikasi akan menganggap `budi.baru@perusahaan.com` sebagai user baru sehingga Budi kehilangan seluruh data lamanya (atau gagal login). Dengan menyimpan `(provider, provider_user_id)` menggunakan Google `sub` (yang dijamin unik dan permanen seumur hidup oleh spesifikasi OIDC), aplikasi tetap mengenali akun Budi dengan akurat bahkan setelah alamat emailnya berubah.

</details>

### Tantangan 2: Mencegah Pre-Account Takeover
Hacker tahu korban memakai email `ceo@startup.id`. Sebelum korban pernah mencoba aplikasi kamu, hacker mendaftar via email+password biasa di aplikasimu memakai `ceo@startup.id` (tapi hacker tentu tidak bisa memverifikasi link email karena tidak punya akses inbox CEO, sehingga `users.email_verified = FALSE`). Keesokan harinya, sang CEO mengklik **"Login with Google"** memakai `ceo@startup.id`. Apa bahayanya jika sistem langsung menautkan akun Google CEO ke baris `users` buatan hacker itu?

<details>
<summary>Lihat solusi</summary>

Hacker tetap punya password untuk baris `users` tersebut! Begitu CEO memakai akun itu, hacker bisa login memakai email+password yang ia buat sebelumnya dan **membaca seluruh data pribadi CEO**. Solusinya: jika baris `users` yang ada berstatus `email_verified = FALSE` saat ada login OAuth yang terverifikasi (`EmailVerified = true`), **hapus/reset `password_hash` lama menjadi `NULL`**, set `email_verified = TRUE`, dan cabut semua sesi lama sebelum menautkan `oauth_accounts`!

</details>

---

**Bagian sebelumnya:** [Bagian 3 - Praktek Asli Login with Google di Golang](/blog/oauth-go-03-praktek-google-oauth-golang-step-by-step) | **Bagian berikutnya:** [Bagian 5 - Menghubungkan OAuth Callback ke Sesi Aplikasi Sendiri (JWT `HttpOnly` Cookie untuk SPA Vue/React + Mobile Deep Link)](/blog/oauth-go-05-menghubungkan-oauth-dengan-jwt-session-spa)
