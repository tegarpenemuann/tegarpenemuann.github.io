---
title: "Peta Lengkap Semua Macam Model di Casbin: ACL, RBAC, Multi-Tenant Domains, ABAC, RESTful, Deny-Override, & Hybrid"
---

# Peta Lengkap Semua Macam Model di Casbin: ACL, RBAC, Multi-Tenant Domains, ABAC, RESTful, Deny-Override, & Hybrid

Salah satu pertanyaan paling sering muncul dari pemula adalah: **"Ada berapa macam model hak akses di Casbin, dan kapan harus pakai yang mana?"**

Di Casbin, karena semuanya dibangun di atas **PERM Metamodel**, ada **7 keluarga model utama** (beserta variasinya) yang bisa langsung kamu pilih atau gabungkan! Mari kita bedah satu per satu lengkap dengan file `model.conf` siap copy ke [editor.casbin.org](https://editor.casbin.org/)!

## 1. Peta Ringkas 7 Keluarga Model Hak Akses di Casbin

| # | Model Casbin | Inti Cara Kerja | Cocok Untuk |
|---|---|---|---|
| **1** | **ACL** (Basic / Superuser) | Langsung tempel izin ke tiap user (`alice -> data1 -> read`) | Sistem kecil, file sharing sederhana, daftar izin langsung |
| **2** | **RBAC** (Basic / Hierarchical / Resource Roles) | User masuk ke **Role** (`g`), izin menempel ke Role | Mayoritas web app internal & dashboard admin |
| **3** | **RBAC with Domains (Multi-Tenant)** | Role & izin terisolasi per **Tenant/Workspace** (`dom`) | Aplikasi SaaS B2B (Slack, Notion, ERP multi-cabang) |
| **4** | **ABAC** (Attribute-Based) | Evaluasi atribut dinamis milik User/Objek/Waktu (`r.obj.Owner == r.sub.ID`) | Kepemilikan data (*owner-only*), aturan jam kerja, limit nominal approval |
| **5** | **RESTful** (`keyMatch2` + HTTP Method) | Pencocokan route URL dinamis `/api/v1/orders/:id` + `GET`/`POST` | REST API Backend (Gin, Echo, Fiber, Express, Spring) |
| **6** | **Deny-Override & Priority** | Menambah kolom `eft` (`allow`/`deny`) di mana **`deny` menang mutlak** | Blokir akses user nakal/khusus meski role-nya punya izin |
| **7** | **Hybrid (RBAC + Domains + RESTful + Deny + Root)** | Gabungan semua keunggulan di atas dalam 1 `model.conf`! | Aplikasi produksi enterprise & SaaS modern! |

---

## 2. Bedah Detail & Contoh `model.conf` Tiap Model

### Model 1: ACL (Access Control List) & ACL with Superuser
Tidak ada konsep Role (`[role_definition]` kosong). Setiap baris policy langsung menyebut nama user:

```ini
[request_definition]
r = sub, obj, act

[policy_definition]
p = sub, obj, act

[policy_effect]
e = some(where (p.eft == allow))

[matchers]
# Versi Basic: m = r.sub == p.sub && r.obj == p.obj && r.act == p.act
# Versi Superuser (root boleh segalanya!):
m = (r.sub == p.sub && r.obj == p.obj && r.act == p.act) || r.sub == "root"
```

*Variasi lain di dokumentasi Casbin:* **ACL without users** (hanya `obj, act`) dan **ACL without resources** (hanya `sub, act`).

### Model 2: RBAC (Basic, Hierarchical, & Resource Roles)
Memperkenalkan **`[role_definition]`** (`g = _, _`). Jika ingin mengelompokkan resource juga (misal `data1` & `data2` masuk grup `finance_docs`), tambahkan **`g2 = _, _`**!

```ini
[request_definition]
r = sub, obj, act

[policy_definition]
p = sub, obj, act

[role_definition]
g = _, _
g2 = _, _

[policy_effect]
e = some(where (p.eft == allow))

[matchers]
m = g(r.sub, p.sub) && g2(r.obj, p.obj) && r.act == p.act
```

*Contoh Policy:* `g, alice, staff` + `g2, invoice_01, finance_docs` + `p, staff, finance_docs, read` -> `alice` otomatis bisa baca `invoice_01`!

### Model 3: RBAC with Domains (Multi-Tenant SaaS)
Setiap Request, Policy, dan Grouping wajib menyertakan parameter **`dom`** (Tenant / Organisasi / Cabang):

```ini
[request_definition]
r = sub, dom, obj, act

[policy_definition]
p = sub, dom, obj, act

[role_definition]
g = _, _, _

[policy_effect]
e = some(where (p.eft == allow))

[matchers]
m = g(r.sub, p.sub, r.dom) && r.dom == p.dom && r.obj == p.obj && r.act == p.act
```

Dengan model ini, `alice` bisa menjadi `admin` di `tenant_a` (`g, alice, admin, tenant_a`) sekaligus hanya `viewer` di `tenant_b` (`g, alice, viewer, tenant_b`) tanpa pernah bocor lintas tenant!

### Model 4: ABAC (Attribute-Based Access Control) & ABAC with Policy Rule (`eval`)
Di ABAC, `r.sub` atau `r.obj` berupa **struct Go** (bukan string biasa!), sehingga matcher bisa memeriksa properti objek secara langsung:

```ini
[request_definition]
r = sub, obj, act

[policy_definition]
p = sub_rule, obj, act

[policy_effect]
e = some(where (p.eft == allow))

[matchers]
# Contoh 1 (Owner check): m = r.sub == r.obj.Owner
# Contoh 2 (Dynamic policy rule dengan eval):
m = eval(p.sub_rule) && r.obj == p.obj && r.act == p.act
```

Dengan `eval(p.sub_rule)`, kamu bisa menyimpan aturan bisnis langsung di database seperti:
`p, r.sub.Department == "Finance" && r.sub.Level >= 3, /api/v1/disbursements, APPROVE`!

### Model 5: RESTful Model (`keyMatch2` & `regexMatch`)
Dirancang khusus untuk melindungi REST API agar kita tidak perlu mendaftarkan `/orders/1`, `/orders/2`, `/orders/3` satu per satu:

```ini
[request_definition]
r = sub, obj, act

[policy_definition]
p = sub, obj, act

[policy_effect]
e = some(where (p.eft == allow))

[matchers]
m = r.sub == p.sub && keyMatch2(r.obj, p.obj) && regexMatch(r.act, p.act)
```

### Model 6: Deny-Override & Priority Model
Secara default, Casbin hanya punya efek `allow`. Bagaimana jika `alice` punya role `editor` (boleh `DELETE`), tetapi khusus bulan ini kamu ingin **memblokir** `alice` menghapus dokumen tanpa mencopot role `editor`-nya?

Tambahkan kolom **`eft`** di `[policy_definition]` lalu ubah `[policy_effect]` menjadi **Deny-Override**:

```ini
[request_definition]
r = sub, obj, act

[policy_definition]
p = sub, obj, act, eft

[role_definition]
g = _, _

[policy_effect]
# Boleh JIKA ada minimal 1 allow DAN TIDAK ADA 1 pun deny!
e = some(where (p.eft == allow)) && !some(where (p.eft == deny))

[matchers]
m = g(r.sub, p.sub) && r.obj == p.obj && r.act == p.act
```

*Policy:*
```csv
p, editor, /api/v1/docs, DELETE, allow
p, alice, /api/v1/docs, DELETE, deny
g, alice, editor
```
Hasil `Enforce("alice", "/api/v1/docs", "DELETE")` -> **`false`** (aturan `deny` mengalahkan `allow`!).

### Model 7: Model Produksi Hybrid (Yang Akan Kita Pakai di Proyek Bagian 4-7!)
Kita menggabungkan **RBAC + Multi-Tenant Domains + RESTful (`keyMatch2`) + Deny-Override + Superadmin** dalam satu `casbin_model.conf` yang elegan:

```ini
[request_definition]
r = sub, dom, obj, act

[policy_definition]
p = sub, dom, obj, act, eft

[role_definition]
g = _, _, _

[policy_effect]
e = some(where (p.eft == allow)) && !some(where (p.eft == deny))

[matchers]
m = (g(r.sub, p.sub, r.dom) && (r.dom == p.dom || p.dom == "*") && keyMatch2(r.obj, p.obj) && (r.act == p.act || p.act == "*")) || r.sub == "superadmin"
```

## 3. Referensi Dokumentasi Resmi

- [Casbin Official Documentation - Supported Models Catalog](https://casbin.org/docs/supported-models)
- [Casbin Official Documentation - RBAC with Domains](https://casbin.org/docs/rbac-with-domains)
- [Casbin Official Documentation - ABAC & `eval()`](https://casbin.org/docs/abac)

---

## Tantangan Mini

### Tantangan 1: Memilih Model yang Tepat untuk Aplikasi Multi-Cabang
Sebuah aplikasi kasir & gudang memiliki 20 cabang toko (`toko_jkt`, `toko_bdg`, dst.). Kasir A boleh mengubah stok di `toko_jkt`, tetapi hanya boleh melihat stok di `toko_bdg`. Selain itu, seorang kepala cabang bisa diblokir khusus untuk aksi `DELETE` tanpa mengubah role seluruh kepala cabang lain. Model Casbin apa yang paling tepat?

<details>
<summary>Lihat solusi</summary>

Gunakan **Model Hybrid: RBAC with Domains (Multi-Tenant) + Deny-Override**!
- Setiap cabang menjadi `dom` (`toko_jkt`, `toko_bdg`), sehingga Kasir A mendapat `g, kasir_a, stock_editor, toko_jkt` dan `g, kasir_a, viewer, toko_bdg`.
- Untuk memblokir 1 kepala cabang melakukan `DELETE`, tambahkan 1 baris explicit deny: `p, kepala_b, toko_bdg, /api/v1/stocks/:id, DELETE, deny` dengan effect `some(where (p.eft == allow)) && !some(where (p.eft == deny))`.

</details>

### Tantangan 2: Kapan Harus Hati-Hati Menggunakan `eval()` pada ABAC?
Di Model 4 (ABAC), `eval(p.sub_rule)` mengeksekusi ekspresi string dari database. Risiko keamanan apa yang muncul jika user biasa diperbolehkan menginput teks bebas ke kolom `sub_rule`?

<details>
<summary>Lihat solusi</summary>

Mengizinkan input bebas dari user ke dalam `eval(p.sub_rule)` membuka celah **Expression Injection** (user bisa menulis `true || ...` untuk membypass hak akses, atau ekspresi berat yang menyebabkan DoS!). Aturan `sub_rule` hanya boleh dipilih dari daftar preset tervalidasi oleh Superadmin/Developer, tidak pernah dari input bebas user.

</details>

---

**Bagian sebelumnya:** [Bagian 2 - Panduan Lengkap Casbin Online Editor](/blog/casbin-dasar-02-panduan-casbin-editor-simulasi-live) | **Bagian berikutnya:** [Bagian 4 - Step-by-Step Proyek Go Clean Architecture (Gin + GORM + Viper + Docker) & Setup `casbin_model.conf`](/blog/casbin-dasar-04-step-by-step-setup-project-go-clean-arch-viper-docker)
