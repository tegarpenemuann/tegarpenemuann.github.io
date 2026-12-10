---
title: "Step-by-Step Menulis openapi.yaml Lengkap: Paths, Parameters, Request Body, Schemas ($ref), & Error Standar"
---

# Step-by-Step Menulis `openapi.yaml` Lengkap: Paths, Parameters, Request Body, Schemas (`$ref`), & Error Standar

Di bagian 01 kita sudah punya endpoint `/health` yang valid. Sekarang kita membangun kontrak REST API nyata secara **step-by-step**: CRUD Todo lengkap (`GET`, `POST`, `PUT`, `DELETE`), query & path parameters, pagination, skema reusable memakai **`$ref`**, serta format **Error Response standar** agar FE dan BE berbicara dalam satu bahasa!

## Langkah 1: Kelompokkan Endpoint dengan `tags`

Tambahkan daftar `tags` di bagian atas `openapi.yaml` agar sidebar dokumentasi rapi per fitur:

```yaml
tags:
  - name: Health
    description: Endpoint pengecekan kesehatan layanan
  - name: Todos
    description: Operasi CRUD daftar tugas pengguna
```

## Langkah 2: Definisikan Model Reusable di `components/schemas`

Jangan menulis ulang field `id`, `title`, `completed`, `created_at` di 5 endpoint berbeda! Tulis sekali di **`components.schemas`** lalu panggil di mana saja dengan **`$ref: '#/components/schemas/Todo'`**:

```yaml
components:
  schemas:
    Todo:
      type: object
      required: [id, title, completed, created_at]
      properties:
        id:
          type: string
          format: uuid
          example: "550e8400-e29b-41d4-a716-446655440000"
        title:
          type: string
          minLength: 3
          maxLength: 120
          example: "Buat dokumen API Spec"
        description:
          type: string
          example: "Agar tim FE dan BE bisa coding paralel"
        completed:
          type: boolean
          example: false
        created_at:
          type: string
          format: date-time
          example: "2026-12-11T08:00:00Z"

    CreateTodoRequest:
      type: object
      required: [title]
      properties:
        title:
          type: string
          minLength: 3
          maxLength: 120
          example: "Implementasi halaman Todo"
        description:
          type: string
          maxLength: 500
          example: "Integrasi Axios dengan HttpOnly Cookie"

    UpdateTodoRequest:
      type: object
      properties:
        title:
          type: string
          minLength: 3
          maxLength: 120
          example: "Implementasi halaman Todo (Selesai)"
        completed:
          type: boolean
          example: true

    PaginationMeta:
      type: object
      required: [page, limit, total, total_pages]
      properties:
        page: { type: integer, minimum: 1, example: 1 }
        limit: { type: integer, minimum: 1, maximum: 50, example: 10 }
        total: { type: integer, minimum: 0, example: 24 }
        total_pages: { type: integer, minimum: 1, example: 3 }

    ErrorResponse:
      type: object
      required: [code, message]
      properties:
        code:
          type: string
          example: "VALIDATION_ERROR"
        message:
          type: string
          example: "Field title minimal harus 3 karakter"
        details:
          type: array
          items:
            type: object
            properties:
              field: { type: string, example: "title" }
              reason: { type: string, example: "too_short" }
```

## Langkah 3: Definisikan Reusable Error Responses di `components/responses`

Tambahkan respons error standar di bawah `components:` sehingga setiap endpoint cukup mereferensikannya dalam 1 baris!

```yaml
  responses:
    ValidationError:
      description: Request payload atau query parameter tidak valid
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/ErrorResponse'
    NotFoundError:
      description: Resource dengan ID tersebut tidak ditemukan
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/ErrorResponse'
          example:
            code: "NOT_FOUND"
            message: "Todo tidak ditemukan"
```

## Langkah 4: Tulis Semua Endpoint CRUD Todo (`paths`)

Sekarang gabungkan Query Parameter (`in: query`), Path Parameter (`in: path`), `requestBody`, dan `responses` untuk `/todos` dan `/todos/{id}`:

```yaml
paths:
  /todos:
    get:
      tags: [Todos]
      operationId: listTodos
      summary: Ambil daftar todo dengan filter & pagination
      parameters:
        - name: page
          in: query
          description: Nomor halaman (mulai dari 1)
          schema: { type: integer, minimum: 1, default: 1 }
        - name: limit
          in: query
          description: Jumlah item per halaman (maks 50)
          schema: { type: integer, minimum: 1, maximum: 50, default: 10 }
        - name: completed
          in: query
          description: Filter berdasarkan status selesai
          schema: { type: boolean }
        - name: search
          in: query
          description: Cari berdasarkan kata kunci judul
          schema: { type: string }
      responses:
        '200':
          description: Daftar todo berhasil diambil
          content:
            application/json:
              schema:
                type: object
                required: [data, meta]
                properties:
                  data:
                    type: array
                    items:
                      $ref: '#/components/schemas/Todo'
                  meta:
                    $ref: '#/components/schemas/PaginationMeta'

    post:
      tags: [Todos]
      operationId: createTodo
      summary: Tambah todo baru
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/CreateTodoRequest'
      responses:
        '201':
          description: Todo berhasil dibuat
          content:
            application/json:
              schema:
                type: object
                required: [data]
                properties:
                  data:
                    $ref: '#/components/schemas/Todo'
        '400':
          $ref: '#/components/responses/ValidationError'

  /todos/{id}:
    parameters:
      # Parameter path bersama untuk GET, PUT, dan DELETE di /todos/{id}!
      - name: id
        in: path
        required: true
        description: UUID Todo
        schema: { type: string, format: uuid }

    get:
      tags: [Todos]
      operationId: getTodoById
      summary: Ambil detail 1 todo
      responses:
        '200':
          description: Detail todo ditemukan
          content:
            application/json:
              schema:
                type: object
                required: [data]
                properties:
                  data:
                    $ref: '#/components/schemas/Todo'
        '404':
          $ref: '#/components/responses/NotFoundError'

    put:
      tags: [Todos]
      operationId: updateTodo
      summary: Perbarui judul atau status todo
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/UpdateTodoRequest'
      responses:
        '200':
          description: Todo berhasil diperbarui
          content:
            application/json:
              schema:
                type: object
                required: [data]
                properties:
                  data:
                    $ref: '#/components/schemas/Todo'
        '400':
          $ref: '#/components/responses/ValidationError'
        '404':
          $ref: '#/components/responses/NotFoundError'

    delete:
      tags: [Todos]
      operationId: deleteTodo
      summary: Hapus todo
      responses:
        '204':
          description: Todo berhasil dihapus (tanpa body)
        '404':
          $ref: '#/components/responses/NotFoundError'
```

> **Kenapa `operationId` wajib diisi?** Nama unik seperti `listTodos`, `createTodo`, dan `deleteTodo` akan langsung dipakai oleh generator kode FE (TypeScript) dan BE (Go `oapi-codegen`) sebagai nama fungsi yang rapi!

Jalankan kembali validasi:

```bash
npx @redocly/cli lint openapi.yaml
```

## Referensi Dokumentasi Resmi

- [OpenAPI Guide: Paths and Operations](https://swagger.io/docs/specification/v3_0/paths-and-operations/)
- [OpenAPI Guide: Describing Parameters & `$ref`](https://swagger.io/docs/specification/v3_0/using-ref/)

## Challenge

### Challenge 1: Kenapa Field `example` Sangat Penting di Setiap Property Schema?

Apa yang terjadi pada halaman Swagger UI dan Mock Server jika kamu lupa menulis `example` pada `Todo.id`, `Todo.title`, dan `Todo.created_at`?

<details>
<summary>Lihat solusi</summary>

Tanpa `example`, dokumentasi dan Mock Server hanya menampilkan placeholder generik seperti `"string"` atau tanggal acak, sehingga developer FE kesulitan membayangkan format riil data (misal apakah harga berbentuk integer `50000` atau string `"Rp 50.000"`, atau format UUID). Menambahkan `example` realistis membuat Mock Server langsung mengembalikan data nyata siap tampil di UI!

</details>

### Challenge 2: Kenapa Path Parameter `{id}` Harus Selalu `required: true`?

Apa pesan error yang muncul saat menjalankan `redocly lint` jika kamu menulis `in: path` tetapi lupa menulis `required: true`?

<details>
<summary>Lihat solusi</summary>

Spesifikasi OpenAPI **mewajibkan** setiap parameter `in: path` memiliki `required: true` (karena URL `/todos/{id}` secara sintaksis tidak mungkin dipanggil tanpa mengisi `{id}`). Linter akan langsung menandai kesalahan tersebut sebagai error validasi.

</details>

## Ringkasan

- Gunakan **`components/schemas`** + **`components/responses`** + **`$ref`** agar `openapi.yaml` bebas duplikasi (DRY) dan format error seragam di seluruh endpoint.
- Selalu lengkapi setiap endpoint dengan **`operationId`**, **`required`**, batasan (`minLength`, `maximum`), dan **`example`** realistis.

Lanjut ke [Mendokumentasikan Auth (`HttpOnly` Cookie & Bearer JWT), Upload File Multipart, & Memecah Spec Multi-File (`redocly bundle`)](/blog/openapi-dasar-03-security-schemes-modular-multi-file).
