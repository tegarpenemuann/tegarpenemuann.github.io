---
title: "Step-by-Step Writing a Complete openapi.yaml: Paths, Parameters, Request Bodies, Schemas ($ref), & Standard Errors"
---

# Step-by-Step Writing a Complete `openapi.yaml`: Paths, Parameters, Request Bodies, Schemas (`$ref`), & Standard Errors

With `/health` validated in part 01, let us build a real REST API contract **step by step**: full Todo CRUD (`GET`, `POST`, `PUT`, `DELETE`), query & path parameters, pagination, reusable schemas with **`$ref`**, and standardized **Error Responses**!

## Step 1: Group Endpoints with `tags`

Add top-level `tags` in `openapi.yaml` so your sidebar organizes neatly by feature:

```yaml
tags:
  - name: Health
    description: Service health check endpoints
  - name: Todos
    description: User task CRUD operations
```

## Step 2: Define Reusable Models Under `components/schemas`

Never copy-paste `id`, `title`, `completed`, `created_at` across 5 endpoints! Declare models once in **`components.schemas`** and reuse them everywhere via **`$ref: '#/components/schemas/Todo'`**:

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
          example: "Write OpenAPI Spec"
        description:
          type: string
          example: "Enable parallel FE and BE development"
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
          example: "Build Todo page in Vue 3"
        description:
          type: string
          maxLength: 500
          example: "Axios client using HttpOnly Cookies"

    UpdateTodoRequest:
      type: object
      properties:
        title:
          type: string
          minLength: 3
          maxLength: 120
          example: "Build Todo page in Vue 3 (Done)"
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
          example: "Title must be at least 3 characters"
        details:
          type: array
          items:
            type: object
            properties:
              field: { type: string, example: "title" }
              reason: { type: string, example: "too_short" }
```

## Step 3: Define Reusable Error Responses Under `components/responses`

```yaml
  responses:
    ValidationError:
      description: Invalid request body or query parameters
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/ErrorResponse'
    NotFoundError:
      description: Requested resource ID was not found
      content:
        application/json:
          schema:
            $ref: '#/components/schemas/ErrorResponse'
          example:
            code: "NOT_FOUND"
            message: "Todo not found"
```

## Step 4: Write Every Todo CRUD Endpoint (`paths`)

Combine query params (`in: query`), shared path params (`in: path`), `requestBody`, and `responses` for `/todos` and `/todos/{id}`:

```yaml
paths:
  /todos:
    get:
      tags: [Todos]
      operationId: listTodos
      summary: List todos with filters & pagination
      parameters:
        - name: page
          in: query
          description: Page number (1-indexed)
          schema: { type: integer, minimum: 1, default: 1 }
        - name: limit
          in: query
          description: Items per page (max 50)
          schema: { type: integer, minimum: 1, maximum: 50, default: 10 }
        - name: completed
          in: query
          description: Filter by completion status
          schema: { type: boolean }
        - name: search
          in: query
          description: Search keyword in title
          schema: { type: string }
      responses:
        '200':
          description: Todo list retrieved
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
      summary: Create a new todo
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/CreateTodoRequest'
      responses:
        '201':
          description: Todo created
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
      # Shared path parameter across GET, PUT, and DELETE on /todos/{id}!
      - name: id
        in: path
        required: true
        description: Todo UUID
        schema: { type: string, format: uuid }

    get:
      tags: [Todos]
      operationId: getTodoById
      summary: Get a single todo by ID
      responses:
        '200':
          description: Todo found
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
      summary: Update todo title or completion status
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/UpdateTodoRequest'
      responses:
        '200':
          description: Todo updated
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
      summary: Delete a todo
      responses:
        '204':
          description: Todo deleted (empty body)
        '404':
          $ref: '#/components/responses/NotFoundError'
```

> **Why set `operationId` on every endpoint?** Unique names like `listTodos`, `createTodo`, and `deleteTodo` become clean generated method names in both TypeScript FE clients and Go `oapi-codegen` servers!

Validate again:

```bash
npx @redocly/cli lint openapi.yaml
```

## Official Documentation References

- [OpenAPI Guide: Paths and Operations](https://swagger.io/docs/specification/v3_0/paths-and-operations/)
- [OpenAPI Guide: Describing Parameters & `$ref`](https://swagger.io/docs/specification/v3_0/using-ref/)

## Challenges

### Challenge 1: Why Are Realistic `example` Values Crucial on Schema Properties?

What happens in Swagger UI and Mock Servers if you omit `example` on `Todo.id`, `Todo.title`, and `Todo.created_at`?

<details>
<summary>Show solution</summary>

Without `example`, docs and mock servers emit meaningless placeholders like `"string"`, leaving frontend devs guessing actual formats (UUID vs integer ID, ISO timestamps vs Unix epoch). Realistic `example` values make your Mock Server return production-like JSON ready to render in real UI components!

</details>

### Challenge 2: Why Must Every `in: path` Parameter Specify `required: true`?

What happens during `redocly lint` if you omit `required: true` on `/todos/{id}`?

<details>
<summary>Show solution</summary>

The OpenAPI specification **requires** `required: true` on all path parameters because a route `/todos/{id}` cannot syntactically exist without `{id}`. The linter immediately flags it as a spec error.

</details>

## Summary

- Use **`components/schemas`** + **`components/responses`** + **`$ref`** to keep `openapi.yaml` DRY and error formats consistent everywhere.
- Always supply **`operationId`**, **`required`**, validation constraints (`minLength`, `maximum`), and realistic **`example`** values.

Next: [Documenting Auth (`HttpOnly` Cookies & Bearer JWT), Multipart File Uploads, & Modular Multi-File Specs (`redocly bundle`)](/en/blog/openapi-dasar-03-security-schemes-modular-multi-file).
