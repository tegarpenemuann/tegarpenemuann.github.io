---
title: "Step-by-Step Access Token Pendek + Refresh Token Rotation, Reuse Detection, & Logout Aman"
---

# Step-by-Step Access Token Pendek + Refresh Token Rotation, Reuse Detection, & Logout Aman

Di bagian 03, `access_token` kita hanya berlaku **15 menit**. Kenapa tidak dibuat 30 hari saja biar user tidak sering login?
Karena JWT bersifat stateless! Jika JWT 30 hari dicuri atau user menekan Logout, token itu **tetap berlaku 30 hari penuh**!

Solusi standar industri adalah **Dual-Token Architecture**:
1. **Access Token (JWT, pendek: 10-15 menit)**: stateless, dikirim ke semua API endpoint.
2. **Refresh Token (Opaque random 32-byte, panjang: 7-30 hari)**: **disimpan hash SHA-256-nya di PostgreSQL/Redis**, hanya dikirim ke endpoint khusus `POST /api/auth/refresh` (dibatasi `Path: "/api/auth"` pada cookie!).

## 1. Cara Kerja Refresh Token Rotation + Reuse Detection

Setiap kali `access_token` habis (15 menit), frontend diam-diam memanggil `POST /api/auth/refresh`:
1. Server mengambil `refresh_token` dari `HttpOnly` Cookie, meng-hash dengan `SHA-256`, lalu mencarinya di database.
2. **Kasus Normal (`revoked == false` & belum expired)**:
   - Tandai refresh token lama sebagai **`revoked = true`** (Rotation!).
   - Buat **Access Token baru (15m)** + **Refresh Token baru (7h)** dalam 1 keluarga sesi (`family_id`).
3. **Kasus Pencurian (*Reuse Detection*)**:
   - Jika suatu saat refresh token yang **sudah `revoked = true`** dipakai lagi -> artinya penyerang (atau user asli setelah pencurian) memakai token ganda!
   - Server langsung **mencabut SELURUH token pada `family_id` tersebut** sehingga penyerang langsung terlempar keluar!

## 2. Implementasi Refresh Store & Rotation di Go (`internal/auth/refresh.go`)

```go
package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"sync"
	"time"
)

type RefreshRecord struct {
	TokenHash string
	UserID    string
	Role      string
	FamilyID  string
	Revoked   bool
	ExpiresAt time.Time
}

type RefreshStore struct {
	mu      sync.Mutex
	records map[string]*RefreshRecord // key: sha256(rawToken)
}

func NewRefreshStore() *RefreshStore {
	return &RefreshStore{records: make(map[string]*RefreshRecord)}
}

func GenerateOpaqueToken() (raw string, hash string, err error) {
	b := make([]byte, 32)
	if _, err = rand.Read(b); err != nil {
		return "", "", err
	}
	raw = base64.RawURLEncoding.EncodeToString(b)
	sum := sha256.Sum256([]byte(raw))
	hash = hex.EncodeToString(sum[:])
	return raw, hash, nil
}

func HashToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

func (s *RefreshStore) Issue(userID, role, familyID string, ttl time.Duration) (string, error) {
	raw, hash, err := GenerateOpaqueToken()
	if err != nil {
		return "", err
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	s.records[hash] = &RefreshRecord{
		TokenHash: hash,
		UserID:    userID,
		Role:      role,
		FamilyID:  familyID,
		Revoked:   false,
		ExpiresAt: time.Now().Add(ttl),
	}
	return raw, nil
}

// Rotate memverifikasi token lama, mendeteksi reuse attack, & menerbitkan token baru!
func (s *RefreshStore) Rotate(rawOld string, ttl time.Duration) (userID, role, rawNew string, err error) {
	oldHash := HashToken(rawOld)

	s.mu.Lock()
	defer s.mu.Unlock()

	rec, ok := s.records[oldHash]
	if !ok {
		return "", "", "", errors.New("refresh token tidak ditemukan")
	}

	// REUSE DETECTION: token lama yang sudah pernah dipakai dicoba ulang -> cabut seluruh family!
	if rec.Revoked {
		for _, r := range s.records {
			if r.FamilyID == rec.FamilyID {
				r.Revoked = true
			}
		}
		return "", "", "", errors.New("deteksi reuse attack: seluruh sesi dicabut")
	}

	if time.Now().After(rec.ExpiresAt) {
		return "", "", "", errors.New("refresh token sudah kadaluwarsa")
	}

	// Tandai token lama sebagai sudah terpakai (Rotation!)
	rec.Revoked = true

	// Terbitkan token baru di dalam FamilyID yang sama
	raw, newHash, err := GenerateOpaqueToken()
	if err != nil {
		return "", "", "", err
	}
	s.records[newHash] = &RefreshRecord{
		TokenHash: newHash,
		UserID:    rec.UserID,
		Role:      rec.Role,
		FamilyID:  rec.FamilyID,
		Revoked:   false,
		ExpiresAt: time.Now().Add(ttl),
	}
	return rec.UserID, rec.Role, raw, nil
}

func (s *RefreshStore) Revoke(raw string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if rec, ok := s.records[HashToken(raw)]; ok {
		rec.Revoked = true
	}
}
```

## 3. Endpoint `POST /api/auth/refresh` & `POST /api/auth/logout`

```go
func (s *Server) handleRefresh(w http.ResponseWriter, r *http.Request) {
	cookie, err := r.Cookie("refresh_token")
	if err != nil || cookie.Value == "" {
		http.Error(w, `{"error":"refresh token kosong"}`, http.StatusUnauthorized)
		return
	}

	userID, role, newRefresh, err := s.refreshStore.Rotate(cookie.Value, 7*24*time.Hour)
	if err != nil {
		s.clearAuthCookies(w)
		http.Error(w, `{"error":"sesi tidak valid, silakan login ulang"}`, http.StatusUnauthorized)
		return
	}

	newAccess, err := s.tokenMgr.Generate(userID, role)
	if err != nil {
		http.Error(w, `{"error":"gagal membuat access token"}`, http.StatusInternalServerError)
		return
	}

	s.setAuthCookies(w, newAccess, newRefresh)
	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"message":"token diperbarui"}`))
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie("refresh_token"); err == nil && cookie.Value != "" {
		s.refreshStore.Revoke(cookie.Value)
	}
	s.clearAuthCookies(w)
	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"message":"logout berhasil"}`))
}
```

> **Tips Keamanan Path Cookie**: set `Path: "/"` untuk `access_token`, tetapi set **`Path: "/api/auth"`** untuk `refresh_token` agar browser **hanya mengirim `refresh_token` ke endpoint refresh/logout**, tidak ikut lalu-lalang di ratusan request API biasa!

## Referensi Dokumentasi Resmi

- [Auth0: Refresh Token Rotation & Reuse Detection](https://auth0.com/docs/secure/tokens/refresh-tokens/refresh-token-rotation)
- [OWASP: JSON Web Token Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_for_Java_Cheat_Sheet.html)

## Challenge

### Challenge 1: Kenapa Kita Menyimpan `SHA-256(refreshToken)` di Database, Bukan String Refresh Token Mentah?

Apa bahayanya jika tabel `refresh_tokens` di PostgreSQL menyimpan raw token tanpa di-hash?

<details>
<summary>Lihat solusi</summary>

Jika suatu hari backup SQL atau akses read-only database bocor, penyerang yang memiliki raw refresh token bisa langsung menggunakannya untuk mencetak `access_token` baru atas nama seluruh pengguna! Dengan menyimpan hash **SHA-256** (seperti prinsip hashing password), data yang bocor di database tidak bisa langsung dipakai ulang sebagai token sah.

</details>

### Challenge 2: Kenapa Refresh Token Lebih Baik Berbentuk Random Opaque Token 32 Byte daripada JWT?

Jelaskan 2 keuntungan memakai random opaque token untuk Refresh Token.

<details>
<summary>Lihat solusi</summary>

1. Refresh Token **memang wajib dicek ke database** setiap kali dipakai (untuk revocation & rotation), jadi sifat stateless JWT tidak diperlukan di sini.
2. Opaque token 32 byte acak (`crypto/rand`) jauh lebih ringkas, tidak membawa payload yang bisa diintip, dan langsung diindeks berdasarkan SHA-256 hash-nya di database.

</details>

## Ringkasan

- Gabungkan **Access Token pendek (15m)** + **Refresh Token panjang (7h, disimpan hash SHA-256 di DB)** + **`Path: "/api/auth"`** pada cookie.
- Terapkan **Refresh Token Rotation + Reuse Detection** agar token yang dicuri otomatis membekukan seluruh `family_id` sesi.

Lanjut ke [JWT Tingkat Lanjut: Asymmetric `RS256`, Generate Key Pair, & Endpoint `JWKS` untuk Multi-Microservice](/blog/jwt-go-05-asymmetric-rs256-jwks-microservice).
