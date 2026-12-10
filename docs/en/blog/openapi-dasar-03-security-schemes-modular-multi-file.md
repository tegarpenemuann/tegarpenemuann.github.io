---
title: "Documenting Auth (HttpOnly Cookies & Bearer JWT), Multipart File Uploads, & Modular Multi-File Specs (redocly bundle)"
---

# Documenting Auth (`HttpOnly` Cookies & Bearer JWT), Multipart File Uploads, & Modular Multi-File Specs (`redocly bundle`)

Real production APIs do more than exchange plain JSON. Nearly every app needs clear documentation for **authentication (Cookies or Bearer JWT)**, **binary file uploads (`multipart/form-data`)**, and once your API grows to 30-100 endpoints, **splitting `openapi.yaml` into modular files** prevents painful Git merge conflicts!

## 1. Documenting 3 Auth Schemes Under `components/securitySchemes`

```yaml
components:
  securitySchemes:
    # 1. Safest for Web SPAs (Vue / React): HttpOnly Cookie!
    cookieAuth:
      type: apiKey
      in: cookie
      name: access_token
      description: JWT session stored safely in an HttpOnly; Secure; SameSite=Lax Cookie.

    # 2. For Mobile Native apps (Flutter / Kotlin / React Native) or CLIs:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
      description: Send `Authorization: Bearer <access_token>` header.

    # 3. For server-to-server / webhook integrations:
    apiKeyHeader:
      type: apiKey
      in: header
      name: X-API-Key
```

### Applying Auth to Endpoints

- **Single required scheme**:
  ```yaml
  security:
    - cookieAuth: []
  ```
- **Accept EITHER Web Cookie OR Mobile Bearer**:
  ```yaml
  security:
    - cookieAuth: []
    - bearerAuth: []
  ```
- **Public endpoints** (`/auth/login`, `/auth/register`, `/health`) when a global root `security:` is active: simply override with **`security: []`**!

## 2. Documenting Multipart Image Uploads (`PUT /profile`)

Use **`multipart/form-data`** with OpenAPI 3.1's `contentMediaType`:

```yaml
paths:
  /profile:
    put:
      tags: [Profile]
      operationId: updateProfile
      summary: Update profile name and upload avatar image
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
                  description: JPG/PNG/WebP image file (max 2 MB)
      responses:
        '200':
          description: Profile updated successfully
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

Both Swagger UI and Scalar automatically render `avatar` as a real **File Picker button**!

## 3. Splitting Large Specs into Multi-File Folders (Zero Merge Conflicts!)

When 50 endpoints live inside one 4,000-line `openapi.yaml`, concurrent PRs collide constantly. Organize cleanly into modular files:

```text
todo-api-spec/
├── openapi.yaml                  # Clean entry point (metadata + $ref links to paths/)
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

In root `openapi.yaml`, reference split files cleanly:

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

### Bundling Back into One Distributable File with `redocly bundle`

```bash
npx @redocly/cli bundle openapi.yaml -o dist/openapi.bundled.yaml
```

You get the best of both worlds: **conflict-free modular authoring** in Git, and **a single bundled `dist/openapi.bundled.yaml`** ready for hosting docs, mock servers, and code generators!

## Official Documentation References

- [OpenAPI 3.1 Security Schemes (`cookie`, `bearer`, `apiKey`)](https://swagger.io/docs/specification/v3_0/authentication/)
- [Redocly Multi-File OpenAPI & `bundle` Command](https://redocly.com/docs/cli/commands/bundle/)

## Challenges

### Challenge 1: Spot `OR` vs `AND` Logic in OpenAPI `security` Arrays!

Which form requires **EITHER** scheme (**OR**) and which requires **BOTH** (**AND**)?

```yaml
# Form A
security:
  - cookieAuth: []
  - apiKeyHeader: []

# Form B
security:
  - cookieAuth: []
    apiKeyHeader: []
```

<details>
<summary>Show solution</summary>

- **Form A (two separate `-` array entries)** means **OR**: either `cookieAuth` **OR** `apiKeyHeader` suffices.
- **Form B (one array entry with two keys)** means **AND**: the caller must provide `cookieAuth` **AND** `apiKeyHeader` together!

</details>

### Challenge 2: How Do You Make `/auth/login` Public When Global `security` Is Active?

If root `openapi.yaml` sets global `security: [ { cookieAuth: [] } ]`, how do you exempt `/auth/login`?

<details>
<summary>Show solution</summary>

Add **`security: []`** (an empty array) directly under the `post:` operation of `/auth/login` to override global auth for that single endpoint.

</details>

## Summary

- Document **`cookieAuth`** (Web SPA `HttpOnly`), **`bearerAuth`** (Mobile/CLI), and **`multipart/form-data`** file uploads cleanly.
- Split growing specs into `paths/` and `components/` folders and bundle them with **`npx @redocly/cli bundle`**.

Next: [Hosting Accessible Team Docs & Live Mock Servers (Swagger UI, Scalar, Docker Compose, & Stoplight Prism)](/en/blog/openapi-dasar-04-hosting-docs-swagger-scalar-prism-mock).
