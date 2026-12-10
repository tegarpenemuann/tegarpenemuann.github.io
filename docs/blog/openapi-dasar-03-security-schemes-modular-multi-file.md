---
title: "Mendokumentasikan Auth (HttpOnly Cookie & Bearer JWT), Upload File Multipart, & Memecah Spec Multi-File (redocly bundle)"
---

# Mendokumentasikan Auth (`HttpOnly` Cookie & Bearer JWT), Upload File Multipart, & Memecah Spec Multi-File (`redocly bundle`)

Aplikasi nyata tidak hanya mengirim JSON polos. Hampir semua proyek butuh mendokumentasikan **autentikasi (Cookie atau Bearer Token)**, **upload file gambar (`multipart/form-data`)**, dan begitu endpoint bertambah menjadi 30-100 route, kita perlu **memecah `openapi.yaml` menjadi beberapa file modular** agar tidak konflik saat banyak developer mengedit bersamaan di Git!

## 1. Mendokumentasikan 3 Skema Auth di `components/securitySchemes`

Tambahkan skema autentikasi yang dipakai aplikasimu di bawah `components:`:

```yaml
components:
  securitySchemes:
    # 1. Paling aman untuk Web SPA (Vue / React): HttpOnly Cookie!
    cookieAuth:
      type: apiKey
      in: cookie
      name: access_token
      description: Sesi JWT disimpan aman di HttpOnly; Secure; SameSite=Lax Cookie.

    # 2. Untuk aplikasi Mobile Native (Flutter / Kotlin / React Native) atau CLI:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
      description: Kirim header `Authorization: Bearer <access_token>`.

    # 3. Untuk integrasi server-to-server / webhook:
    apiKeyHeader:
      type: apiKey
      in: header
      name: X-API-Key
```

### Cara Memasang Proteksi Auth pada Endpoint

- **Satu metode auth wajib**:
  ```yaml
  security:
    - cookieAuth: []
  ```
- **Mendukung SALAH SATU (Web pakai Cookie ATAU Mobile pakai Bearer!)**:
  ```yaml
  security:
    - cookieAuth: []
    - bearerAuth: []
  ```
- **Endpoint publik** (seperti `/auth/login`, `/auth/register`, `/health`) saat kamu memasang `security` secara global di root file: cukup tulis **`security: []`** pada endpoint publik tersebut!

## 2. Mendokumentasikan Upload File Multipart (`PUT /profile`)

Untuk endpoint update profil yang menerima teks `name` sekaligus file gambar `avatar` (PNG/JPG/WebP), gunakan content type **`multipart/form-data`** dan `contentMediaType` (standar OpenAPI 3.1):

```yaml
paths:
  /profile:
    put:
      tags: [Profile]
      operationId: updateProfile
      summary: Update nama profil dan upload gambar avatar
      security:
        - cookieAuth: []
        - bearerAuth: []
      requestBody:
        required: true
        content:
          multipart/form-data:
            schema:
              type: object
              required: [name]
              properties:
                name:
                  type: string
                  minLength: 2
                  example: "Alya Putri"
                avatar:
                  type: string
                  contentMediaType: image/png
                  description: File gambar JPG/PNG/WebP (maksimal 2 MB)
      responses:
        '200':
          description: Profil berhasil diperbarui
          content:
            application/json:
              schema:
                type: object
                required: [data]
                properties:
                  data:
                    type: object
                    properties:
                      id: { type: string, example: "usr-01" }
                      name: { type: string, example: "Alya Putri" }
                      avatar_url: { type: string, format: uri, example: "https://cdn.example.com/avatars/usr-01.png" }
        '400':
          $ref: '#/components/responses/ValidationError'
        '401':
          $ref: '#/components/responses/UnauthorizedError'
```

Saat dibuka di Swagger UI atau Scalar, field `avatar` otomatis berubah menjadi **tombol File Picker asli** sehingga developer bisa langsung menguji upload gambar!

## 3. Memecah `openapi.yaml` Menjadi Multi-File Modular (Anti Merge Conflict!)

Jika seluruh 50 endpoint ditulis di satu file `openapi.yaml` berisi 4.000 baris, setiap kali 2 backend developer menambah endpoint berbeda pasti terjadi *Git merge conflict*!

Pecah menjadi struktur folder modular yang sangat rapi:

```text
todo-api-spec/
├── openapi.yaml                  # Entry point (ringkas, hanya metadata + $ref ke paths/)
├── paths/
│   ├── auth.yaml                 # /auth/login, /auth/register, /auth/refresh
│   ├── profile.yaml              # /profile
│   └── todos.yaml                # /todos, /todos/{id}
└── components/
    ├── schemas/
    │   ├── todo.yaml
    │   ├── user.yaml
    │   └── error.yaml
    └── responses/
        └── common.yaml
```

Di `openapi.yaml` utama, cukup arahkan `$ref` ke file terpisah:

```yaml
openapi: 3.1.0
info:
  title: Todo App API
  version: 1.0.0

paths:
  /todos:
    $ref: './paths/todos.yaml#/todosCollection'
  /todos/{id}:
    $ref: './paths/todos.yaml#/todoItem'
  /profile:
    $ref: './paths/profile.yaml#/profile'
```

### Menggabungkan Kembali Jadi 1 File Tunggal dengan `redocly bundle`

Beberapa tool (seperti Swagger UI static atau codegen) lebih suka membaca 1 file tunggal. Cukup jalankan 1 perintah:

```bash
npx @redocly/cli bundle openapi.yaml -o dist/openapi.bundled.yaml
```

Kamu mendapatkan yang terbaik dari dua dunia: **nyaman diedit secara modular oleh banyak developer**, dan **siap pakai sebagai 1 file utuh (`dist/openapi.bundled.yaml`)** untuk hosting docs, mock server, dan codegen!

## Referensi Dokumentasi Resmi

- [OpenAPI 3.1 Security Schemes (`cookie`, `bearer`, `apiKey`)](https://swagger.io/docs/specification/v3_0/authentication/)
- [Redocly Multi-File OpenAPI & `bundle` Command](https://redocly.com/docs/cli/commands/bundle/)

## Challenge

### Challenge 1: Bedakan Logika `AND` vs `OR` pada Array `security` OpenAPI!

Perhatikan 2 penulisan `security` berikut. Mana yang berarti **OR** (cukup salah satu) dan mana yang berarti **AND** (keduanya wajib dikirim bersamaan)?

```yaml
# Bentuk A
security:
  - cookieAuth: []
  - apiKeyHeader: []

# Bentuk B
security:
  - cookieAuth: []
    apiKeyHeader: []
```

<details>
<summary>Lihat solusi</summary>

- **Bentuk A (`-` terpisah / 2 item array)** berarti **OR**: client cukup memenuhi `cookieAuth` **ATAU** `apiKeyHeader`.
- **Bentuk B (1 item array dengan 2 key)** berarti **AND**: client wajib mengirim `cookieAuth` **DAN** `apiKeyHeader` secara bersamaan!

</details>

### Challenge 2: Bagaimana Menandai 1 Endpoint Sebagai Publik Jika Root `openapi.yaml` Memasang `security` Global?

Jika kamu memasang `security: [ { cookieAuth: [] } ]` di level atas `openapi.yaml`, bagaimana cara membuat `/auth/login` tetap publik?

<details>
<summary>Lihat solusi</summary>

Tambahkan **`security: []`** (array kosong) tepat di bawah definisi operasi `post:` pada `/auth/login` untuk menimpa aturan global pada endpoint tersebut saja.

</details>

## Ringkasan

- Dokumentasikan **`cookieAuth`** (Web SPA `HttpOnly`), **`bearerAuth`** (Mobile/CLI), dan **`multipart/form-data`** untuk upload file.
- Pecah spec besar ke folder `paths/` dan `components/`, lalu gabungkan otomatis memakai **`npx @redocly/cli bundle`**.

Lanjut ke [Membuat Docs Bisa Diakses Tim & Mock Server (Swagger UI, Scalar, Docker Compose, & Stoplight Prism)](/blog/openapi-dasar-04-hosting-docs-swagger-scalar-prism-mock).
