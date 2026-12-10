---
title: "Membuat Docs Bisa Diakses Tim & Mock Server (Swagger UI, Scalar, Docker Compose, & Stoplight Prism)"
---

# Membuat Docs Bisa Diakses Tim & Mock Server (Swagger UI, Scalar, Docker Compose, & Stoplight Prism)

File `openapi.yaml` saja belum cukup bila masih tersimpan di laptop satu orang! Di bagian ini kita membuatnya **bisa diakses oleh seluruh tim FE, BE, Mobile, dan QA melalui browser**, sekaligus menyalakan **Mock API Server otomatis** sehingga FE bisa langsung coding hari ini juga!

## 1. Menjalankan Docs + Mock Server Sekaligus dengan Docker Compose (Untuk Lokal / Server Internal Tim)

Buat file `docker-compose.yml` di root proyek `todo-api-spec/`:

```yaml
services:
  # 1. Swagger UI interaktif -> buka di http://localhost:8081
  swagger-ui:
    image: swaggerapi/swagger-ui:latest
    container_name: todo-swagger-ui
    ports:
      - "8081:8080"
    environment:
      SWAGGER_JSON: /spec/openapi.yaml
    volumes:
      - ./dist/openapi.bundled.yaml:/spec/openapi.yaml:ro

  # 2. Stoplight Prism Mock Server -> FE langsung hit http://localhost:4010/api/v1/...
  prism-mock:
    image: stoplight/prism:5
    container_name: todo-prism-mock
    command: mock -h 0.0.0.0 -p 4010 /spec/openapi.yaml
    ports:
      - "4010:4010"
    volumes:
      - ./dist/openapi.bundled.yaml:/spec/openapi.yaml:ro
```

Jalankan:

```bash
npx @redocly/cli bundle openapi.yaml -o dist/openapi.bundled.yaml
docker compose up -d
```

Sekarang seluruh tim langsung mendapat 2 layanan hidup:
1. **Swagger UI**: buka **`http://localhost:8081`** (atau IP server internal tim) untuk membaca seluruh endpoint, schema, dan mencoba tombol **Try it out**!
2. **Mock Server**: arahkan `VITE_API_BASE_URL=http://localhost:4010/api/v1` di proyek React/Vue/Flutter kamu!

### Trik Keren Stoplight Prism untuk Developer Frontend!

Prism tidak cuma mengembalikan respon `200` statis. Ia juga memvalidasi request FE secara ketat dan bisa menyimulasikan error!

```bash
# 1. Ambil respon normal 200 (otomatis memakai example dari openapi.yaml!)
curl http://localhost:4010/api/v1/todos

# 2. Simulasikan respon error 401 Unauthorized untuk mengetes redirect login di FE!
curl -H "Prefer: code=401" http://localhost:4010/api/v1/todos

# 3. Validasi otomatis: jika FE mengirim title kurang dari 3 huruf (melanggar minLength: 3),
#    Prism OTOMATIS mengembalikan 422/400 sehingga bug FE langsung ketahuan sebelum BE jadi!
curl -X POST http://localhost:4010/api/v1/todos \
  -H "Content-Type: application/json" \
  -d '{"title": "ab"}'
```

## 2. UI Modern Pengganti Swagger Lama: Scalar (1 File HTML!)

Jika kamu ingin tampilan dokumentasi modern yang sangat cantik (mirip dokumentasi Stripe, ada Dark Mode, pencarian cepat, dan otomatis men-generate snippet kode `fetch`, `axios`, `curl`, `Go`, `Dart`!), buat folder `public/` dengan 1 file `public/index.html` memakai **Scalar**:

```html
<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Todo App - API Documentation</title>
  </head>
  <body>
    <script id="api-reference" data-url="./openapi.bundled.yaml"></script>
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
  </body>
</html>
```

Salin `dist/openapi.bundled.yaml` ke `public/openapi.bundled.yaml`, lalu jalankan static server lokal untuk melihat hasilnya:

```bash
npx serve public
```

Buka URL yang muncul di terminal -> halaman API Docs kelas enterprise langsung tampil siap pakai!

## 3. Publikasikan Gratis ke URL Tim (GitHub Pages / Cloudflare Pages / Vercel)

Supaya PM, FE, BE, dan QA cukup membuka 1 URL tetap (misal `https://timkamu.github.io/todo-api-spec/`) tanpa perlu menjalankan Docker di laptop masing-masing:

### Opsi A: Static Bundle 1 File HTML Memakai Redocly
```bash
npx @redocly/cli build-docs openapi.yaml -o public/redoc.html
```
Perintah ini mengemas seluruh spec + tampilan dokumentasi menjadi **1 file HTML tunggal** yang bahkan bisa dibuka langsung secara offline!

### Opsi B: Deploy Folder `public/` (Scalar + `openapi.bundled.yaml`) ke GitHub Pages
1. Push proyek `todo-api-spec` ke GitHub.
2. Di Bagian 06 nanti kita tambahkan 1 file GitHub Actions `.github/workflows/api-docs.yml` sehingga **setiap kali ada perubahan `openapi.yaml` yang di-merge ke `main`, URL dokumentasi tim langsung ter-update otomatis dalam 30 detik!**

> **Keamanan API Docs Internal**: untuk proyek perusahaan yang bersifat privat/rahasia, **jangan publish ke GitHub Pages publik!** Gunakan **Cloudflare Access / Vercel Password Protection**, atau host container `swagger-ui` / `nginx` Scalar di dalam **VPN / jaringan internal perusahaan**!

## Referensi Dokumentasi Resmi

- [Scalar OpenAPI Reference Docs](https://guides.scalar.com/scalar/scalar-api-references)
- [Stoplight Prism Mock Server Guide](https://docs.stoplight.io/docs/prism/674b27b261c3c-overview)
- [Swagger UI Docker Image](https://swagger.io/docs/open-source-tools/swagger-ui/usage/installation/)

## Challenge

### Challenge 1: Simulasikan Error `404 Not Found` di Prism untuk Menguji Empty/Error State Frontend

Kamu sedang membangun halaman `TodoDetailView.vue` di FE dan ingin mengetes tampilan saat `GET /api/v1/todos/550e8400-e29b-41d4-a716-446655440000` mengembalikan `404` dari Prism Mock Server. Header apa yang dikirim?

<details>
<summary>Lihat solusi</summary>

Kirim header **`Prefer: code=404`** (bisa lewat `curl -H "Prefer: code=404" ...` atau sementara di Axios interceptor lokal):

```bash
curl -H "Prefer: code=404" http://localhost:4010/api/v1/todos/550e8400-e29b-41d4-a716-446655440000
```

Prism langsung mengembalikan JSON dari `$ref: '#/components/responses/NotFoundError'` yang sudah kamu definisikan!

</details>

### Challenge 2: Kenapa Kita Tidak Boleh Mempublikasikan Spec API Internal Perusahaan ke GitHub Pages Publik?

Jelaskan risiko keamanannya dan sebutkan 2 alternatif aman untuk tim internal.

<details>
<summary>Lihat solusi</summary>

Spec OpenAPI mengekspos seluruh daftar endpoint internal, struktur payload, skema auth, dan endpoint admin yang memudahkan penyerang memetakan sistem (*reconnaissance*). Untuk API internal, host dokumentasi di belakang **VPN internal** (via Docker `swagger-ui`/`nginx`) atau pasang **SSO/Access Control** (Cloudflare Access, GitHub Enterprise Private Pages, atau portal internal terautentikasi).

</details>

## Ringkasan

- Jalankan **Swagger UI** + **Stoplight Prism Mock Server** dalam 1 `docker-compose.yml` agar tim FE langsung bisa develop & menguji status error (`Prefer: code=401/404`) sebelum BE jadi.
- Gunakan **Scalar** (1 file HTML) atau **Redocly** untuk tampilan API Docs modern yang bisa di-deploy ke GitHub Pages atau portal internal tim.

Lanjut ke [Sinkronisasi Kode Otomatis (Zero Mismatch): Generate TypeScript FE (`openapi-typescript`) & Server Go BE (`oapi-codegen`)](/blog/openapi-dasar-05-codegen-fe-typescript-be-golang).
