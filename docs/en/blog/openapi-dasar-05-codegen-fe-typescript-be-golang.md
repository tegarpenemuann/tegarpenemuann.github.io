---
title: "Automatic Code Sync (Zero Mismatch): Generating FE TypeScript (openapi-typescript) & Go BE Servers (oapi-codegen)"
---

# Automatic Code Sync (Zero Mismatch): Generating FE TypeScript (`openapi-typescript`) & Go BE Servers (`oapi-codegen`)

The ultimate payoff of a clean `openapi.yaml` is **never hand-typing duplicate DTO interfaces again**! Whenever a field changes in the spec, both FE and BE regenerate types and their compilers instantly flag every affected line (**Zero Mismatch!**).

## 1. For Frontend (Vue 3 / ReactTS): `openapi-typescript` + `openapi-fetch`

### Step 1: Install Packages in Your Frontend Repo

```bash
npm install openapi-fetch
npm install -D openapi-typescript
```

### Step 2: Generate TypeScript Definitions from `openapi.yaml`

Add a script to `package.json`:

```json
{
  "scripts": {
    "gen:api": "openapi-typescript ../todo-api-spec/dist/openapi.bundled.yaml -o src/types/api.d.ts"
  }
}
```

Run it:

```bash
npm run gen:api
```

### Step 3: Call Endpoints with 100% Autocomplete & Compile-Time Safety!

```ts
// src/services/typedApi.ts
import createClient from 'openapi-fetch'
import type { paths } from '@/types/api'

export const apiClient = createClient<paths>({
  baseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:4010/api/v1',
  credentials: 'include', // REQUIRED for HttpOnly Cookies!
})

// Full autocomplete for '/todos', query params, response data, and errors!
export async function fetchTodos(page = 1) {
  const { data, error } = await apiClient.GET('/todos', {
    params: {
      query: { page, limit: 10 },
    },
  })

  if (error) {
    throw new Error(error.message)
  }
  // `data.data` is automatically typed as Todo[] and `data.meta` as PaginationMeta!
  return data
}
```

If BE ever renames `title` to `subject` in `openapi.yaml`, running `npm run gen:api` immediately underlines every stale `.title` usage in red before you even open a browser!

## 2. For Backend (Golang): Contract-First with `oapi-codegen`

**`oapi-codegen`** compiles `openapi.yaml` into:
1. Go request/response structs with exact JSON tags (`json:"created_at"`).
2. A typed `ServerInterface` (for Gin, Echo, Chi, or stdlib `net/http`) that **forces your Go compiler to verify 100% contract compliance**!

### Step 1: Install `oapi-codegen`

```bash
go install github.com/oapi-codegen/oapi-codegen/v2/cmd/oapi-codegen@latest
```

### Step 2: Create `oapi-codegen.yaml`

```yaml
package: api
output: internal/api/server.gen.go
generate:
  gin-server: true
  models: true
  strict-server: true
```

### Step 3: Generate Go Code from `openapi.yaml`

```bash
oapi-codegen -config oapi-codegen.yaml ../todo-api-spec/dist/openapi.bundled.yaml
```

### Step 4: Implement the Generated Interface (Compiler-Verified!)

```go
// internal/handler/todo_handler.go
package handler

import (
	"context"
	"todo-backend/internal/api"
)

type TodoHandler struct {
	// inject services/usecases here
}

// Go's compiler enforces 100% signature alignment with openapi.yaml!
func (h *TodoHandler) ListTodos(
	ctx context.Context,
	req api.ListTodosRequestObject,
) (api.ListTodosResponseObject, error) {
	page := 1
	if req.Params.Page != nil {
		page = *req.Params.Page
	}

	return api.ListTodos200JSONResponse{
		Data: []api.Todo{},
		Meta: api.PaginationMeta{Page: page, Limit: 10, Total: 0, TotalPages: 1},
	}, nil
}
```

> **Code-First (`swaggo`) note**: if an existing Go service already generates `docs/swagger.yaml` with `swaggo/swag`, you can still feed that YAML into **Scalar UI** and **`openapi-typescript`** on the frontend!

## Official Documentation References

- [openapi-typescript & openapi-fetch Docs](https://openapi-ts.dev/)
- [oapi-codegen (OpenAPI 3 Code Generator for Go)](https://github.com/oapi-codegen/oapi-codegen)

## Challenges

### Challenge 1: Why Must You Never Hand-Edit Generated Files (`api.d.ts` & `server.gen.go`)?

What breaks if a developer manually adds a `priority` field to `src/types/api.d.ts` without updating `openapi.yaml`?

<details>
<summary>Show solution</summary>

1. The manual edit gets **wiped out** the next time `npm run gen:api` runs.
2. Frontend and Backend drift out of sync (FE assumes `priority` exists while BE never sends it). Always **update `openapi.yaml` first, then regenerate!**

</details>

### Challenge 2: What Advantage Does `strict-server: true` Give in `oapi-codegen`?

Compare plain Gin handlers (`func(c *gin.Context)`) with `strict-server: true`.

<details>
<summary>Show solution</summary>

With `strict-server: true`, `oapi-codegen` automatically binds query/path params and JSON bodies and requires returning typed response structs (`ListTodos200JSONResponse`, `CreateTodo400JSONResponse`). Backend code cannot accidentally return an undocumented status code or typo a JSON field name!

</details>

## Summary

- **`openapi-typescript` + `openapi-fetch`** deliver full FE type safety and autocomplete directly from `openapi.yaml`.
- **`oapi-codegen` (`strict-server`)** forces Go backends to match the OpenAPI contract at compile time.

Next: [Team Contract Governance: Linting (`Redocly`), Breaking-Change Detection (`oasdiff`), & GitHub Actions CI/CD](/en/blog/openapi-dasar-06-linting-breaking-change-cicd-workflow).
