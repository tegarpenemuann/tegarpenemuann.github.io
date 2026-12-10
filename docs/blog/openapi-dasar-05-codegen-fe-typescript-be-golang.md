---
title: "Sinkronisasi Kode Otomatis (Zero Mismatch): Generate TypeScript FE (openapi-typescript) & Server Go BE (oapi-codegen)"
---

# Sinkronisasi Kode Otomatis (Zero Mismatch): Generate TypeScript FE (`openapi-typescript`) & Server Go BE (`oapi-codegen`)

Manfaat paling luar biasa dari punya `openapi.yaml` yang valid adalah **FE dan BE tidak perlu lagi mengetik ulang tipe DTO secara manual**! Begitu 1 field berubah di kontrak, kedua sisi langsung di-generate ulang dan compiler TypeScript + compiler Go segera memberi tahu baris mana yang perlu disesuaikan (**Zero Mismatch!**).

## 1. Untuk Tim Frontend (Vue 3 / ReactTS): `openapi-typescript` + `openapi-fetch`

### Langkah 1: Install Generator di Proyek Frontend

```bash
npm install openapi-fetch
npm install -D openapi-typescript
```

### Langkah 2: Generate File Tipe TypeScript Otomatis dari `openapi.yaml`

Tambahkan script di `package.json`:

```json
{
  "scripts": {
    "gen:api": "openapi-typescript ../todo-api-spec/dist/openapi.bundled.yaml -o src/types/api.d.ts"
  }
}
```

Jalankan:

```bash
npm run gen:api
```

### Langkah 3: Panggil API dengan 100% Autocomplete & Type-Safety!

```ts
// src/services/typedApi.ts
import createClient from 'openapi-fetch'
import type { paths } from '@/types/api'

export const apiClient = createClient<paths>({
  baseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:4010/api/v1',
  credentials: 'include', // WAJIB untuk HttpOnly Cookie!
})

// Autocomplete otomatis untuk path '/todos', query params, data, dan error!
export async function fetchTodos(page = 1) {
  const { data, error } = await apiClient.GET('/todos', {
    params: {
      query: { page, limit: 10 },
    },
  })

  if (error) {
    throw new Error(error.message)
  }
  // `data.data` otomatis bertipe Todo[] dan `data.meta` bertipe PaginationMeta!
  return data
}
```

Bayangkan jika BE mengubah nama field `title` menjadi `subject` di `openapi.yaml` lalu FE menjalankan `npm run gen:api`: **VS Code langsung menggarisbawahi merah seluruh file yang masih memakai `.title` sebelum aplikasi sempat dijalankan!**

## 2. Untuk Tim Backend (Golang): Contract-First dengan `oapi-codegen`

Di Go, **`oapi-codegen`** membaca `openapi.yaml` lalu men-generate:
1. Seluruh struct request & response Go lengkap dengan JSON tag (`json:"created_at"`).
2. Interface `ServerInterface` (untuk Gin, Echo, Chi, atau `net/http` standar!) yang **memaksa backend mengimplementasikan seluruh endpoint persis sesuai kontrak**!

### Langkah 1: Install `oapi-codegen`

```bash
go install github.com/oapi-codegen/oapi-codegen/v2/cmd/oapi-codegen@latest
```

### Langkah 2: Buat File Konfigurasi `oapi-codegen.yaml`

```yaml
package: api
output: internal/api/server.gen.go
generate:
  gin-server: true
  models: true
  strict-server: true
```

### Langkah 3: Generate Kode Go dari `openapi.yaml`

```bash
oapi-codegen -config oapi-codegen.yaml ../todo-api-spec/dist/openapi.bundled.yaml
```

### Langkah 4: Implementasikan Interface Hasil Generate (Dijamin 100% Patuh Kontrak!)

```go
// internal/handler/todo_handler.go
package handler

import (
	"context"
	"todo-backend/internal/api"
)

type TodoHandler struct {
	// inject service/usecase di sini
}

// Compiler Go MEMAKSA signature method ini cocok 100% dengan openapi.yaml!
func (h *TodoHandler) ListTodos(
	ctx context.Context,
	req api.ListTodosRequestObject,
) (api.ListTodosResponseObject, error) {
	page := 1
	if req.Params.Page != nil {
		page = *req.Params.Page
	}

	// Ambil data dari service...
	return api.ListTodos200JSONResponse{
		Data: []api.Todo{},
		Meta: api.PaginationMeta{Page: page, Limit: 10, Total: 0, TotalPages: 1},
	}, nil
}
```

> **Catatan untuk pengguna Code-First (`swaggo`)**: jika proyek Go existing kamu sudah memakai `swaggo/swag` (anotasi komentar `// @Router`), kamu tetap bisa meng-export `docs/swagger.yaml` lalu memakainya untuk **Scalar UI** dan **`openapi-typescript`** di Frontend!

## Referensi Dokumentasi Resmi

- [openapi-typescript & openapi-fetch Docs](https://openapi-ts.dev/)
- [oapi-codegen (OpenAPI 3 Code Generator for Go)](https://github.com/oapi-codegen/oapi-codegen)

## Challenge

### Challenge 1: Kenapa File Hasil Generate (`api.d.ts` & `server.gen.go`) Tidak Boleh Diedit Manual?

Apa yang terjadi jika seorang developer menambah field `priority` secara manual di `src/types/api.d.ts` tanpa menambahkannya di `openapi.yaml`?

<details>
<summary>Lihat solusi</summary>

1. Perubahan manual tersebut akan **hilang terhapus** begitu perintah `npm run gen:api` dijalankan lagi.
2. Kontrak menjadi tidak sinkron (FE mengira ada field `priority`, padahal BE tidak pernah mengirimkannya). Aturan emasnya: **ubah `openapi.yaml` dulu, lalu re-generate!**

</details>

### Challenge 2: Apa Keuntungan Mode `strict-server: true` pada `oapi-codegen`?

Jelaskan perbedaan antara handler Gin biasa (`func(c *gin.Context)`) dan `strict-server: true` pada `oapi-codegen`.

<details>
<summary>Lihat solusi</summary>

Dengan `strict-server: true`, `oapi-codegen` otomatis menangani parsing JSON body, query/path parameter binding, dan memaksa return value berupa tipe respon eksplisit (misal `ListTodos200JSONResponse` atau `CreateTodo400JSONResponse`). BE tidak mungkin lagi lupa status code atau salah mengeja nama field JSON!

</details>

## Ringkasan

- **`openapi-typescript` + `openapi-fetch`** memberi Frontend autocomplete & compile-time safety penuh langsung dari `openapi.yaml`.
- **`oapi-codegen` (`strict-server`)** memaksa Backend Go mematuhi kontrak OpenAPI 100% di level compiler.

Lanjut ke [Menjaga Kualitas Kontrak di Tim: Linting (`Redocly`), Deteksi Breaking Change (`oasdiff`), & Workflow GitHub Actions](/blog/openapi-dasar-06-linting-breaking-change-cicd-workflow).
