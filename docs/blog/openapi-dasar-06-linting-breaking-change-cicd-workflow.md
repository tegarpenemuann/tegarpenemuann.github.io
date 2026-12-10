---
title: "Menjaga Kualitas Kontrak di Tim: Linting (Redocly), Deteksi Breaking Change (oasdiff), & Workflow GitHub Actions"
---

# Menjaga Kualitas Kontrak di Tim: Linting (`Redocly`), Deteksi Breaking Change (`oasdiff`), & Workflow GitHub Actions

Membuat API Spec di hari pertama itu mudah; tantangan sesungguhnya adalah **menjaganya tetap akurat, bebas *breaking change*, dan selalu ter-publish otomatis selama berbulan-bulan**. Di bagian penutup ini kita memasang pagar otomatis CI/CD di GitHub Actions!

## 1. Aturan Linting Tim (`redocly.yaml`)

Buat file `redocly.yaml` di root repo agar setiap PR yang mengubah `openapi.yaml` otomatis diperiksa standar kualitasnya:

```yaml
extends:
  - recommended

rules:
  # Wajib ada summary dan operationId di setiap endpoint (penting untuk codegen!)
  operation-summary: error
  operation-operationId: error
  operation-operationId-unique: error

  # Wajib ada 4xx response agar FE tahu format error
  operation-4xx-response: warn

  # Cegah schema yatim yang tidak pernah dipakai
  no-unused-components: warn
```

Uji lokal:

```bash
npx @redocly/cli lint openapi.yaml
```

## 2. Deteksi Breaking Change Otomatis dengan `oasdiff`

Bayangkan seorang BE menghapus field `description` atau mengubah tipe `id` dari `string` menjadi `integer` di `openapi.yaml` tanpa berdiskusi dengan tim Mobile yang aplikasinya sudah rilis di Play Store!

Tool open-source **`oasdiff`** membandingkan `openapi.yaml` baru melawan versi `main` dan **langsung gagal (exit code non-zero)** apabila menemukan *breaking change*:

```bash
# Install oasdiff (atau jalankan via Docker / GitHub Action!)
docker run --rm -t -v "${PWD}:/data" tufin/oasdiff breaking /data/base-openapi.yaml /data/dist/openapi.bundled.yaml --fail-on ERR
```

Contoh deteksi otomatis `oasdiff`:
- `ERR [response-property-removed]`: menghapus field response yang sedang dipakai FE/Mobile!
- `ERR [request-property-became-required]`: menambah field baru wajib pada request tanpa nilai default!
- `ERR [response-property-type-changed]`: mengubah tipe `string` -> `integer`!

## 3. Workflow GitHub Actions Lengkap: Lint + Breaking Check + Auto-Deploy Docs!

Buat file `.github/workflows/api-docs.yml`. Setiap Pull Request otomatis di-lint & dicek breaking change, dan setiap merge ke `main` langsung mem-build halaman dokumentasi **Scalar** terbaru dan mem-publish-nya ke **GitHub Pages**!

```yaml
name: OpenAPI Lint, Breaking Check, & Publish Docs

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  validate-and-build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20

      - name: Lint OpenAPI Spec (Redocly)
        run: npx @redocly/cli lint openapi.yaml

      - name: Bundle Multi-File OpenAPI Spec
        run: |
          mkdir -p public
          npx @redocly/cli bundle openapi.yaml -o public/openapi.bundled.yaml

      - name: Check Breaking Changes on Pull Request (oasdiff)
        if: github.event_name == 'pull_request'
        run: |
          git show origin/main:openapi.yaml > /tmp/main-openapi.yaml || exit 0
          npx @redocly/cli bundle /tmp/main-openapi.yaml -o /tmp/main.bundled.yaml || exit 0
          docker run --rm -v "/tmp:/base" -v "${{ github.workspace }}/public:/head" \
            tufin/oasdiff breaking /base/main.bundled.yaml /head/openapi.bundled.yaml --fail-on ERR

      - name: Build Standalone Redocly HTML Fallback
        run: npx @redocly/cli build-docs public/openapi.bundled.yaml -o public/redoc.html

      - name: Upload GitHub Pages Artifact
        if: github.ref == 'refs/heads/main' && github.event_name == 'push'
        uses: actions/upload-pages-artifact@v3
        with:
          path: public

  deploy-pages:
    if: github.ref == 'refs/heads/main' && github.event_name == 'push'
    needs: validate-and-build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - name: Deploy API Docs to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
```

## 4. Workflow Harian Tim (Cheat Sheet 5 Langkah!)

Ringkasan alur kerja ideal sebelum mulai develop fitur baru:
1. **Desain**: BE & FE diskusi 15 menit -> buka PR perubahan `openapi.yaml`.
2. **Validasi Otomatis**: GitHub Actions menjalankan `redocly lint` + `oasdiff breaking`.
3. **Review & Merge**: FE, BE, dan QA approve PR kontrak -> URL docs (Scalar/Swagger) langsung ter-update otomatis!
4. **Coding Paralel**:
   - FE jalankan `npm run gen:api` + nyalakan **Prism Mock Server** (`docker compose up`) -> langsung bangun UI!
   - BE jalankan `oapi-codegen` -> langsung implementasi handler + database!
5. **Integrasi Mulus**: saat BE selesai, FE tinggal ganti `BASE_URL` dari Prism (`:4010`) ke server BE (`:8080`)!

## Referensi Dokumentasi Resmi

- [Redocly Lint Configuration (`redocly.yaml`)](https://redocly.com/docs/cli/configuration/)
- [oasdiff: OpenAPI Breaking Change Detector](https://github.com/tufin/oasdiff)
- [GitHub Pages Deployment with Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Challenge

### Challenge 1: Mana yang Termasuk *Breaking Change* dan Mana yang *Non-Breaking* pada `openapi.yaml`?

Klasifikasikan 3 perubahan berikut:
1. Menambah field baru opsional `avatar_url` pada response `GET /profile`.
2. Menambah field baru wajib (`required: [phone]`) pada request `POST /auth/register`.
3. Menghapus field `description` pada response `GET /todos`.

<details>
<summary>Lihat solusi</summary>

1. **Non-Breaking (Aman)**: client lama cukup mengabaikan field baru tambahan di response.
2. **Breaking Change!**: client lama (terutama aplikasi mobile yang belum di-update user) tidak mengirim `phone` sehingga seluruh pendaftaran user lama langsung gagal `400`!
3. **Breaking Change!**: client lama yang membaca `todo.description` akan menerima `undefined` atau crash!

</details>

### Challenge 2: Bagaimana Cara Menambahkan Perubahan *Breaking* dengan Aman Tanpa Mematahkan Aplikasi Mobile Lama?

Jika tim memang terpaksa merombak struktur respon `/todos` secara drastis, pola versioning apa yang aman diterapkan?

<details>
<summary>Lihat solusi</summary>

Gunakan **API Versioning** (misal buat endpoint baru `/api/v2/todos` sambil tetap mempertahankan `/api/v1/todos` tetap hidup selama masa transisi + tandai `/api/v1/todos` dengan `deprecated: true` di `openapi.yaml`), lalu hentikan `v1` hanya setelah metrik trafik menunjukkan versi aplikasi lama sudah tidak dipakai!

</details>

## Ringkasan Seri Belajar API Spec & OpenAPI 3.1

Selamat! Kamu telah menyelesaikan seluruh 6 bagian **Belajar API Spec & OpenAPI 3.1 (Swagger) Step-by-Step untuk Pemula**:
- **Fondasi & Penulisan Kontrak**: Design-First vs Code-First, `openapi.yaml` lengkap (`paths`, `$ref`, `operationId`, error standar), Auth (`HttpOnly` Cookie & Bearer JWT), Upload Multipart, dan struktur multi-file (`redocly bundle`).
- **Akses Tim & Paralel Development**: Hosting **Swagger UI** & **Scalar** + **Stoplight Prism Mock Server** via Docker Compose, serta auto-codegen **FE (`openapi-typescript`)** & **BE Go (`oapi-codegen`)**.
- **Tata Kelola CI/CD**: Linting otomatis (`redocly lint`), deteksi breaking change (`oasdiff`), dan auto-deploy dokumentasi ke GitHub Pages.

Kembali ke [Daftar Artikel Blog](/blog/).
