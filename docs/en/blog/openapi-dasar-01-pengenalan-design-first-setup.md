---
title: "Introduction to API Specs (OpenAPI 3.1 / Swagger): Why Design Before Coding, Design-First vs Code-First, & Beginner Setup"
---

# Introduction to API Specs (OpenAPI 3.1 / Swagger): Why Design Before Coding, Design-First vs Code-First, & Beginner Setup

Ever lived through classic team integration headaches?
- Frontend (FE) sits idle for a week waiting for Backend (BE) to finish endpoints.
- When you finally wire them together, BE returns `created_at` (snake_case) while FE expects `createdAt` (camelCase)!
- On validation errors, Login returns `{ "error": "..." }` while Todos returns `{ "message": "..." }`!

Every one of those issues disappears when your team agrees on an **API Specification (OpenAPI / Swagger)** **BEFORE writing application code**. In this **beginner-friendly 6-part step-by-step series**, we go from zero to live hosted interactive API Docs, an automated **Mock Server** so FE codes on Day 1, plus TypeScript FE & Go BE code generation!

## 1. OpenAPI vs Swagger: What Is the Difference?

Beginners often think OpenAPI and Swagger compete. In fact:
- **OpenAPI Specification (OAS 3.1)**: the **standard contract file format** (written in YAML or JSON, e.g. `openapi.yaml`).
- **Swagger**: a **suite of tools** (like **Swagger UI** and **Swagger Editor**) that reads `openapi.yaml` and renders an interactive docs page complete with *Try it out*! Today modern viewers like **Scalar** and **Redocly** read the exact same `openapi.yaml`.

## 2. Design-First vs Code-First: Which Fits Your Team?

| Dimension | Design-First (Best Before Developing!) | Code-First (e.g. `swaggo` in Go) |
|---|---|---|
| Workflow | Write `openapi.yaml` first -> FE/BE review -> parallel coding | Write BE code + doc comments -> generate Swagger |
| When can FE start? | **Day 1** (via Mock Server straight from `openapi.yaml`!) | Must wait for BE endpoints to be deployed |
| Contract review | Easy PR review on YAML before a single line of code is written | Drift often discovered late during integration |
| Best for | **New apps, parallel FE+BE+Mobile teams, public APIs** | Small internal APIs maintained by one fullstack dev |

## 3. Step-by-Step Beginner Workspace Setup (2 Minutes!)

Follow along step by step on your machine:

### Step 1: Create Your API Spec Folder
```bash
mkdir todo-api-spec
cd todo-api-spec
```

### Step 2: Install a VS Code Extension (Optional, Highly Recommended)
Open `todo-api-spec` in VS Code and install either free extension for autocomplete + live preview:
- **OpenAPI (Swagger) Editor** (42Crunch), or
- **Redocly** (real-time linting & side-by-side preview!).

### Step 3: Write Your First Valid `openapi.yaml`
Create `openapi.yaml` in the root of `todo-api-spec/`:

```yaml
openapi: 3.1.0
info:
  title: Todo App API
  version: 1.0.0
  description: Official API contract for Frontend, Mobile, and Backend teams.

servers:
  - url: http://localhost:4010/api/v1
    description: Mock Server (for FE before BE is ready)
  - url: http://localhost:8080/api/v1
    description: Local Backend Server

paths:
  /health:
    get:
      summary: Check server health
      description: Returns healthy API status for monitoring and sanity checks.
      responses:
        '200':
          description: Server is healthy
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

### Step 4: Validate Instantly from the Terminal!
With Node.js installed, run the official Redocly linter (zero permanent install needed):

```bash
npx @redocly/cli lint openapi.yaml
```

Seeing **`Woohoo! Your API description is valid.`** confirms your first OpenAPI 3.1 contract is 100% spec-compliant!

## Official Documentation References

- [OpenAPI Specification Official Docs (3.1.0)](https://spec.openapis.org/oas/latest.html)
- [Swagger Guide: What Is OpenAPI?](https://swagger.io/docs/specification/v3_0/about/)
- [Redocly CLI Documentation](https://redocly.com/docs/cli/)

## Challenges

### Challenge 1: Add a `GET /version` Endpoint to `openapi.yaml`

Add `/version` below `/health` returning HTTP `200` with JSON `{ "app": "todo-api", "version": "1.0.0" }`, including `example` values for both fields.

<details>
<summary>Show solution</summary>

```yaml
  /version:
    get:
      summary: Get active API version
      responses:
        '200':
          description: Active API version info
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

### Challenge 2: Why Does Design-First Speed Up FE + BE Delivery?

Briefly explain how Frontend starts shipping UI & state management on Day 1 without waiting for Backend databases or handlers.

<details>
<summary>Show solution</summary>

Once `openapi.yaml` is agreed upon, the team launches a **Mock Server** (Stoplight Prism) directly from the YAML and generates TypeScript types automatically. FE builds and tests the complete UI against exact contracted JSON responses while BE builds the real service in parallel. Integrating simply swaps `BASE_URL`!

</details>

## Summary

- **OpenAPI 3.1** is the contract format (`openapi.yaml`); **Swagger UI / Scalar / Redocly** render it into interactive docs.
- **Design-First** lets FE, Mobile, and BE move in parallel with zero field-name or error-shape surprises.

Next: [Step-by-Step Writing a Complete `openapi.yaml`: Paths, Parameters, Request Bodies, Schemas (`$ref`), & Standard Errors](/en/blog/openapi-dasar-02-menulis-openapi-yaml-step-by-step).
