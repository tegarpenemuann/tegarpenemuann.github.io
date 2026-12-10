---
title: "Step-by-Step Membuat & Memverifikasi JWT Pertama di Golang (golang-jwt/jwt/v5)"
---

# Step-by-Step Membuat & Memverifikasi JWT Pertama di Golang (`golang-jwt/jwt/v5`)

Sekarang kita langsung praktik coding dengan **Golang**! Di ekosistem Go, library standar dan paling aktif dirawat adalah **`github.com/golang-jwt/jwt/v5`** (jangan memakai repo lama `dgrijalva/jwt-go` yang sudah diarsipkan dan punya kerentanan lama!).

## Langkah 1: Setup Proyek Go & Install `golang-jwt/jwt/v5`

```bash
mkdir jwt-go-starter
cd jwt-go-starter
go mod init jwt-go-starter
go get github.com/golang-jwt/jwt/v5
```

## Langkah 2: Membuat Package Token yang Aman (`internal/token/jwt.go`)

Buat folder `internal/token/` dan file `internal/token/jwt.go`. Perhatikan 3 proteksi penting yang langsung kita tanam sejak hari pertama:
1. Memakai `jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()})` -> **mencegah serangan `alg: none` dan Algorithm Confusion!**
2. Memakai `jwt.WithIssuer(...)` dan `jwt.WithExpirationRequired()` -> menolak token tanpa tanggal kedaluwarsa atau dari penerbit asing.
3. Memastikan panjang `secret` minimal 32 byte (256-bit) saat inisialisasi!

```go
package token

import (
	"errors"
	"fmt"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

type AccessClaims struct {
	Role string `json:"role"`
	jwt.RegisteredClaims
}

type Manager struct {
	secret []byte
	issuer string
	ttl    time.Duration
}

func NewManager(secret, issuer string, ttl time.Duration) (*Manager, error) {
	if len(secret) < 32 {
		return nil, errors.New("JWT secret minimal harus 32 karakter (256-bit)")
	}
	return &Manager{
		secret: []byte(secret),
		issuer: issuer,
		ttl:    ttl,
	}, nil
}

// Generate membuat Access Token baru bertanda tangan HS256
func (m *Manager) Generate(userID, role string) (string, error) {
	now := time.Now()
	claims := AccessClaims{
		Role: role,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			Issuer:    m.issuer,
			IssuedAt:  jwt.NewNumericDate(now),
			NotBefore: jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(m.ttl)),
		},
	}

	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return tok.SignedString(m.secret)
}

// Verify memeriksa algoritma, signature, issuer, dan masa berlaku token
func (m *Manager) Verify(tokenString string) (*AccessClaims, error) {
	claims := &AccessClaims{}

	parsed, err := jwt.ParseWithClaims(
		tokenString,
		claims,
		func(t *jwt.Token) (any, error) {
			return m.secret, nil
		},
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
		jwt.WithIssuer(m.issuer),
		jwt.WithExpirationRequired(),
	)
	if err != nil {
		return nil, fmt.Errorf("token tidak valid: %w", err)
	}
	if !parsed.Valid {
		return nil, errors.New("token tidak valid")
	}
	return claims, nil
}
```

## Langkah 3: Uji Langsung di Terminal (`main.go`)

Buat `main.go` untuk melihat proses generate, verifikasi sukses, dan penolakan otomatis saat 1 huruf token diubah oleh penyerang:

```go
package main

import (
	"fmt"
	"log"
	"time"

	"jwt-go-starter/internal/token"
)

func main() {
	// Di produksi, selalu baca secret dari environment variable (os.Getenv("JWT_SECRET"))!
	mgr, err := token.NewManager("kunci-rahasia-super-panjang-minimal-32-karakter!!", "todo-api", 15*time.Minute)
	if err != nil {
		log.Fatal(err)
	}

	// 1. Generate JWT
	jwtStr, err := mgr.Generate("usr-001", "member")
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println("JWT berhasil dibuat:\n", jwtStr)

	// 2. Verifikasi JWT asli -> SUKSES!
	claims, err := mgr.Verify(jwtStr)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Printf("\nVerifikasi SUKSES! UserID=%s | Role=%s | Exp=%s\n",
		claims.Subject, claims.Role, claims.ExpiresAt.Time.Format(time.RFC3339))

	// 3. Simulasi Tampering: ubah 1 huruf terakhir token!
	tampered := jwtStr[:len(jwtStr)-1] + "X"
	if _, err := mgr.Verify(tampered); err != nil {
		fmt.Printf("\nSimulasi token diubah -> DITOLAK: %v\n", err)
	}
}
```

Jalankan:

```bash
go run main.go
```

## Referensi Dokumentasi Resmi

- [golang-jwt/jwt v5 Official Package Docs](https://pkg.go.dev/github.com/golang-jwt/jwt/v5)
- [golang-jwt Migration & Parser Options Guide](https://golang-jwt.github.io/jwt/usage/parse/)

## Challenge

### Challenge 1: Cara Membuat `JWT_SECRET` Acak yang Kuat Secara Kriptografis di Terminal

Kenapa string seperti `"secret123"` sangat berbahaya sebagai `JWT_SECRET`, dan perintah apa untuk menghasilkan secret acak 32 byte?

<details>
<summary>Lihat solusi</summary>

Secret pendek atau kata kamus bisa di-brute-force secara offline dalam hitungan detik (penyerang cukup mengambil 1 JWT miliknya lalu mencoba jutaan password di GPU sampai cocok, lalu bisa mencetak token `admin` sendiri!). Buat secret acak 256-bit dengan `openssl rand -base64 32` atau `crypto/rand` di Go!

</details>

### Challenge 2: Kenapa `jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()})` Wajib Dipasang di `ParseWithClaims`?

Apa celah keamanan yang terjadi jika parser menerima algoritma apa saja yang tertulis di Header token?

<details>
<summary>Lihat solusi</summary>

Tanpa membatasi algoritma yang diizinkan, penyerang bisa mengirim header `{"alg":"none"}` tanpa signature atau mengganti `RS256` menjadi `HS256` lalu menandatangani token memakai Public Key server (*Algorithm Confusion Attack*). Opsi `WithValidMethods` langsung menolak semua algoritma di luar whitelist `HS256`.

</details>

## Ringkasan

- Gunakan **`github.com/golang-jwt/jwt/v5`** dengan `jwt.RegisteredClaims` untuk membuat & memverifikasi JWT secara type-safe.
- Selalu aktifkan `WithValidMethods`, `WithIssuer`, `WithExpirationRequired`, dan secret minimal 32 byte dari environment variable.

Lanjut ke [Step-by-Step Endpoint Register, Login (`bcrypt`), `HttpOnly` Cookie, & Auth Middleware di Golang](/blog/jwt-go-03-login-middleware-httponly-cookie).
