---
title: "Machine-to-Machine (Client Credentials Flow), Celah Keamanan OAuth, Testing Mock Provider, & Checklist Produksi"
---

# Machine-to-Machine (`Client Credentials Flow`), Celah Keamanan OAuth, Testing Mock Provider, & Checklist Produksi

Di bagian penutup seri **OAuth 2.0 & OIDC dengan Golang** ini, kita akan melengkapi 3 senjata terakhir yang dibutuhkan backend engineer profesional:
1. **`Client Credentials Flow`** untuk komunikasi **Machine-to-Machine (M2M)** antar-microservice tanpa user manusia.
2. **5 Celah Keamanan OAuth 2.0 Paling Fatal** dan cara menutupnya di Golang.
3. **Automated Unit Testing OAuth Callback dengan Mock Provider (`httptest`)** + **Checklist Produksi**.

## 1. Machine-to-Machine (M2M): `Client Credentials Flow` di Golang

Tidak semua request API melibatkan klik tombol login oleh user manusia. Misalnya, sebuah **Cron Job Invoice** di Golang setiap tengah malam harus memanggil **Notification Service API** untuk mengirim tagihan. Tidak ada browser, tidak ada redirect, tidak ada user!

Di sinilah **OAuth 2.0 Client Credentials Grant (RFC 6749 Section 4.4)** bekerja:

```mermaid
sequenceDiagram
    participant Cron as Invoice Worker (Golang Client)
    participant Auth as Authorization Server (Auth0 / Keycloak)
    participant API as Notification Service API

    Cron->>Auth: 1. POST /oauth/token (grant_type=client_credentials, client_id, client_secret, scope)
    Auth-->>Cron: 2. JSON { access_token (JWT), expires_in: 3600 }
    Cron->>API: 3. POST /v1/send-invoice (Authorization: Bearer <access_token>)
    API->>API: 4. Verifikasi JWT via JWKS + cek scope "invoice:send"
    API-->>Cron: 5. 200 OK
```

Paket `golang.org/x/oauth2/clientcredentials` membuatnya luar biasa mudah, bahkan **otomatis meng-cache dan memperbarui token sebelum kedaluwarsa** lewat `cfg.Client(ctx)`!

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
		TokenURL:     os.Getenv("M2M_TOKEN_URL"), // misal: https://auth.company.com/oauth/token
		Scopes:       []string{"invoice:send"},
	}

	// httpClient ini otomatis mengambil Access Token, menyimpannya di memori,
	// melampirkan header "Authorization: Bearer ...", dan auto-refresh saat hampir expired!
	httpClient := cfg.Client(ctx)

	resp, err := httpClient.Get("https://api.company.com/v1/health-m2m")
	if err != nil {
		log.Fatalf("gagal memanggil M2M API: %v", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	fmt.Printf("Status: %d\nBody: %s\n", resp.StatusCode, string(body))
}
```

## 2. 5 Celah Keamanan OAuth 2.0 Paling Fatal (dan Cara Mencegahnya)

| Celah Keamanan | Dampak Serangan | Cara Menutupnya di Golang |
|---|---|---|
| **1. Tidak memvalidasi `state`** | Login CSRF (browser korban dipaksa login ke akun hacker) | Simpan random 32-byte `state` di `HttpOnly` Cookie & bandingkan dengan `subtle.ConstantTimeCompare` |
| **2. Tidak memakai PKCE (`S256`)** | Authorization Code interception di jaringan/OS | Selalu kirim `oauth2.S256ChallengeOption(verifier)` + `oauth2.VerifierOption(verifier)` |
| **3. Open Redirect di parameter `?next=`** | Korban diarahkan ke situs phishing `https://evil.com` setelah login sukses | Validasi ketat: hanya izinkan path relatif internal yang diawali `/` (dan bukan `//evil.com`!) |
| **4. Menaruh token di URL Redirect** | Token bocor ke Browser History, proxy logs, dan `Referer` | Gunakan **BFF + `HttpOnly` Cookie** lalu redirect bersih ke `/dashboard` |
| **5. Auto-Link email tanpa `email_verified`** | Pre-Account Takeover (hacker menguasai akun email korban) | Kunci identitas di `(provider, provider_user_id)` & wajib cek `email_verified == true` |

### Helper Anti Open Redirect di Golang (Simpel & Penting!)

Jika kamu ingin mendukung fitur *"setelah login, kembali ke halaman sebelum login (`?next=/settings`)"*, selalu sanitasi path tujuannya:

```go
func sanitizeNextPath(raw string) string {
	// Wajib diawali "/" tunggal, bukan "//evil.com" atau "https://evil.com"
	if raw == "" || raw[0] != '/' || (len(raw) > 1 && raw[1] == '/') {
		return "/dashboard"
	}
	return raw
}
```

## 3. Automated Testing OAuth Callback Tanpa Internet (Mock Provider `httptest`)

Bagaimana cara menulis unit test OAuth di CI/CD tanpa bergantung ke server Google asli? Gunakan **`httptest.NewServer`** sebagai **Mock OAuth Provider** lalu arahkan `oauth2.Config.Endpoint` ke URL mock server tersebut!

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
	// 1. Buat Mock OAuth Provider (mensimulasikan Google/GitHub /authorize dan /token)
	mockIdP := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/authorize":
			// Simulasikan user klik "Allow": redirect balik ke RedirectURL dengan code & state asli
			redirectURI := r.URL.Query().Get("redirect_uri")
			state := r.URL.Query().Get("state")
			if r.URL.Query().Get("code_challenge_method") != "S256" {
				t.Errorf("PKCE S256 wajib dikirim!")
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

	// 2. Bangun server aplikasi kita yang diarahkan ke mockIdP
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

	// 3. Jalankan full redirect flow dengan cookiejar (seperti browser sungguhan!)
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

Jalankan dengan `go test -v -race ./...` dan seluruh alur OAuth + PKCE + `state` kamu terverifikasi dalam waktu kurang dari 50 milidetik tanpa koneksi internet!

## 4. Checklist Launch Produksi OAuth 2.0 & OIDC (Golang)

- **HTTPS Wajib:** Semua `RedirectURL` produksi wajib `https://` dan semua cookie wajib `Secure: true`.
- **Secrets Management:** `CLIENT_SECRET` dimuat dari environment / Secret Manager, tidak pernah masuk Git.
- **PKCE (`S256`) + `state` + `nonce`:** Semua aktif dan disimpan di `HttpOnly; SameSite=Lax` Cookie berumur pendek (5 menit) lalu langsung dihapus di callback (`MaxAge: -1`).
- **OIDC Verification:** Verifikasi `id_token` dengan `coreos/go-oidc/v3/oidc` (signature JWKS, `aud`, `iss`, `exp`, `nonce`).
- **Account Linking Aman:** Simpan `(provider, provider_user_id)` di tabel `oauth_accounts` terpisah; jangan pernah auto-link jika `email_verified != true`.
- **Sesi Aplikasi Sendiri:** Cetak Access JWT pendek + Refresh Token Rotation milik aplikasi sendiri dalam **`HttpOnly` Cookie** lalu redirect bersih ke frontend tanpa token di URL.
- **Error Handling & Logging:** Jangan bocorkan pesan error mentah dari `Exchange()` ke user; log detailnya di server dengan correlation ID.

## 5. Referensi Dokumentasi Resmi

- [Go `golang.org/x/oauth2/clientcredentials` Documentation](https://pkg.go.dev/golang.org/x/oauth2/clientcredentials)
- [RFC 9700 - OAuth 2.0 Security Best Current Practice](https://datatracker.ietf.org/doc/html/rfc9700)
- [OWASP OAuth 2.0 Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/OAuth2_Cheat_Sheet.html)

---

## Tantangan Mini

### Tantangan 1: Mengetes Skenario Serangan CSRF di `TestOAuthFlowWithMockProvider`
Bagaimana kamu menulis test kedua `TestOAuthCallback_RejectsStateMismatch` untuk memastikan endpoint `/auth/callback` benar-benar mengembalikan `403 Forbidden` jika query `?state=hacker-state` tidak cocok dengan cookie?

<details>
<summary>Lihat solusi</summary>

Buat request langsung ke `appServer.URL + "/auth/callback?code=mock-auth-code&state=hacker-state"` menggunakan `http.Client` dengan cookie `oauth_state=real-state-123` (atau tanpa cookie sama sekali), lalu assert bahwa `resp.StatusCode == http.StatusForbidden` (`403`). Ini membuktikan proteksi anti-CSRF aktif dan tidak bisa dilewati!

</details>

### Tantangan 2: Kapan Memakai `Client Credentials` vs `Authorization Code + PKCE`?
Tentukan OAuth flow mana yang tepat untuk dua skenario berikut:
1. Aplikasi web dashboard SaaS yang membiarkan user login dengan akun Google kantornya.
2. Service sinkronisasi stok gudang (background Go daemon) yang setiap 5 menit menarik data dari API ERP partner.

<details>
<summary>Lihat solusi</summary>

1. **Web dashboard SaaS (ada user manusia):** Wajib memakai **Authorization Code Flow + PKCE (OIDC)** dengan BFF + JWT `HttpOnly` Cookie.
2. **Background Go daemon sinkronisasi stok (Machine-to-Machine, tanpa user):** Memakai **Client Credentials Flow** (`golang.org/x/oauth2/clientcredentials`) karena aplikasi mengautentikasi dirinya sendiri sebagai mesin menggunakan `client_id` dan `client_secret`.

</details>

---

**Bagian sebelumnya:** [Bagian 5 - Menghubungkan OAuth Callback ke Sesi JWT `HttpOnly` Cookie (SPA & Mobile)](/blog/oauth-go-05-menghubungkan-oauth-dengan-jwt-session-spa)

**Ingin memperdalam fondasi JWT, Refresh Token Rotation, & Asymmetric `RS256` + `JWKS`?** Baca seri pendampingnya di **[Belajar JWT (JSON Web Token) Step-by-Step dengan Golang (Bagian 1)](/blog/jwt-go-01-pengenalan-struktur-jwt-session)**!
