---
title: "JWT Tingkat Lanjut: Asymmetric RS256, Generate Key Pair, & Endpoint JWKS untuk Multi-Microservice"
---

# JWT Tingkat Lanjut: Asymmetric `RS256`, Generate Key Pair, & Endpoint `JWKS` untuk Multi-Microservice

Jika kamu punya 10 microservice (`Auth`, `Order`, `Payment`, `Notification`, `Analytics`, dll.) dan memakai **`HS256`**, maka seluruh 10 service tersebut harus memegang **kunci rahasia yang sama**. Akibatnya: jika 1 service kecil seperti `Analytics` diretas dan env secret-nya bocor, penyerang bisa mencetak JWT `admin` yang diterima oleh `Payment Service`!

Solusi arsitektur skala enterprise adalah **Asymmetric Signing (`RS256`) + JWKS (`/.well-known/jwks.json`)**:
- **Hanya Auth Service** yang memegang **Private Key** (satu-satunya yang bisa menandatangani token!).
- **Semua microservice lain** hanya mengambil **Public Key** dari endpoint **`GET /.well-known/jwks.json`** untuk **memverifikasi** token (mustahil memalsukan token meskipun Public Key bersifat publik!).

## Langkah 1: Generate Pasangan RSA Key Pair (2048-bit)

```bash
mkdir -p certs
# 1. Buat Private Key (RAHASIA - hanya untuk Auth Service!)
openssl genpkey -algorithm RSA -out certs/private.pem -pkeyopt rsa_keygen_bits:2048

# 2. Ekstrak Public Key (AMAN dibagikan ke semua microservice!)
openssl rsa -pubout -in certs/private.pem -out certs/public.pem
```

## Langkah 2: Signing `RS256` + Key ID (`kid`) di Auth Service Go

Menambahkan **`kid` (Key ID)** di header JWT sangat penting untuk **Zero-Downtime Key Rotation**: saat kamu mengganti key pair bulan depan, server bisa melayani `key-2026-12` (baru) sambil tetap memverifikasi `key-2026-11` (lama) hingga token lama habis masa berlakunya!

```go
package rsajwt

import (
	"crypto/rsa"
	"errors"
	"os"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

type RSAManager struct {
	privateKey *rsa.PrivateKey
	publicKey  *rsa.PublicKey
	keyID      string
	issuer     string
}

func NewRSAManager(privPath, pubPath, keyID, issuer string) (*RSAManager, error) {
	privBytes, err := os.ReadFile(privPath)
	if err != nil {
		return nil, err
	}
	privKey, err := jwt.ParseRSAPrivateKeyFromPEM(privBytes)
	if err != nil {
		return nil, err
	}

	pubBytes, err := os.ReadFile(pubPath)
	if err != nil {
		return nil, err
	}
	pubKey, err := jwt.ParseRSAPublicKeyFromPEM(pubBytes)
	if err != nil {
		return nil, err
	}

	return &RSAManager{
		privateKey: privKey,
		publicKey:  pubKey,
		keyID:      keyID,
		issuer:     issuer,
	}, nil
}

func (m *RSAManager) Sign(userID, role string, ttl time.Duration) (string, error) {
	claims := jwt.MapClaims{
		"sub":  userID,
		"role": role,
		"iss":  m.issuer,
		"iat":  time.Now().Unix(),
		"exp":  time.Now().Add(ttl).Unix(),
	}

	tok := jwt.NewWithClaims(jwt.SigningMethodRS256, claims)
	tok.Header["kid"] = m.keyID // tandai Key ID untuk mendukung Key Rotation!
	return tok.SignedString(m.privateKey)
}

func (m *RSAManager) Verify(tokenStr string) (jwt.MapClaims, error) {
	claims := jwt.MapClaims{}
	parsed, err := jwt.ParseWithClaims(
		tokenStr,
		claims,
		func(t *jwt.Token) (any, error) {
			return m.publicKey, nil
		},
		jwt.WithValidMethods([]string{jwt.SigningMethodRS256.Alg()}),
		jwt.WithIssuer(m.issuer),
		jwt.WithExpirationRequired(),
	)
	if err != nil || !parsed.Valid {
		return nil, errors.New("token RS256 tidak valid")
	}
	return claims, nil
}
```

## Langkah 3: Menyajikan Endpoint Standar `GET /.well-known/jwks.json`

Microservice lain (Go, Node.js, Python, hingga API Gateway Kong/Envoy!) dapat mengambil Public Key otomatis dari endpoint standar RFC 7517 ini:

```go
func (m *RSAManager) HandleJWKS(w http.ResponseWriter, r *http.Request) {
	// Encode modulus N dan exponent E dari RSA Public Key ke Base64Url
	n := base64.RawURLEncoding.EncodeToString(m.publicKey.N.Bytes())
	e := base64.RawURLEncoding.EncodeToString(big.NewInt(int64(m.publicKey.E)).Bytes())

	jwks := map[string]any{
		"keys": []map[string]string{
			{
				"kty": "RSA",
				"alg": "RS256",
				"use": "sig",
				"kid": m.keyID,
				"n":   n,
				"e":   e,
			},
		},
	}

	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "public, max-age=3600")
	json.NewEncoder(w).Encode(jwks)
}
```

Microservice lain cukup meng-cache respon `/.well-known/jwks.json` di memori selama 1 jam (dan otomatis me-refresh bila melihat `kid` baru) -> **0 panggilan jaringan ke Auth Service per request**!

## Referensi Dokumentasi Resmi

- [RFC 7517: JSON Web Key (JWK & JWKS)](https://datatracker.ietf.org/doc/html/rfc7517)
- [MicahParks/keyfunc (Auto-Refreshing JWKS Client untuk Go)](https://github.com/MicahParks/keyfunc)

## Challenge

### Challenge 1: Kenapa `HS256` Kurang Ideal Saat Banyak Microservice Berbeda Memverifikasi Token?

Bandingkan dampak kebocoran kunci pada 1 service non-kritis antara `HS256` vs `RS256`.

<details>
<summary>Lihat solusi</summary>

Pada `HS256`, kunci verifikasi **sama persis** dengan kunci pembuat token, sehingga bocornya 1 service kecil memungkinkan penyerang memalsukan token untuk seluruh sistem. Pada `RS256`, service lain hanya memegang **Public Key** (cuma bisa memverifikasi, mustahil menandatangani token baru), sehingga kompromi 1 service tidak membahayakan Auth Service!

</details>

### Challenge 2: Bagaimana Cara Merotasi RSA Key Pair Tanpa Memaksa Semua User Logout Mendadak?

Jelaskan langkah rotasi aman memakai header `kid` di `JWKS`.

<details>
<summary>Lihat solusi</summary>

1. Tambahkan Public Key baru (`kid: "key-v2"`) ke array `keys` di `/.well-known/jwks.json` **sambil tetap mempertahankan `key-v1`**.
2. Mulai menandatangani token baru dengan Private Key `key-v2`.
3. Setelah melewati masa berlaku Access Token (misal 15-30 menit), seluruh token `key-v1` sudah kadaluwarsa -> hapus `key-v1` dari JWKS dengan aman!

</details>

## Ringkasan

- Gunakan **`RS256` (Asymmetric)** + **`kid`** + **`/.well-known/jwks.json`** ketika banyak microservice atau API Gateway perlu memverifikasi JWT secara independen.

Lanjut ke [Celah Keamanan Klasik JWT, Unit Testing (`httptest`), & Checklist Produksi Golang](/blog/jwt-go-06-serangan-jwt-testing-checklist-produksi).
