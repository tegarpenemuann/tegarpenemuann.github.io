---
title: "Praktek Asli Step-by-Step: Implementasi Login with Google di Golang (golang.org/x/oauth2 + PKCE + state)"
---

# Praktek Asli Step-by-Step: Implementasi "Login with Google" di Golang (`golang.org/x/oauth2` + PKCE + `state`)

Saatnya praktek nyata! Di bagian ini kita akan membangun server **Golang** yang benar-benar bisa dipakai untuk **"Login with Google"** secara aman menggunakan library resmi **`golang.org/x/oauth2`**, lengkap dengan **PKCE (`S256`)** dan **`state` anti-CSRF** yang disimpan di **`HttpOnly` Cookie** sementara.

## 1. Step 1: Daftar Aplikasi di Google Cloud Console (3 Menit)

Ikuti langkah berurutan ini untuk mendapatkan `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET`:

1. Buka [Google Cloud Console](https://console.cloud.google.com/) lalu buat project baru (misal: `go-oauth-lab`).
2. Masuk ke menu **APIs & Services -> OAuth consent screen** (atau **Google Auth Platform -> Overview**).
   - Pilih **External** (untuk akun Gmail umum).
   - Isi **App name** (misal `Go OAuth Lab`) dan **User support email**.
   - Di bagian **Test users**, tambahkan alamat Gmail kamu sendiri agar bisa login saat status masih *Testing*.
3. Masuk ke **Credentials -> Create Credentials -> OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized redirect URIs**: masukkan persis alamat ini (tanpa garis miring di akhir!):
     ```text
     http://localhost:8080/auth/google/callback
     ```
4. Klik **Create**, lalu salin **Client ID** dan **Client Secret**.

> **Peringatan Penting:** Jangan pernah menaruh `GOOGLE_CLIENT_SECRET` di dalam kode Go atau commit ke GitHub! Gunakan environment variable atau file `.env` yang masuk ke `.gitignore`.

## 2. Step 2: Setup Project Golang & Install `golang.org/x/oauth2`

```bash
mkdir oauth-go-lab
cd oauth-go-lab
go mod init oauth-go-lab
go get golang.org/x/oauth2
```

Paket `golang.org/x/oauth2` sudah mendukung **PKCE bawaan** lewat fungsi `oauth2.GenerateVerifier()`, `oauth2.S256ChallengeOption(verifier)`, dan `oauth2.VerifierOption(verifier)`!

## 3. Step 3: Menulis Server "Login with Google" (`cmd/google/main.go`)

Mari kita buat file `cmd/google/main.go` yang lengkap dan mudah dibaca pemula:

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
		Path:     "/auth/google/callback", // Hanya dikirim ke endpoint callback!
		HttpOnly: true,
		Secure:   a.isProd,
		SameSite: http.SameSiteLaxMode, // WAJIB Lax (bukan Strict!) agar cookie terkirim saat redirect dari Google
		MaxAge:   300,                  // Berlaku 5 menit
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

// 1. Halaman home sederhana dengan tombol Login with Google
func (a *App) handleHome(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	fmt.Fprint(w, `<h1>Go OAuth 2.0 Lab</h1><a href="/auth/google/login">Login with Google</a>`)
}

// 2. Memulai Authorization Code Flow + PKCE (S256) + state
func (a *App) handleGoogleLogin(w http.ResponseWriter, r *http.Request) {
	state, err := randomState()
	if err != nil {
		http.Error(w, "gagal membuat state", http.StatusInternalServerError)
		return
	}

	// Buat PKCE code_verifier secara otomatis dengan golang.org/x/oauth2
	verifier := oauth2.GenerateVerifier()

	// Simpan state & verifier di HttpOnly Cookie sementara
	a.setTempCookie(w, cookieOAuthState, state)
	a.setTempCookie(w, cookieOAuthVerifier, verifier)

	// Bangun URL Google consent lengkap dengan code_challenge (S256)
	authURL := a.googleCfg.AuthCodeURL(
		state,
		oauth2.S256ChallengeOption(verifier),
		oauth2.AccessTypeOnline,
	)

	http.Redirect(w, r, authURL, http.StatusFound)
}

// 3. Menerima callback dari Google, verifikasi state, tukar code -> token
func (a *App) handleGoogleCallback(w http.ResponseWriter, r *http.Request) {
	// Selalu bersihkan cookie sementara di akhir request
	defer a.clearTempCookie(w, cookieOAuthState)
	defer a.clearTempCookie(w, cookieOAuthVerifier)

	// Cek apakah user membatalkan consent di halaman Google
	if errMsg := r.URL.Query().Get("error"); errMsg != "" {
		http.Error(w, "login dibatalkan atau ditolak: "+errMsg, http.StatusUnauthorized)
		return
	}

	// A. Validasi state anti-CSRF (constant-time comparison)
	stateCookie, err := r.Cookie(cookieOAuthState)
	if err != nil || stateCookie.Value == "" {
		http.Error(w, "cookie state tidak ditemukan atau kedaluwarsa", http.StatusBadRequest)
		return
	}
	queryState := r.URL.Query().Get("state")
	if subtle.ConstantTimeCompare([]byte(stateCookie.Value), []byte(queryState)) != 1 {
		http.Error(w, "invalid oauth state (kemungkinan CSRF)", http.StatusForbidden)
		return
	}

	// B. Ambil PKCE code_verifier dari cookie sementara
	verifierCookie, err := r.Cookie(cookieOAuthVerifier)
	if err != nil || verifierCookie.Value == "" {
		http.Error(w, "cookie pkce verifier tidak ditemukan", http.StatusBadRequest)
		return
	}

	code := r.URL.Query().Get("code")
	if code == "" {
		http.Error(w, "authorization code kosong", http.StatusBadRequest)
		return
	}

	// C. Back-Channel Exchange: tukar code + client_secret + code_verifier ke token Google
	tok, err := a.googleCfg.Exchange(
		r.Context(),
		code,
		oauth2.VerifierOption(verifierCookie.Value),
	)
	if err != nil {
		log.Printf("oauth exchange error: %v", err)
		http.Error(w, "gagal menukar authorization code", http.StatusUnauthorized)
		return
	}

	// D. Panggil Google OIDC UserInfo endpoint memakai Access Token
	client := a.googleCfg.Client(r.Context(), tok)
	resp, err := client.Get("https://openidconnect.googleapis.com/v1/userinfo")
	if err != nil {
		http.Error(w, "gagal mengambil profil user Google", http.StatusBadGateway)
		return
	}
	defer resp.Body.Close()

	var profile GoogleUserInfo
	if err := json.NewDecoder(resp.Body).Decode(&profile); err != nil {
		http.Error(w, "gagal decode profil Google", http.StatusInternalServerError)
		return
	}

	// Sementara tampilkan profil JSON (di Part 4 & 5 kita simpan ke DB & cetak JWT HttpOnly Cookie!)
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"message": "Login with Google berhasil!",
		"profile": profile,
	})
}

func main() {
	clientID := os.Getenv("GOOGLE_CLIENT_ID")
	clientSecret := os.Getenv("GOOGLE_CLIENT_SECRET")
	if clientID == "" || clientSecret == "" {
		log.Fatal("Set env GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET terlebih dahulu!")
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

	log.Println("Server OAuth berjalan di http://localhost:8080")
	log.Fatal(http.ListenAndServe(":8080", mux))
}
```

## 4. Step 4: Menjalankan & Menguji di Browser!

Set environment variable lalu jalankan server:

```bash
# macOS / Linux
export GOOGLE_CLIENT_ID="isi-client-id-kamu.apps.googleusercontent.com"
export GOOGLE_CLIENT_SECRET="isi-client-secret-kamu"
go run ./cmd/google
```

```powershell
# Windows PowerShell
$env:GOOGLE_CLIENT_ID="isi-client-id-kamu.apps.googleusercontent.com"
$env:GOOGLE_CLIENT_SECRET="isi-client-secret-kamu"
go run ./cmd/google
```

Buka `http://localhost:8080`, klik **Login with Google**, pilih akun Gmail kamu, dan kamu akan melihat respon JSON berisi `sub`, `email`, `email_verified: true`, `name`, dan `picture`!

> **Kenapa `SameSite: http.SameSiteLaxMode` wajib dipakai (BUKAN `SameSiteStrictMode`)?**
> Karena saat Google me-redirect browser kembali ke `/auth/google/callback`, itu adalah navigasi **cross-site top-level GET**. Jika cookie `oauth_state` memakai `SameSite=Strict`, browser **tidak akan mengirim cookie tersebut** sehingga login selalu gagal dengan error *"cookie state tidak ditemukan"*!

## 5. Referensi Dokumentasi Resmi

- [Go `golang.org/x/oauth2` Package Documentation](https://pkg.go.dev/golang.org/x/oauth2)
- [Google Identity - OAuth 2.0 for Web Server Applications](https://developers.google.com/identity/protocols/oauth2/web-server)

---

## Tantangan Mini

### Tantangan 1: Debugging Error `redirect_uri_mismatch`
Saat klik **Login with Google**, Google menolak dengan halaman error `Error 400: redirect_uri_mismatch`. Sebutkan 3 penyebab paling umum dan cara memperbaikinya!

<details>
<summary>Lihat solusi</summary>

Google melakukan perbandingan string **exact match (persis karakter demi karakter)** terhadap `RedirectURL`:
1. Perbedaan trailing slash (`http://localhost:8080/auth/google/callback/` vs tanpa `/`).
2. Perbedaan host atau protokol (`127.0.0.1` vs `localhost`, atau `http://` vs `https://`).
3. Perbedaan port (`:8080` vs `:3000`) atau belum menekan tombol **Save** di Google Cloud Console (kadang butuh 1-5 menit propagasi).

</details>

### Tantangan 2: Memaksa Pilih Akun Google (`prompt=select_account`)
Secara default, jika browser hanya login di 1 akun Gmail, Google langsung me-redirect balik tanpa menampilkan layar pemilihan akun. Tambahkan satu opsi di `a.googleCfg.AuthCodeURL(...)` agar user selalu bisa memilih akun Gmail mana yang ingin dipakai!

<details>
<summary>Lihat solusi</summary>

Gunakan `oauth2.SetAuthURLParam("prompt", "select_account")` saat memanggil `AuthCodeURL`:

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

**Bagian sebelumnya:** [Bagian 2 - Authorization Code Flow + PKCE (`S256`) & `state`](/blog/oauth-go-02-authorization-code-flow-pkce-state) | **Bagian berikutnya:** [Bagian 4 - Verifikasi OIDC `ID Token` (`coreos/go-oidc`), Login with GitHub, & Account Linking di Database](/blog/oauth-go-04-oidc-id-token-github-account-linking)
