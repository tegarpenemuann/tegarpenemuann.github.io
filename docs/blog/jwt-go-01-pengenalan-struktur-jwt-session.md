---
title: "Pengenalan JWT dari Nol: Apa Itu JWT, Bedanya dengan Session Cookie, & Anatomi Header.Payload.Signature"
---

# Pengenalan JWT dari Nol: Apa Itu JWT, Bedanya dengan Session Cookie, & Anatomi `Header.Payload.Signature`

Setiap kali kamu login ke sebuah aplikasi web atau mobile, bagaimana server tahu bahwa request berikutnya (`GET /api/todos`) benar-benar datang dari akunmu tanpa menyuruhmu memasukkan email dan password di setiap klik? Salah satu teknologi autentikasi paling populer di dunia modern adalah **JWT (JSON Web Token - RFC 7519)**.

Dalam seri **6 bagian step-by-step** ini, pemula pun bisa belajar JWT dari nol sampai mampu membangun sistem autentikasi siap produksi dengan **Golang (`golang-jwt/jwt/v5`)**: mulai dari anatomi token, sign & verify, Login `bcrypt` + `HttpOnly` Cookie, **Refresh Token Rotation + Reuse Detection**, Asymmetric **`RS256` + `JWKS`**, hingga audit celah keamanan dan unit testing!

## 1. Analogi Pemula: Stateful Session vs Stateless JWT

Bayangkan kamu masuk ke sebuah festival musik:

- **Stateful Session (Session ID di Database/Redis)**:
  Petugas memberimu nomor tiket `SID-98231`, lalu mencatat namamu di buku tamu di pintu masuk. Setiap kali kamu mau masuk panggung VIP, petugas harus **membuka buku tamu (query DB/Redis)** untuk mengecek siapa pemilik `SID-98231`.
- **Stateless JWT (Gelang Berstempel Kriptografi)**:
  Petugas memberimu gelang bertuliskan `Nama: Alya, Role: VIP, Berlaku sampai: 22:00` yang disegel dengan **stempel rahasia anti-palsu (Signature)**. Di setiap pintu panggung, petugas cukup **mengecek keaslian stempelnya secara matematis** tanpa perlu membuka buku tamu database!

| Aspek | Stateful Session | Stateless JWT |
|---|---|---|
| Data sesi disimpan di | Server (Redis / PostgreSQL) | Di dalam token itu sendiri (signed) |
| Kecepatan verifikasi | Butuh 1 lookup Redis/DB | **Instan di CPU** (verifikasi signature) |
| Logout / Revoke instan | **Sangat mudah** (hapus key di Redis) | Butuh Access Token pendek + Refresh Token DB! |
| Skala banyak microservice | Semua service harus akses Redis bersama | Service cukup verifikasi Public Key (**JWKS**) |

## 2. Membedah 3 Bagian JWT (`Header.Payload.Signature`)

Sebuah string JWT selalu terdiri dari **3 potongan Base64Url yang dipisahkan oleh 2 titik (`.`)**:

```text
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3ItMDEiLCJyb2xlIjoibWVtYmVyIiwiZXhwIjoxNzY1NDMzMDAwfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c
|_____________ HEADER ______________| |________________________ PAYLOAD ________________________| |_______________ SIGNATURE ________________|
```

### Bagian 1: Header (Metadata Algoritma)
Setelah di-decode dari Base64Url:
```json
{
  "alg": "HS256",
  "typ": "JWT"
}
```
Menjelaskan tipe token (`JWT`) dan algoritma penandatanganan (`HS256`, `RS256`, atau `EdDSA`).

### Bagian 2: Payload (Claims / Informasi Pengguna)
```json
{
  "sub": "usr-01",
  "role": "member",
  "iss": "todo-auth-service",
  "iat": 1765432100,
  "exp": 1765433000
}
```
Standard Registered Claims (RFC 7519):
- `sub` (*Subject*): ID unik pemilik token (misal User ID).
- `iss` (*Issuer*): nama layanan penerbit token.
- `aud` (*Audience*): target aplikasi/API yang berhak menerima token.
- `iat` (*Issued At*): waktu token diterbitkan (Unix timestamp).
- `exp` (*Expiration Time*): waktu kadaluwarsa token (**WAJIB ADA!**).

> **PERINGATAN TERPENTING UNTUK PEMULA**: **Base64Url BUKAN Enkripsi!** Siapa saja di dunia bisa langsung membaca isi Header & Payload dengan 1 klik (misal di `jwt.io`). **JANGAN PERNAH menaruh password, nomor kartu kredit, atau rahasia sensitif di dalam Payload JWT!**

### Bagian 3: Signature (Segel Anti-Manipulasi!)
Dibuat dengan meng-hash gabungan Header + Payload memakai kunci rahasia server:

```text
Signature = HMAC_SHA256( base64Url(Header) + "." + base64Url(Payload), SECRET_KEY )
```

Jika seseorang mencoba mengubah `"role": "member"` menjadi `"role": "admin"` di Payload tanpa memiliki `SECRET_KEY`, maka Signature yang dihitung ulang oleh server **tidak akan pernah cocok**, dan server langsung menolak token tersebut (`401 Unauthorized`)!

## 3. Memilih Algoritma: `HS256` vs `RS256`

- **`HS256` (Symmetric HMAC-SHA256)**: memakai **1 kunci rahasia yang sama** untuk menandatangani dan memverifikasi. Cocok untuk aplikasi monolitik atau single backend Go.
- **`RS256` / `EdDSA` (Asymmetric Public/Private Key)**: Auth Service menandatangani dengan **Private Key**, sementara microservice lain memverifikasi hanya dengan **Public Key** (tidak bisa membuat token palsu!). Wajib untuk arsitektur multi-microservice!

## Referensi Dokumentasi Resmi

- [RFC 7519: JSON Web Token (JWT) Specification](https://datatracker.ietf.org/doc/html/rfc7519)
- [jwt.io: Interactive JWT Debugger & Introduction](https://jwt.io/introduction)

## Challenge

### Challenge 1: Kenapa Mengubah `"role": "member"` Menjadi `"role": "admin"` di `jwt.io` Tidak Bisa Menembus Server?

Karena Payload JWT cuma di-encode Base64Url dan mudah diedit siapa saja, apa yang mencegah penyerang memalsukan role dirinya menjadi `admin`?

<details>
<summary>Lihat solusi</summary>

Server selalu menghitung ulang **Signature** dari `Header + "." + Payload` yang masuk menggunakan `SECRET_KEY` (atau memverifikasinya memakai Public Key `RS256`). Mengubah 1 huruf saja di Payload langsung membuat Signature tidak cocok, sehingga fungsi verifikasi di Go langsung mengembalikan error `signature is invalid`!

</details>

### Challenge 2: Sebutkan 2 Data yang BOLEH dan 2 Data yang DILARANG Dimasukkan ke Payload JWT!

Berikan contoh konkretnya untuk aplikasi web nyata.

<details>
<summary>Lihat solusi</summary>

- **BOLEH**: `sub` (User ID non-rahasia seperti UUID), `role` (`"member"` / `"admin"`), `exp` (waktu kadaluwarsa), `iss` (issuer).
- **DILARANG**: `password` (bahkan hash password!), NIK / nomor kartu kredit / API secret, atau data array raksasa (karena JWT dikirim di setiap HTTP request sehingga payload besar memperlambat bandwidth dan bisa melewati batas 4 KB ukuran Cookie!).

</details>

## Ringkasan

- JWT terdiri dari **`Header.Payload.Signature`** (Base64Url, **bukan enkripsi!**).
- Signature kriptografi menjamin isi Payload tidak bisa diubah oleh siapa pun tanpa kunci rahasia server.
- Gunakan `HS256` untuk single backend dan `RS256`/`EdDSA` untuk arsitektur microservice.

Lanjut ke [Step-by-Step Membuat & Memverifikasi JWT Pertama di Golang (`golang-jwt/jwt/v5`)](/blog/jwt-go-02-setup-golang-sign-verify-token).
