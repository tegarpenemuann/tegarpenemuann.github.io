---
title: "Pengenalan OAuth 2.0 & OpenID Connect (OIDC) dari Nol: Analogi Kunci Hotel, 4 Roles, & Bedanya dengan Auth Biasa"
---

# Pengenalan OAuth 2.0 & OpenID Connect (OIDC) dari Nol: Analogi Kunci Hotel, 4 Roles, & Bedanya dengan Auth Biasa

Pernah melihat tombol **"Login with Google"** atau **"Continue with GitHub"** di hampir semua aplikasi modern? Di balik satu klik tombol itu, bekerja dua standar industri yang sangat penting: **OAuth 2.0 (RFC 6749)** dan **OpenID Connect (OIDC)**.

Banyak developer pemula bingung membedakan: *"Apa bedanya OAuth 2.0 dengan OIDC? Dan apa hubungannya dengan JWT?"* Dalam seri **6 bagian step-by-step** ini, kamu akan belajar OAuth 2.0 & OIDC dari nol sampai praktek asli di **Golang** (`golang.org/x/oauth2` dan `coreos/go-oidc/v3/oidc`), membangun Login with Google & GitHub, Account Linking yang aman di database, menghubungkannya ke sesi **JWT `HttpOnly` Cookie**, hingga `Client Credentials Flow` dan testing!

## 1. Analogi Kunci Hotel (Valet Key): Masalah Apa yang Diselesaikan OAuth 2.0?

Sebelum OAuth 2.0 ada, jika sebuah aplikasi cetak foto ingin mengambil fotomu dari Google Photos, aplikasi itu akan memintamu mengetikkan **email dan password Google-mu** langsung di situs mereka! Itu sangat berbahaya karena:
1. Aplikasi tersebut jadi tahu password asli akun Google-mu.
2. Mereka mendapat akses penuh (bisa baca Gmail, hapus Google Drive, dll), bukan cuma foto.
3. Untuk mencabut aksesnya, kamu terpaksa mengganti password Google-mu.

**OAuth 2.0 bekerja seperti Kartu Kunci Valet / Kartu Kamar Hotel:**
- Kamu datang ke resepsionis hotel (**Authorization Server**, misal Google), menunjukkan KTP-mu (login langsung di halaman resmi Google).
- Resepsionis memberimu **kartu akses terbatas (Access Token)** yang **hanya bisa membuka kamar 405 dan kolam renang (Scopes)** sampai jam 12 siang besok.
- Kartu tersebut tidak punya akses ke brankas hotel, dan bisa langsung dimatikan resepsionis kapan saja tanpa kamu harus ganti KTP!

## 2. Perbedaan OAuth 2.0 vs OpenID Connect (OIDC) vs JWT

Ini konsep paling krusial yang wajib dipahami pemula agar tidak salah kaprah:

| Standar | Fokus Utama | Analogi | Output Utama |
|---|---|---|---|
| **OAuth 2.0** | **Authorization** (Izin Akses) | Kartu kamar hotel: *"Boleh masuk kamar 405"* | **Access Token** (untuk memanggil API seperti Google Calendar / GitHub Repos) |
| **OpenID Connect (OIDC)** | **Authentication** (Identitas Login) | KTP / Paspor yang diletakkan di atas OAuth 2.0 | **ID Token** (selalu berbentuk **JWT** berisi `sub`, `email`, `email_verified`, `name`) |
| **JWT (RFC 7519)** | **Format Token** | Amplop berstempel anti-palsu | Format string `Header.Payload.Signature` yang dipakai oleh OIDC ID Token & sesi API |

Singkatnya:
- **OAuth 2.0** menjawab: *"Apa yang boleh dilakukan aplikasi ini atas namamu?"*
- **OIDC** (lapisan di atas OAuth 2.0 dengan scope `openid`) menjawab: *"Siapa kamu sebenarnya?"*

## 3. Mengenal 4 Roles Resmi di OAuth 2.0

Di spesifikasi RFC 6749, ada 4 aktor utama. Mari kita petakan langsung ke aplikasi Golang yang akan kita bangun:

```mermaid
flowchart LR
    RO["1. Resource Owner (User / Kamu)"] -->|"Klik Login with Google"| CL["2. Client (Aplikasi Backend Golang Kita)"]
    CL -->|"Redirect ke halaman consent"| AS["3. Authorization Server (accounts.google.com)"]
    RO -->|"Login & klik Allow"| AS
    AS -->|"Authorization Code -> Access Token + ID Token"| CL
    CL -->|"Panggil API pakai Access Token"| RS["4. Resource Server (Google UserInfo / Drive API)"]
```

1. **Resource Owner (Pemilik Data):** User manusia yang memiliki akun Google/GitHub.
2. **Client (Aplikasi Kita):** Backend Golang yang kita tulis. Client memiliki `client_id` (publik) dan `client_secret` (rahasia, khusus Confidential Client di backend).
3. **Authorization Server:** Server identitas seperti `accounts.google.com`, `github.com/login/oauth`, Auth0, atau Keycloak yang memverifikasi user dan menerbitkan token.
4. **Resource Server:** Server API yang menyimpan data user (misal `www.googleapis.com` atau `api.github.com`) yang menerima Access Token.

## 4. Istilah Penting yang Akan Sering Kita Pakai di Golang

| Istilah | Arti Sederhana | Contoh |
|---|---|---|
| **Client ID** | Identitas publik aplikasi kita di Google/GitHub | `123456-abc.apps.googleusercontent.com` |
| **Client Secret** | Password rahasia backend kita (JANGAN ditaruh di frontend/mobile!) | `GOCSPX-xxxxxxxx` |
| **Redirect URI (Callback URL)** | Alamat di backend Golang kita tempat Google memulangkan user beserta `code` | `http://localhost:8080/auth/google/callback` |
| **Scopes** | Daftar izin spesifik yang diminta | `openid email profile` |
| **Confidential vs Public Client** | **Confidential** = backend server (bisa simpan `client_secret`). **Public** = SPA/Mobile app (tidak bisa simpan secret, wajib PKCE!) | Backend Golang = Confidential Client |

## 5. Kapan Harus Pakai OAuth Flow yang Mana? (OAuth 2.1 Modern)

Di era **OAuth 2.1**, alur lama seperti *Implicit Flow* dan *Resource Owner Password Credentials (ROPC)* sudah **dilarang (deprecated)** karena tidak aman. Saat ini hanya ada **2 flow utama** yang perlu kamu kuasai:

1. **Authorization Code Flow + PKCE:** Untuk semua aplikasi yang melibatkan login user (Web Backend Go, SPA Vue/React, Mobile Flutter/Android/iOS). Kita bahas tuntas di Part 2 sampai Part 5!
2. **Client Credentials Flow:** Untuk komunikasi **Machine-to-Machine (M2M)** antar-microservice tanpa user manusia (misal Billing Service memanggil Email Service). Kita praktekkan di Part 6!

## 6. Referensi Dokumentasi Resmi

- [RFC 6749 - The OAuth 2.0 Authorization Framework](https://datatracker.ietf.org/doc/html/rfc6749)
- [OpenID Connect Core 1.0 Specification](https://openid.net/specs/openid-connect-core-1_0.html)
- [OAuth 2.1 Draft Specification (Modern Best Practices)](https://oauth.net/2.1/)

---

## Tantangan Mini

### Tantangan 1: OAuth 2.0 vs OIDC
Sebuah startup ingin menambahkan fitur **"Login with Google"** agar user baru bisa langsung punya akun di aplikasi mereka (butuh ID unik permanen user dan status verifikasi email). Apakah mereka cukup memakai OAuth 2.0 biasa, atau butuh OpenID Connect (OIDC)? Jelaskan alasannya!

<details>
<summary>Lihat solusi</summary>

Mereka butuh **OpenID Connect (OIDC)** di atas OAuth 2.0 (dengan menyertakan scope `openid email profile`). OAuth 2.0 murni hanya memberikan Access Token untuk mengakses API, tidak menstandarkan format identitas login. OIDC memberikan **ID Token (JWT)** bertanda tangan kriptografi dari Google yang memuat `sub` (ID unik permanen yang tidak pernah berubah walau user ganti email) serta `email_verified`.

</details>

### Tantangan 2: Confidential vs Public Client
Mengapa aplikasi **React/Vue SPA** atau **Flutter Mobile** tidak boleh menyimpan `client_secret` Google OAuth di dalam kode aplikasinya?

<details>
<summary>Lihat solusi</summary>

Karena kode JavaScript SPA dikirim langsung ke browser (siapa pun bisa membukanya di DevTools / bundle JS) dan file APK/IPA mobile bisa di-decompile dalam hitungan detik. Artinya `client_secret` langsung bocor ke publik! Solusinya: gunakan backend server (seperti Golang BFF) sebagai Confidential Client, atau gunakan **Authorization Code Flow + PKCE** tanpa `client_secret` untuk Public Client.

</details>

---

**Lanjut ke bagian berikutnya:** [Bagian 2 - Membedah Authorization Code Flow + PKCE (`S256`) & Proteksi CSRF (`state`) Step-by-Step](/blog/oauth-go-02-authorization-code-flow-pkce-state)
