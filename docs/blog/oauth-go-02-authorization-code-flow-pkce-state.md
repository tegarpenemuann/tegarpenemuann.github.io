---
title: "Membedah Authorization Code Flow + PKCE (S256) & Proteksi CSRF (state) Step-by-Step"
---

# Membedah Authorization Code Flow + PKCE (`S256`) & Proteksi CSRF (`state`) Step-by-Step

Sebelum kita menulis kode Golang untuk Login with Google di Part 3, kita wajib paham **setiap langkah di balik layar** **Authorization Code Flow + PKCE + `state`**. Kalau kamu mengerti alur 6 langkah ini, kamu tidak akan pernah lagi bingung saat debugging error OAuth seperti `redirect_uri_mismatch`, `invalid_grant`, atau `state mismatch`!

## 1. Kenapa Harus Pakai "Authorization Code" (Tidak Langsung Kasih Token di URL)?

Pernah terpikir: kenapa Google tidak langsung me-redirect browser ke `http://localhost:8080/callback?access_token=RAHASIA` saja?

Karena **URL di browser sangat mudah bocor**: tercatat di Browser History, server proxy logs, ekstensi browser, dan header HTTP `Referer`!

Solusi cerdas OAuth 2.0 adalah **2 tahap terpisah**:
1. **Front-Channel (lewat Browser):** Google hanya mengirim **Authorization Code** sementara (berlaku 1 menit, sekali pakai).
2. **Back-Channel (Server-to-Server HTTPS langsung):** Backend Golang kita menukar `code` tersebut langsung ke server Google bersama `client_secret` dan `code_verifier` (PKCE) untuk mendapatkan **Access Token & ID Token** tanpa pernah lewat browser!

## 2. Diagram Sequence Lengkap: 6 Langkah Authorization Code Flow + PKCE + `state`

```mermaid
sequenceDiagram
    participant U as Browser User
    participant Go as Backend Golang Kita
    participant IdP as Google / GitHub (Auth Server)

    U->>Go: 1. GET /auth/google/login
    Note over Go: Generate random `state` + `code_verifier`<br/>Hitung `code_challenge = BASE64URL(SHA256(verifier))`<br/>Simpan `state` & `verifier` di HttpOnly Cookie sementara
    Go-->>U: 2. 302 Redirect ke IdP (+ state, code_challenge, S256)
    U->>IdP: 3. User login & klik "Allow" di halaman resmi IdP
    IdP-->>U: 4. 302 Redirect ke /auth/google/callback?code=XYZ&state=ABC
    U->>Go: 5. Browser kirim ?code=XYZ&state=ABC (+ HttpOnly Cookie)
    Note over Go: Cek `state` URL == `state` Cookie (Anti-CSRF!)
    Go->>IdP: 6. Back-Channel POST /token (code + client_secret + code_verifier)
    Note over IdP: Verifikasi SHA256(code_verifier) == code_challenge
    IdP-->>Go: 7. JSON { access_token, id_token, refresh_token }
    Note over Go: Verifikasi ID Token -> Set Session JWT HttpOnly Cookie!
    Go-->>U: 8. 302 Redirect bersih ke /dashboard
```

## 3. Memahami Parameter `state` (Pelindung Anti-CSRF Login!)

Apa yang terjadi jika kamu **lupa mengecek `state`**?

Bayangkan skenario serangan **Login CSRF**:
1. Hacker login ke akun Google miliknya sendiri di aplikasimu, lalu berhenti tepat sebelum membuka `/auth/google/callback?code=KODE_MILIK_HACKER`.
2. Hacker mengirim link jebakan itu ke korban lewat chat.
3. Korban mengklik link tersebut. Jika backend Golang tidak memeriksa `state`, backend langsung menukar `KODE_MILIK_HACKER` dan membuat browser korban **terlogin ke akun milik hacker!**
4. Jika korban kemudian mengunggah dokumen sensitif atau menautkan kartu kredit, semuanya masuk ke akun hacker!

**Cara `state` memblokir serangan ini:**
- Saat user mengklik `/auth/google/login`, backend Golang membuat string acak 32-byte (`state`), menyimpannya di **`HttpOnly` Cookie** browser user, dan menyertakannya di URL redirect ke Google.
- Saat Google me-redirect balik ke `/callback?state=...`, backend wajib membandingkan `query.Get("state")` dengan isi `HttpOnly` Cookie secara constant-time (`subtle.ConstantTimeCompare`). Karena link jebakan hacker tidak cocok dengan cookie browser korban, serangan **100% diblokir**!

## 4. Memahami PKCE (`S256`): Pelindung Anti-Code Interception!

**PKCE (Proof Key for Code Exchange - RFC 7636)** awalnya dibuat untuk aplikasi mobile, tapi di **OAuth 2.1 wajib dipakai di SEMUA aplikasi termasuk web backend Golang**!

Cara kerjanya mirip seperti **gembok dan kunci sekali pakai**:
1. **Buat Kunci (`code_verifier`):** Backend membuat string acak kriptografi 43-128 karakter. Simpan rahasia di `HttpOnly` Cookie (JANGAN dikirim ke Google di langkah awal!).
2. **Buat Gembok (`code_challenge`):** Hitung hash satu arahnya:
   ```text
   code_challenge = Base64UrlNoPadding( SHA256(code_verifier) )
   ```
3. **Kirim Gembok ke Google:** Saat redirect ke Google, kirim `code_challenge` dan `code_challenge_method=S256`. Google mencatat gembok itu bersama `code`.
4. **Tunjukkan Kunci Asli saat Exchange:** Saat backend Golang menukar `code` ke token di Back-Channel, backend mengirim `code_verifier` asli. Google menghitung ulang `SHA256(code_verifier)` dan membandingkannya dengan `code_challenge` tadi.

Jika pencuri di tengah jalan berhasil mencuri `code` dari browser/OS, mereka tetap **tidak bisa menukarnya menjadi token** karena mereka tidak punya `code_verifier` asli!

## 5. Praktek Mini di Golang: Membuat Helper `state` & PKCE `S256` Sendiri

Mari kita lihat betapa ringkas dan jelasnya mekanisme `state` dan PKCE `S256` dengan standard library Golang (catatan: di Part 3, `golang.org/x/oauth2` sudah menyediakan helper bawaan `oauth2.GenerateVerifier()` dan `oauth2.S256ChallengeOption()`, tetapi menulisnya sekali ini akan membuatmu paham 100% cara kerjanya!).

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

Coba jalankan dengan `go run main.go`, kamu akan melihat string aman Base64Url tanpa padding (`=`) sesuai standar RFC 7636!

## 6. Referensi Dokumentasi Resmi

- [RFC 7636 - Proof Key for Code Exchange (PKCE)](https://datatracker.ietf.org/doc/html/rfc7636)
- [RFC 9700 - OAuth 2.0 Security Best Current Practice](https://datatracker.ietf.org/doc/html/rfc9700)
- [Go `crypto/subtle` ConstantTimeCompare Documentation](https://pkg.go.dev/crypto/subtle)

---

## Tantangan Mini

### Tantangan 1: Kenapa `S256`, Bukan `plain`?
Spesifikasi PKCE sebenarnya memiliki dua metode: `S256` dan `plain` (di mana `code_challenge == code_verifier`). Mengapa metode `plain` tidak boleh dipakai di produksi?

<details>
<summary>Lihat solusi</summary>

Pada metode `plain`, nilai `code_verifier` asli dikirim terang-terangan di query string URL redirect (`?code_challenge=...`). Jika penyerang mampu mengintip URL redirect atau browser history, mereka langsung mendapatkan `code_verifier` sekaligus `code`, sehingga seluruh perlindungan PKCE menjadi sia-sia. Dengan `S256`, hanya hash SHA-256 satu arah yang terlihat di URL, sehingga mustahil membalikkan `code_challenge` kembali menjadi `code_verifier`.

</details>

### Tantangan 2: Masa Berlaku Cookie `state` & `code_verifier`
Berapa lama sebaiknya `MaxAge` untuk `HttpOnly` Cookie yang menyimpan `state` dan `code_verifier`, dan apa yang harus dilakukan segera setelah `/auth/google/callback` berhasil memverifikasinya?

<details>
<summary>Lihat solusi</summary>

Set `MaxAge` pendek saja, misalnya **5 hingga 10 menit** (`300` sampai `600` detik), cukup lama bagi user untuk mengetik password dan 2FA di Google, tapi tidak dibiarkan lama di browser. Segera setelah callback memverifikasi `state` dan menukar `code`, **langsung hapus kedua cookie tersebut (`MaxAge: -1`)** agar bersifat sekali pakai (single-use) dan tidak bisa di-replay!

</details>

---

**Bagian sebelumnya:** [Bagian 1 - Pengenalan OAuth 2.0 & OpenID Connect (OIDC) dari Nol](/blog/oauth-go-01-pengenalan-oauth2-oidc-roles) | **Bagian berikutnya:** [Bagian 3 - Praktek Asli Step-by-Step: Implementasi "Login with Google" di Golang (`golang.org/x/oauth2` + PKCE + `state`)](/blog/oauth-go-03-praktek-google-oauth-golang-step-by-step)
