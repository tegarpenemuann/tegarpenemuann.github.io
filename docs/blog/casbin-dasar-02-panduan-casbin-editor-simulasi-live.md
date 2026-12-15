---
title: "Panduan Lengkap Casbin Online Editor (editor.casbin.org): Memahami Panel, Model Gallery, & Simulasi Live"
---

# Panduan Lengkap Casbin Online Editor (`editor.casbin.org`): Memahami Panel, Model Gallery, & Simulasi Live

Sebelum menulis satu baris kode Go pun, senjata paling ampuh untuk benar-benar **paham Casbin dalam 15 menit** adalah **[Casbin Online Editor (`https://editor.casbin.org`)](https://editor.casbin.org/)**!

Di editor berbasis web gratis ini, kamu bisa merancang file `model.conf`, menguji aturan `policy.csv`, melihat **visualisasi grafik pewarisan role**, serta mensimulasikan puluhan skenario request secara *real-time* sebelum dipindahkan ke proyek Go-mu!

## 1. Mengenal 4 Panel Utama di `editor.casbin.org`

```mermaid
flowchart TD
    G["Dropdown: Select Your Model (Template ACL, RBAC, ABAC, Domains, RESTful)"] --> M["Panel 1: Model (.conf) - Rumus PERM"]
    M --> R["Tombol: RUN THE TEST"]
    P["Panel 2: Policy (.csv) - Daftar p & g"] --> R
    Q["Panel 3: Request - Daftar Test Case (sub, obj, act)"] --> R
    R --> O["Panel 4: Enforcement Result (true / false + Baris Policy yang Cocok!)"]
```

Mari kenali fungsi setiap panel di layar Casbin Editor:
1. **Panel Model (Kiri Atas):** Tempat menulis aturan **PERM** (`[request_definition]`, `[policy_definition]`, `[role_definition]`, `[policy_effect]`, `[matchers]`). Di atas panel ini terdapat dropdown **Select your model** berisi puluhan template resmi!
2. **Panel Policy (Kanan Atas):** Tempat menulis data aturan berformat CSV:
   - Baris diawali **`p,`** adalah izin (*permission*), misal `p, admin, /orders, DELETE`.
   - Baris diawali **`g,`** adalah penugasan role (*grouping*), misal `g, alice, admin`.
   - Baris diawali **`g2,`** adalah pengelompokan resource (untuk model *RBAC with Resource Roles*).
3. **Panel Request (Kiri Bawah):** Tempat menulis daftar request simulasi (1 baris = 1 pemanggilan `Enforce(...)`), misal:
   ```text
   alice, /orders, DELETE
   bob, /orders, DELETE
   ```
4. **Panel Enforcement Result (Kanan Bawah):** Setelah klik **RUN THE TEST**, panel ini menampilkan **`true` (hijau)** atau **`false` (merah)** untuk setiap baris Request! Aktifkan opsi **Show reason / explain** agar Editor juga mencetak *baris policy mana persisnya* yang membuat keputusan tersebut `true`!

## 2. Latihan Live 1: Simulasi RBAC Hirarkis di Casbin Editor

Buka [https://editor.casbin.org](https://editor.casbin.org/) lalu salin konfigurasi ini ke 3 panel:

**Panel Model:**
```ini
[request_definition]
r = sub, obj, act

[policy_definition]
p = sub, obj, act

[role_definition]
g = _, _

[policy_effect]
e = some(where (p.eft == allow))

[matchers]
m = g(r.sub, p.sub) && r.obj == p.obj && r.act == p.act
```

**Panel Policy:**
```csv
p, viewer, report, read
p, editor, report, write
p, manager, report, approve

# Pewarisan Role Berjenjang (Role Hierarchy):
# manager mewarisi editor, dan editor mewarisi viewer!
g, editor, viewer
g, manager, editor

# Penugasan User ke Role:
g, budi, viewer
g, siti, manager
```

**Panel Request:**
```text
budi, report, read
budi, report, approve
siti, report, read
siti, report, write
siti, report, approve
```

Klik **RUN THE TEST** dan amati hasilnya:
- `budi, report, read` -> **`true`**
- `budi, report, approve` -> **`false`**
- `siti, report, read` -> **`true`** (otomatis terwarisi lewat rantai `siti -> manager -> editor -> viewer`!)
- `siti, report, write` -> **`true`**
- `siti, report, approve` -> **`true`**

## 3. Latihan Live 2: Menguji Multi-Tenant (Domains) + URL RESTful + Superuser

Sekarang naikkan level! Coba pola yang paling sering dipakai aplikasi SaaS nyata di Casbin Editor:

**Panel Model:**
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
m = g(r.sub, p.sub, r.dom) && r.dom == p.dom && keyMatch2(r.obj, p.obj) && regexMatch(r.act, p.act) || r.sub == "superadmin"
```

**Panel Policy:**
```csv
p, admin, tenant_a, /api/v1/projects/:id, (GET)|(PUT)|(DELETE)
p, viewer, tenant_b, /api/v1/projects/:id, GET

# alice adalah admin di tenant_a, TAPI hanya viewer di tenant_b!
g, alice, admin, tenant_a
g, alice, viewer, tenant_b
```

**Panel Request:**
```text
alice, tenant_a, /api/v1/projects/99, DELETE
alice, tenant_b, /api/v1/projects/99, DELETE
alice, tenant_b, /api/v1/projects/99, GET
superadmin, tenant_b, /api/v1/projects/99, DELETE
```

Klik **RUN THE TEST**:
1. `alice` DELETE di `tenant_a` -> **`true`** (`keyMatch2` mencocokkan `/api/v1/projects/99` dengan `/api/v1/projects/:id`!).
2. `alice` DELETE di `tenant_b` -> **`false`** (terisolasi antar-tenant!).
3. `alice` GET di `tenant_b` -> **`true`**.
4. `superadmin` DELETE di `tenant_b` -> **`true`** (bypass `|| r.sub == "superadmin"`!).

## 4. Tips Pro Saat Bereksperimen di Casbin Editor

- **Cek Tab Role Graph:** Gunakan fitur visualisasi role di Editor untuk memverifikasi tidak ada *circular inheritance* aneh (`admin -> editor -> admin`) pada rantai `g`.
- **Gunakan Tombol Share / Copy:** Setelah `model.conf` diuji dan seluruh test case hijau di Editor, langsung copy isi Panel Model ke file `config/casbin_model.conf` di proyek Go-mu!
- **Perhatikan Spasi & Tanda Kutip di Request:** Jika menguji **ABAC** (objek JSON/struct), di Casbin Editor tulis objek memakai format JSON seperti `alice, {"Owner": "alice"}, read` dan pastikan opsi **Parse ABAC** aktif.

## 5. Referensi Dokumentasi Resmi

- [Casbin Online Editor (`editor.casbin.org`)](https://editor.casbin.org/)
- [Casbin Official Built-In Functions (`keyMatch2`, `regexMatch`, `globMatch`)](https://casbin.org/docs/function)

---

## Tantangan Mini

### Tantangan 1: Mencocokkan Sub-Path Bersarang (`/api/v1/projects/42/tasks/7`)
Di Latihan 2 kita memakai `keyMatch2(r.obj, p.obj)`. Jika policy ditulis `/api/v1/projects/*`, apakah `keyMatch2("/api/v1/projects/42/tasks/7", "/api/v1/projects/*")` menghasilkan `true`? Uji di Casbin Editor!

<details>
<summary>Lihat solusi</summary>

Ya, **`true`**! Fungsi bawaan **`keyMatch2`** mendukung wildcard `:param` (seperti `/projects/:id`) sekaligus wildcard trailing `*` (seperti `/projects/*` yang cocok dengan semua sub-path di bawahnya). Jika ingin kecocokan lebih ketat hanya 1 segmen tanpa sub-path, gunakan `/api/v1/projects/:id`!

</details>

### Tantangan 2: Menguji Bahaya `regexMatch("GET_ALL", "GET")`
Di Latihan 2 kita menulis `regexMatch(r.act, p.act)` dengan policy `GET`. Apa kelemahan pola `GET` tanpa jangkar `^...$` jika ada aksi bernama `GET_SECRET`, dan bagaimana cara menulisnya lebih ketat?

<details>
<summary>Lihat solusi</summary>

Tanpa jangkar regex, `regexMatch("GET_SECRET", "GET")` akan bernilai **`true`** karena substring `"GET"` ditemukan di dalam `"GET_SECRET"`! Selalu gunakan jangkar penuh **`^(GET|POST)$`** atau gunakan perbandingan ketat `r.act == p.act` (1 baris policy per HTTP method) di produksi agar 100% bebas celah pencocokan parsial!

</details>

---

**Bagian sebelumnya:** [Bagian 1 - Pengenalan Casbin & PERM Metamodel](/blog/casbin-dasar-01-pengenalan-perm-metamodel-authz-vs-authn) | **Bagian berikutnya:** [Bagian 3 - Peta Lengkap Semua Model di Casbin: ACL, RBAC, Multi-Tenant Domains, ABAC, RESTful, & Deny-Override](/blog/casbin-dasar-03-peta-lengkap-model-casbin-acl-rbac-abac-restful)
