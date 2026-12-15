---
title: "Pengenalan Casbin dari Nol: AuthN vs AuthZ, PERM Metamodel, & Arsitektur Enforcer"
---

# Pengenalan Casbin dari Nol: AuthN vs AuthZ, PERM Metamodel, & Arsitektur Enforcer

Di awal membangun aplikasi, mengecek hak akses dengan `if user.Role == "admin"` memang terasa cepat. Namun begitu aplikasi berkembang menjadi multi-tenant, punya puluhan fitur, custom role yang bisa diubah admin lewat dashboard tanpa deploy ulang, hingga aturan pengecualian (*deny override*), kode `if/else` yang tersebar di puluhan handler berubah menjadi mimpi buruk keamanan!

Di seri **8 bagian step-by-step** ini, kita akan menguasai **[Casbin](https://casbin.org/)** dari dasar konsep, praktek interaktif di **Casbin Online Editor (`editor.casbin.org`)**, membedah **semua jenis model hak akses** (ACL, RBAC, Multi-Tenant Domains, ABAC, RESTful, Deny-Override), hingga membangun **proyek nyata step-by-step** dengan **Go Clean Architecture (Gin + GORM + Viper + PostgreSQL + Docker)**!

## 1. Authentication (AuthN) vs Authorization (AuthZ)

Jangan pernah mencampuradukkan dua hal ini:
- **Authentication (AuthN) - *"Siapa kamu?"*:** Memverifikasi identitas user (Login email/password, JWT, OAuth 2.0, Google SSO). Ini **BUKAN** tugas Casbin!
- **Authorization (AuthZ) - *"Apa yang boleh kamu lakukan?"*:** Memutuskan apakah user yang sudah login (`alice`) boleh melakukan aksi (`DELETE`) pada resource tertentu (`/api/v1/projects/42`) di organisasi tertentu (`tenant_a`). **Inilah tugas utama Casbin!**

## 2. Apa Itu Casbin & Bagaimana Cara Kerjanya?

**Casbin** adalah library *open-source authorization* super cepat (tersedia untuk Go, Node.js, Java, Python, .NET, PHP, Rust) yang memisahkan **Aturan Model (`.conf`)** dari **Data Policy (CSV / Database PostgreSQL)** sehingga kamu bisa mengubah seluruh sistem hak akses dari ACL ke RBAC Multi-Tenant tanpa menulis ulang kode bisnis!

```mermaid
flowchart LR
    REQ["1. Request Masuk: Enforce(sub, obj, act)"] --> ENF["2. Casbin Enforcer (Evaluasi PERM)"]
    MODEL["Model File (model.conf): Rumus P-E-R-M"] --> ENF
    DB[("3. Adapter (PostgreSQL casbin_rule)")] <--> ENF
    WATCH["4. Watcher (Redis Pub/Sub Sync Multi-Pod)"] -.-> ENF
    ENF --> RES{"Hasil: true (Allow) / false (Deny)"}
```

Tiga komponen inti Casbin:
1. **Enforcer:** Mesin utama di memori yang mengevaluasi `e.Enforce(sub, obj, act)` dalam hitungan mikrodetik.
2. **Adapter:** Jembatan penyimpanan data policy (bisa file `.csv` untuk belajar, atau tabel `casbin_rule` di PostgreSQL memakai **`gorm-adapter/v3`** di produksi!).
3. **Watcher (Opsional Multi-Server):** Menjaga policy di memori tetap sinkron saat aplikasi berjalan di banyak pod/kontainer (misal via Redis).

## 3. Membedah PERM Metamodel (Jantung Casbin!)

Seluruh kecanggihan Casbin bertumpu pada satu konsep sederhana bernama **PERM** (**P**olicy, **E**ffect, **R**equest, **M**atchers) yang ditulis di file `model.conf`:

```ini
# 1. R (Request): Bentuk pertanyaan yang kita kirim ke e.Enforce(...)
[request_definition]
r = sub, obj, act

# 2. P (Policy): Bentuk baris aturan yang disimpan di DB / CSV
[policy_definition]
p = sub, obj, act

# 3. Role (Opsional, khusus RBAC): Relasi pewarisan user -> role
[role_definition]
g = _, _

# 4. E (Effect): Bagaimana menggabungkan hasil jika banyak baris policy cocok?
[policy_effect]
e = some(where (p.eft == allow))

# 5. M (Matchers): Rumus logika pencocokan antara Request (r) dan Policy (p)
[matchers]
m = g(r.sub, p.sub) && r.obj == p.obj && r.act == p.act
```

Mari baca 5 blok tersebut dengan bahasa manusia biasa:
- **`r = sub, obj, act`**: Kita bertanya: *"Apakah subjek (`sub`) boleh melakukan aksi (`act`) pada objek (`obj`)?"*
- **`p = sub, obj, act`**: Di database kita simpan daftar izin: `p, admin, /api/v1/orders, DELETE`.
- **`g = _, _`**: Di database kita simpan penugasan role: `g, alice, admin` (artinya `alice` mewarisi semua izin `admin`).
- **`e = some(where (p.eft == allow))`**: Jika ada **minimal 1** baris policy yang cocok dan bernilai `allow`, maka akses **DIIZINKAN** (default Casbin adalah *deny by default* jika tidak ada yang cocok!).
- **`m = g(r.sub, p.sub) && r.obj == p.obj && r.act == p.act`**: Cocokkan apakah `r.sub` punya role `p.sub`, objeknya sama, dan aksinya sama!

## 4. Kapan Harus Pakai Casbin vs Cukup `if role == "admin"`?

| Kondisi Aplikasi | Cukup `if/else` | Gunakan **Casbin** |
|---|---|---|
| Hanya 2 role statis (`admin` & `user`) tidak pernah berubah | Ya | Opsional (overkill) |
| Punya **Multi-Tenant / Workspace** (1 user beda role di tiap organisasi) | Cepat berantakan | **Sangat disarankan!** |
| Admin bisa membuat **Custom Role & Matrix Permission** dari dashboard UI | Sulit & rawan bug | **Sangat disarankan!** |
| Butuh **URL Pattern RESTful** (`/api/v1/projects/:id`) + **Deny Override** | Sangat rentan celah | **Sangat disarankan!** |

## 5. Referensi Dokumentasi Resmi

- [Casbin Official Documentation - How It Works (PERM Metamodel)](https://casbin.org/docs/how-it-works)
- [Casbin Go SDK Repository (`github.com/casbin/casbin`)](https://github.com/casbin/casbin)

---

## Tantangan Mini

### Tantangan 1: Apa Arti `Default Deny` pada `[policy_effect]`?
Jika tabel `casbin_rule` masih 100% kosong dan aplikasi memanggil `e.Enforce("alice", "/api/v1/orders", "GET")` dengan effect `e = some(where (p.eft == allow))`, apakah hasilnya `true` atau `false`? Mengapa sifat ini krusial untuk keamanan?

<details>
<summary>Lihat solusi</summary>

Hasilnya **`false` (Deny)**! Karena tidak ada satu pun policy `allow` yang cocok, `some(where (p.eft == allow))` bernilai `false`. Prinsip **Default Deny (Fail-Closed)** ini sangat krusial agar saat developer menambah endpoint baru lalu lupa mendaftarkan policy-nya, endpoint tersebut otomatis terkunci alih-alih terbuka lebar untuk publik!

</details>

### Tantangan 2: Mengapa Password & Verifikasi JWT Tidak Ditaruh di Dalam Casbin?
Seorang pemula mencoba menyimpan password hash user di kolom `v3` tabel `casbin_rule` untuk sekalian melakukan login lewat Casbin. Mengapa ini salah?

<details>
<summary>Lihat solusi</summary>

Casbin khusus dirancang untuk **Authorization (AuthZ)** dan menyimpan seluruh `casbin_rule` ke memori RAM agar `Enforce()` super cepat. Menyimpan data kredensial/login (**Authentication / AuthN**) di `casbin_rule` melanggar pemisahan tanggung jawab (*separation of concerns*) dan berbahaya karena mencampur rahasia autentikasi ke dalam cache policy. Selalu jalankan middleware AuthN (JWT/Session) lebih dulu untuk mendapatkan `user_id`, baru serahkan ke middleware Casbin!

</details>

---

**Bagian berikutnya:** [Bagian 2 - Panduan Lengkap Casbin Online Editor (`editor.casbin.org`) & Simulasi Live](/blog/casbin-dasar-02-panduan-casbin-editor-simulasi-live)
