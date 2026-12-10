---
title: "Pengenalan API Spec (OpenAPI 3.1 / Swagger): Kenapa Wajib Sebelum Coding, Design-First vs Code-First, & Setup Awal"
---

# Pengenalan API Spec (OpenAPI 3.1 / Swagger): Kenapa Wajib Sebelum Coding, Design-First vs Code-First, & Setup Awal

Pernah mengalami drama klasik saat membuat aplikasi bersama tim?
- Frontend (FE) menganggur 1 minggu menunggu Backend (BE) selesai membuat endpoint.
- Saat akhirnya diintegrasikan, ternyata BE mengirim `created_at` (snake_case), sementara FE menulis `createdAt` (camelCase)!
- Saat terjadi error validasi, endpoint Login mengembalikan `{ "error": "..." }`, sementara endpoint Todo mengembalikan `{ "message": "..." }`!

Semua drama tersebut hilang total jika tim menyepakati **API Specification (OpenAPI / Swagger)** **SEBELUM mulai menulis kode aplikasi**. Dalam seri **6 bagian step-by-step** ini, pemula pun bisa langsung mengikuti dari nol: menulis `openapi.yaml`, mempublikasikan halaman dokumentasi interaktif yang bisa diakses seluruh tim, menjalankan **Mock Server** agar FE langsung bisa coding hari pertama, hingga auto-generate tipe TypeScript FE & kode server Go BE!

## 1. Apa Bedanya OpenAPI dan Swagger?

Banyak pemula mengira OpenAPI dan Swagger adalah dua hal yang bersaing. Faktanya:
- **OpenAPI Specification (OAS 3.1)**: adalah **standar format file kontraknya** (ditulis dalam YAML atau JSON, misal `openapi.yaml`).
- **Swagger**: adalah **sekumpulan tools** (seperti **Swagger UI** dan **Swagger Editor**) yang membaca file `openapi.yaml` lalu menampilkannya menjadi halaman web interaktif lengkap dengan tombol *Try it out*! Kini selain Swagger UI, hadir pula viewer modern super rapi seperti **Scalar** dan **Redocly**.

## 2. Design-First vs Code-First: Kapan Pilih Mana?

| Aspek | Design-First (Rekomendasi Sebelum Develop!) | Code-First (misal `swaggo` di Go) |
|---|---|---|
| Urutan kerja | Tulis `openapi.yaml` dulu -> review FE/BE -> coding paralel | Tulis kode BE + komentar anotasi -> generate Swagger |
| Kapan FE bisa mulai? | **Hari ke-1** (langsung pakai Mock Server dari `openapi.yaml`!) | Harus menunggu BE selesai men-deploy endpoint dulu |
| Review kontrak | Mudah di-review lewat PR YAML sebelum 1 baris kode dibuat | Perubahan sering ketahuan terlambat saat coding sudah jadi |
| Cocok untuk | **Aplikasi baru, tim FE+BE+Mobile paralel, API publik** | API internal kecil yang dikerjakan 1 orang fullstack |

## 3. Step-by-Step Setup Workspace Pemula (Cukup 2 Menit!)

Ikuti langkah ini persis di komputermu:

### Langkah 1: Buat Folder Proyek API Spec
```bash
mkdir todo-api-spec
cd todo-api-spec
```

### Langkah 2: Pasang Extension VS Code (Opsional tapi Sangat Membantu)
Buka folder `todo-api-spec` di VS Code, lalu install salah satu extension gratis berikut untuk autocomplete + live preview:
- **OpenAPI (Swagger) Editor** (oleh 42Crunch), atau
- **Redocly** (validasi real-time & preview langsung di samping editor!).

### Langkah 3: Tulis File `openapi.yaml` Pertama yang Valid
Buat file baru bernama `openapi.yaml` di root folder `todo-api-spec/`:

```yaml
openapi: 3.1.0
info:
  title: Todo App API
  version: 1.0.0
  description: Kontrak API resmi untuk tim Frontend, Mobile, dan Backend.

servers:
  - url: http://localhost:4010/api/v1
    description: Mock Server (untuk FE sebelum BE siap)
  - url: http://localhost:8080/api/v1
    description: Local Backend Server

paths:
  /health:
    get:
      summary: Cek status server
      description: Mengembalikan status sehat API untuk monitoring dan sanity check.
      responses:
        '200':
          description: Server berjalan normal
          content:
            application/json:
              schema:
                type: object
                required: [status]
                properties:
                  status:
                    type: string
                    example: ok
```

### Langkah 4: Validasi Instan Lewat Terminal!
Pastikan Node.js terpasang, lalu jalankan linter resmi Redocly (tanpa perlu install permanen):

```bash
npx @redocly/cli lint openapi.yaml
```

Jika muncul **`Woohoo! Your API description is valid.`** berarti file OpenAPI 3.1 pertamamu sudah 100% valid mengikuti standar internasional!

## Referensi Dokumentasi Resmi

- [OpenAPI Specification Official Docs (3.1.0)](https://spec.openapis.org/oas/latest.html)
- [Swagger Guide: What Is OpenAPI?](https://swagger.io/docs/specification/v3_0/about/)
- [Redocly CLI Documentation](https://redocly.com/docs/cli/)

## Challenge

### Challenge 1: Tambahkan Endpoint `GET /version` pada `openapi.yaml`

Tambahkan path `/version` di bawah `/health` yang mengembalikan status `200` dengan JSON `{ "app": "todo-api", "version": "1.0.0" }`, lengkap dengan `example` untuk tiap field.

<details>
<summary>Lihat solusi</summary>

```yaml
  /version:
    get:
      summary: Ambil versi aplikasi API
      responses:
        '200':
          description: Versi API aktif
          content:
            application/json:
              schema:
                type: object
                required: [app, version]
                properties:
                  app:
                    type: string
                    example: todo-api
                  version:
                    type: string
                    example: 1.0.0
```

</details>

### Challenge 2: Kenapa Pendekatan Design-First Mempercepat Time-to-Market Tim FE & BE?

Jelaskan singkat bagaimana FE bisa mulai membuat UI & state management di hari pertama tanpa menunggu BE selesai membangun database dan endpoint.

<details>
<summary>Lihat solusi</summary>

Karena file `openapi.yaml` disepakati di awal, tim langsung bisa menjalankan **Mock Server** (seperti Stoplight Prism) dari file tersebut dan men-generate tipe TypeScript otomatis. FE membangun seluruh halaman UI terhadap Mock Server yang bentuk JSON-nya 100% identik dengan kontrak, sementara BE mengimplementasikan server nyata secara paralel. Saat keduanya digabung, tinggal ganti `BASE_URL`!

</details>

## Ringkasan

- **OpenAPI 3.1** adalah format standar kontrak API (`openapi.yaml`), sedangkan **Swagger UI / Scalar / Redocly** adalah alat visualisasi dokumentasinya.
- Pendekatan **Design-First** memungkinkan FE, Mobile, dan BE bekerja paralel tanpa salah paham nama field atau format error.

Lanjut ke [Step-by-Step Menulis `openapi.yaml` Lengkap: Paths, Parameters, Request Body, Schemas (`$ref`), & Error Standar](/blog/openapi-dasar-02-menulis-openapi-yaml-step-by-step).
