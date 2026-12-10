---
title: "Hosting Accessible Team Docs & Live Mock Servers (Swagger UI, Scalar, Docker Compose, & Stoplight Prism)"
---

# Hosting Accessible Team Docs & Live Mock Servers (Swagger UI, Scalar, Docker Compose, & Stoplight Prism)

An `openapi.yaml` sitting on one laptop helps nobody! In this chapter we make your API docs **accessible to FE, BE, Mobile, and QA in any browser**, and spin up an automated **Mock API Server** so FE starts building screens today!

## 1. Run Docs + Mock Server Together via Docker Compose (Local or Internal Team Server)

Create `docker-compose.yml` in `todo-api-spec/`:

```yaml
services:
  # 1. Interactive Swagger UI -> open http://localhost:8081
  swagger-ui:
    image: swaggerapi/swagger-ui:latest
    container_name: todo-swagger-ui
    ports:
      - "8081:8080"
    environment:
      SWAGGER_JSON: /spec/openapi.yaml
    volumes:
      - ./dist/openapi.bundled.yaml:/spec/openapi.yaml:ro

  # 2. Stoplight Prism Mock Server -> FE points to http://localhost:4010/api/v1/...
  prism-mock:
    image: stoplight/prism:5
    command: mock -h 0.0.0.0 -p 4010 /spec/openapi.yaml
    container_name: todo-prism-mock
    ports:
      - "4010:4010"
    volumes:
      - ./dist/openapi.bundled.yaml:/spec/openapi.yaml:ro
```

Launch both:

```bash
npx @redocly/cli bundle openapi.yaml -o dist/openapi.bundled.yaml
docker compose up -d
```

Your entire team immediately gets two live services:
1. **Swagger UI** at **`http://localhost:8081`** (or your internal server IP) with interactive *Try it out*.
2. **Prism Mock Server** at **`http://localhost:4010`**: point `VITE_API_BASE_URL=http://localhost:4010/api/v1` in Vue/React/Flutter right now!

### Power Tricks in Stoplight Prism for Frontend Developers!

```bash
# 1. Normal 200 response using your OpenAPI examples!
curl http://localhost:4010/api/v1/todos

# 2. Simulate 401 Unauthorized to test login redirects in your FE app!
curl -H "Prefer: code=401" http://localhost:4010/api/v1/todos

# 3. Automatic request validation: sending a 2-char title (violating minLength: 3)
#    immediately returns 422/400 so FE catches contract bugs BEFORE BE even exists!
curl -X POST http://localhost:4010/api/v1/todos \
  -H "Content-Type: application/json" \
  -d '{"title": "ab"}'
```

## 2. Modern Swagger UI Alternative: Scalar (Single HTML File!)

Want Stripe-grade modern docs with Dark Mode, instant search, and auto-generated code samples (`fetch`, `axios`, `curl`, `Go`, `Dart`)? Create `public/index.html` using **Scalar**:

```html
<!doctype html>
<html lang="en">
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

Copy `dist/openapi.bundled.yaml` into `public/openapi.bundled.yaml` and preview locally:

```bash
npx serve public
```

## 3. Publish a Permanent Team URL (GitHub Pages / Cloudflare Pages / Vercel)

### Option A: Single Offline-Ready HTML via Redocly
```bash
npx @redocly/cli build-docs openapi.yaml -o public/redoc.html
```

### Option B: Auto-Publish `public/` (Scalar + `openapi.bundled.yaml`) to GitHub Pages
Push `todo-api-spec` to GitHub and wire the GitHub Actions workflow in Part 06 so **every merge to `main` automatically publishes updated docs in 30 seconds**!

> **Internal Security Note**: never publish confidential internal company specs to public GitHub Pages! Host them behind your **company VPN** (Docker `swagger-ui`/`nginx`) or protect them with **Cloudflare Access / SSO**!

## Official Documentation References

- [Scalar OpenAPI Reference Docs](https://guides.scalar.com/scalar/scalar-api-references)
- [Stoplight Prism Mock Server Guide](https://docs.stoplight.io/docs/prism/674b27b261c3c-overview)
- [Swagger UI Docker Image](https://swagger.io/docs/open-source-tools/swagger-ui/usage/installation/)

## Challenges

### Challenge 1: Simulate `404 Not Found` from Prism to Test Frontend Error States

You are building `TodoDetailView.vue` and want `GET /api/v1/todos/550e8400-e29b-41d4-a716-446655440000` to return `404` from Prism. Which header triggers it?

<details>
<summary>Show solution</summary>

Send **`Prefer: code=404`**:

```bash
curl -H "Prefer: code=404" http://localhost:4010/api/v1/todos/550e8400-e29b-41d4-a716-446655440000
```

Prism immediately serves the exact JSON defined in `$ref: '#/components/responses/NotFoundError'`!

</details>

### Challenge 2: Why Never Host Private Internal Company API Specs on Public GitHub Pages?

Explain the risk and name two safer hosting options for private APIs.

<details>
<summary>Show solution</summary>

An OpenAPI spec exposes every internal endpoint, payload schema, auth mechanism, and admin route, making attacker *reconnaissance* trivial. Keep internal docs behind a **private VPN** (Docker `swagger-ui`/`nginx`) or gated with **SSO/Access Control** (Cloudflare Access, GitHub Enterprise Private Pages, or an authenticated internal portal).

</details>

## Summary

- Run **Swagger UI** + **Stoplight Prism Mock Server** via Docker Compose so FE builds and tests error states (`Prefer: code=401/404`) before BE finishes.
- Publish modern interactive docs with **Scalar** (1 HTML file) or **Redocly** to GitHub Pages or your internal team portal.

Next: [Automatic Code Sync (Zero Mismatch): Generating FE TypeScript (`openapi-typescript`) & Go BE Servers (`oapi-codegen`)](/en/blog/openapi-dasar-05-codegen-fe-typescript-be-golang).
