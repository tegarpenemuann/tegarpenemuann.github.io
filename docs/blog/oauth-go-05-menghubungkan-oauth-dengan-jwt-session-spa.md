---
title: "Menghubungkan OAuth Callback ke Sesi Aplikasi Sendiri (JWT HttpOnly Cookie untuk SPA Vue/React + Mobile Deep Link)"
---

# Menghubungkan OAuth Callback ke Sesi Aplikasi Sendiri (JWT `HttpOnly` Cookie untuk SPA Vue/React + Mobile Deep Link)

Ini adalah bagian **yang paling sering dicari developer fullstack** sekaligus penghubung langsung antara seri **[Belajar JWT dengan Golang](/blog/jwt-go-01-pengenalan-struktur-jwt-session)** dan seri **OAuth 2.0** ini!

Pertanyaan besarnya: *"Setelah Google/GitHub mengembalikan profil user di `/auth/google/callback`, bagaimana cara frontend Vue/React SPA saya (`http://localhost:5173`) tahu bahwa user sudah login secara aman?"*

## 1. Anti-Pattern yang WAJIB Dihindari!

Banyak tutorial lama di internet melakukan ini di akhir callback OAuth:

```go
// JANGAN PERNAH LAKUKAN INI! SANGAT BERBAHAYA!
http.Redirect(w, r, "http://localhost:5173/auth-success?token="+accessJWT, http.StatusFound)
```

Lalu frontend membacanya dari `window.location.search` dan menyimpannya ke `localStorage`! **Kenapa ini sangat berbahaya?**
1. Token JWT langsung tercatat permanen di **Browser History**, log proxy, dan bocor lewat header `Referer`.
2. Token yang disimpan di `localStorage` bisa langsung dicuri oleh skrip **XSS** apa pun (`localStorage.getItem("token")`).

## 2. Arsitektur Produksi: BFF Pattern + JWT `HttpOnly` Cookie (Web SPA)

Pola terbaik untuk aplikasi web modern (Vue / React / Next.js + Golang API) adalah **Backend-for-Frontend (BFF) + `HttpOnly` Cookie**:

```mermaid
sequenceDiagram
    participant SPA as Frontend SPA (localhost:5173)
    participant Go as Backend Golang (localhost:8080)
    participant IdP as Google OIDC

    SPA->>Go: 1. window.location.href = "http://localhost:8080/auth/google/login"
    Go-->>SPA: 2. Redirect ke Google (+ state & PKCE di HttpOnly Cookie)
    SPA->>IdP: 3. User login & klik Allow di Google
    IdP-->>Go: 4. Redirect ke /auth/google/callback?code=...&state=...
    Go->>IdP: 5. Exchange code -> Verifikasi ID Token -> Upsert User di DB
    Note over Go: Cetak Access JWT (15m) & Refresh Token (7d) MILIK KITA SENDIRI!
    Go-->>SPA: 6. Set-Cookie: access_token & refresh_token (HttpOnly; SameSite=Lax)<br/>+ 302 Redirect BERSIH ke http://localhost:5173/dashboard (TANPA token di URL!)
    SPA->>Go: 7. fetch("http://localhost:8080/api/me", { credentials: "include" })
    Go-->>SPA: 8. 200 OK { id, email, name, role }
```

> **Perhatikan poin penting ini:** Kita **TIDAK** memakai Access Token Google sebagai token sesi API aplikasi kita! Access Token Google hanya dipakai di backend untuk memanggil Google API. Untuk sesi aplikasi kita sendiri, backend Golang mencetak **Access JWT + Refresh Token milik kita sendiri** (persis seperti yang kita bangun di [Seri JWT Part 4](/blog/jwt-go-04-refresh-token-rotation-logout))!

## 3. Step-by-Step Implementasi di Backend Golang

### A. CORS Middleware yang Benar untuk `HttpOnly` Cookie

Saat Frontend SPA (`http://localhost:5173`) memanggil API Golang (`http://localhost:8080`) dengan `credentials: "include"`, browser **menolak** `Access-Control-Allow-Origin: *`. Kamu WAJIB menuliskan origin spesifik!

```go
func CORSMiddleware(allowedOrigin string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Access-Control-Allow-Origin", allowedOrigin)
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")

			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
```

### B. Callback OAuth yang Mencetak JWT `HttpOnly` Cookie + Clean Redirect

```go
func (a *App) finishOAuthLogin(w http.ResponseWriter, r *http.Request, user LocalUser) {
	// 1. Cetak Access JWT singkat (15 menit) milik aplikasi kita sendiri
	accessJWT, err := a.jwtManager.Sign(user.ID, user.Email, user.Role)
	if err != nil {
		http.Error(w, "gagal mencetak access token", http.StatusInternalServerError)
		return
	}

	// 2. Cetak Refresh Token (7 hari) + simpan SHA-256 hash di DB (Rotation)
	refreshRaw, err := a.refreshStore.Issue(user.ID, user.Email, user.Role, 7*24*time.Hour)
	if err != nil {
		http.Error(w, "gagal mencetak refresh token", http.StatusInternalServerError)
		return
	}

	// 3. Simpan keduanya di HttpOnly Cookie (aman dari XSS, tidak pernah lewat URL!)
	http.SetCookie(w, &http.Cookie{
		Name:     "access_token",
		Value:    accessJWT,
		Path:     "/",
		HttpOnly: true,
		Secure:   a.isProd,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   15 * 60,
	})
	http.SetCookie(w, &http.Cookie{
		Name:     "refresh_token",
		Value:    refreshRaw,
		Path:     "/auth",
		HttpOnly: true,
		Secure:   a.isProd,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   7 * 24 * 3600,
	})

	// 4. Redirect BERSIH ke frontend SPA (nol token di query string!)
	http.Redirect(w, r, a.frontendURL+"/dashboard", http.StatusFound)
}
```

### C. Kode Frontend SPA (Vue / React) Super Bersih!

Di sisi Frontend (Vue 3 / React / TypeScript), tombol login cukup memakai tag `<a>` biasa (bukan `fetch`/XHR, karena OAuth butuh navigasi browser penuh ke Google!):

```html
<!-- Tombol Login di Frontend SPA -->
<a href="http://localhost:8080/auth/google/login">
  Login with Google
</a>
```

Lalu saat halaman `/dashboard` dimuat, frontend cukup memanggil `GET /api/me` dengan `credentials: "include"` (atau `withCredentials: true` di Axios):

```ts
// Berfungsi di Vue 3, React, Svelte, maupun Vanilla TypeScript
export async function fetchCurrentUser() {
  const res = await fetch("http://localhost:8080/api/me", {
    method: "GET",
    credentials: "include", // Browser otomatis mengirim HttpOnly Cookie!
  });

  if (res.status === 401) {
    // Coba rotasi token via /auth/refresh sebelum melempar user ke /login
    const refreshed = await fetch("http://localhost:8080/auth/refresh", {
      method: "POST",
      credentials: "include",
    });
    if (!refreshed.ok) return null;

    const retry = await fetch("http://localhost:8080/api/me", {
      method: "GET",
      credentials: "include",
    });
    return retry.ok ? retry.json() : null;
  }

  return res.ok ? res.json() : null;
}
```

## 4. Bagaimana dengan Mobile App (Flutter / Android / iOS)?

Aplikasi Mobile tidak memakai cookie browser SPA. Standar resmi **RFC 8252 (OAuth 2.0 for Native Apps)** melarang keras memakai embedded `WebView` untuk login Google/GitHub (Google bahkan langsung memblokirnya!).

Alur resmi yang aman untuk Mobile App + Backend Golang:
1. Mobile membuka **System Browser** (`Chrome Custom Tabs` di Android / `ASWebAuthenticationSession` di iOS) memakai **PKCE** dan **Custom URI Scheme / App Links** (misal `myapp://auth/callback`).
2. Mobile mendapatkan `code` dari redirect (atau Google ID Token dari SDK resmi), lalu mengirimkannya ke endpoint backend Golang (`POST /auth/mobile/google`).
3. Backend Golang memverifikasi ke Google, lalu membalas JSON `{ "access_token": "...", "refresh_token": "..." }` yang disimpan mobile di **Keychain (iOS) / Keystore (`flutter_secure_storage` / EncryptedSharedPreferences di Android)** dan dikirim lewat header `Authorization: Bearer <token>`.

## 5. Referensi Dokumentasi Resmi

- [IETF Draft - OAuth 2.0 for Browser-Based Applications (BFF Pattern)](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-browser-based-apps)
- [RFC 8252 - OAuth 2.0 for Native Apps](https://datatracker.ietf.org/doc/html/rfc8252)
- [MDN Web Docs - CORS `Access-Control-Allow-Credentials`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Access-Control-Allow-Credentials)

---

## Tantangan Mini

### Tantangan 1: Kenapa Tombol Login OAuth Tidak Boleh Pakai `fetch()` / `axios.get()`?
Seorang developer frontend membuat tombol `onClick={() => axios.get("http://localhost:8080/auth/google/login")}` dan langsung terkena error **CORS blocked by Access-Control-Allow-Origin** dari `accounts.google.com`. Kenapa hal ini terjadi dan bagaimana perbaikannya?

<details>
<summary>Lihat solusi</summary>

`axios.get` mengirim XHR/AJAX di belakang layar; ketika backend membalas `302 Redirect` ke `https://accounts.google.com`, browser mencoba men-fetch halaman login Google via AJAX lintas-origin, yang jelas diblokir CORS oleh Google (lagipula halaman consent Google memang harus tampil langsung di jendela browser user). Perbaikannya: gunakan navigasi browser penuh lewat `<a href="http://localhost:8080/auth/google/login">` atau `window.location.href = "http://localhost:8080/auth/google/login"`.

</details>

### Tantangan 2: Deployment Produksi Beda Subdomain (`app.domain.com` & `api.domain.com`)
Di lokal, frontend di `localhost:5173` dan API di `localhost:8080` dianggap **same-site** sehingga `SameSite=Lax` bekerja mulus. Bagaimana jika di produksi frontend di `https://app.tokoku.com` dan API di `https://api.tokoku.com`?

<details>
<summary>Lihat solusi</summary>

Karena keduanya berbagi registrable domain yang sama (`tokoku.com`), keduanya tetap **same-site**! Jadi `SameSite: http.SameSiteLaxMode` + `Secure: true` tetap bekerja dengan sempurna (lebih aman dari `SameSite=None`). Namun jika frontend dan backend berada di domain yang benar-benar berbeda (misal `tokoku.vercel.app` dan `api.tokoku.id`), barulah browser menganggapnya cross-site dan kamu perlu menyajikannya di balik satu reverse proxy (disarankan!) atau memakai `SameSite=None; Secure` ditambah proteksi CSRF token.

</details>

---

**Bagian sebelumnya:** [Bagian 4 - Verifikasi OIDC `ID Token`, Login with GitHub, & Account Linking](/blog/oauth-go-04-oidc-id-token-github-account-linking) | **Bagian berikutnya:** [Bagian 6 - Machine-to-Machine (`Client Credentials Flow`), Celah Keamanan OAuth, Testing Mock Provider, & Checklist Produksi](/blog/oauth-go-06-client-credentials-security-testing-produksi)
