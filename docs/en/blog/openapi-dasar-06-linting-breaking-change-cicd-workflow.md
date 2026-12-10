---
title: "Team Contract Governance: Linting (Redocly), Breaking-Change Detection (oasdiff), & GitHub Actions CI/CD"
---

# Team Contract Governance: Linting (`Redocly`), Breaking-Change Detection (`oasdiff`), & GitHub Actions CI/CD

Writing an API spec on Day 1 is easy; the real win is **keeping it clean, free of accidental breaking changes, and automatically published for months**. In this final part we automate everything with GitHub Actions!

## 1. Team Linting Rules (`redocly.yaml`)

Create `redocly.yaml` in your repo root so every PR modifying `openapi.yaml` enforces consistent quality:

```yaml
extends:
  - recommended

rules:
  # Require summary & unique operationId on every endpoint (essential for codegen!)
  operation-summary: error
  operation-operationId: error
  operation-operationId-unique: error

  # Encourage documenting 4xx errors so FE knows exact error payloads
  operation-4xx-response: warn

  # Catch orphaned unused schemas
  no-unused-components: warn
```

Test locally:

```bash
npx @redocly/cli lint openapi.yaml
```

## 2. Automated Breaking-Change Detection with `oasdiff`

What if a backend developer deletes `description` or changes `id` from `string` to `integer` in `openapi.yaml` without warning mobile engineers whose app is already live on the App Store?

Open-source **`oasdiff`** compares your PR spec against `main` and **fails CI immediately** on any breaking change:

```bash
docker run --rm -t -v "${PWD}:/data" tufin/oasdiff breaking /data/base-openapi.yaml /data/dist/openapi.bundled.yaml --fail-on ERR
```

Examples `oasdiff` catches automatically:
- `ERR [response-property-removed]`: removing a response field used by existing clients!
- `ERR [request-property-became-required]`: adding a mandatory request field without a default!
- `ERR [response-property-type-changed]`: changing `string` -> `integer`!

## 3. Complete GitHub Actions Pipeline: Lint + Breaking Check + Auto-Publish Docs!

Create `.github/workflows/api-docs.yml`. Every PR runs lint + breaking-change checks, and every merge to `main` builds and publishes fresh **Scalar** docs straight to **GitHub Pages**!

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

## 4. Daily Team Workflow (5-Step Cheat Sheet!)

1. **Design**: BE & FE align for 15 minutes -> open a PR updating `openapi.yaml`.
2. **Automated Gate**: GitHub Actions runs `redocly lint` + `oasdiff breaking`.
3. **Review & Merge**: FE, BE, and QA approve -> live Scalar/Swagger docs URL updates automatically!
4. **Parallel Build**:
   - FE runs `npm run gen:api` + **Prism Mock Server** (`docker compose up`) -> ships UI immediately!
   - BE runs `oapi-codegen` -> implements handlers + DB!
5. **Seamless Integration**: once BE deploys, FE switches `BASE_URL` from Prism (`:4010`) to BE (`:8080`)!

## Official Documentation References

- [Redocly Lint Configuration (`redocly.yaml`)](https://redocly.com/docs/cli/configuration/)
- [oasdiff: OpenAPI Breaking Change Detector](https://github.com/tufin/oasdiff)
- [GitHub Pages Deployment with Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Challenges

### Challenge 1: Classify Breaking vs Non-Breaking Changes in `openapi.yaml`

Classify each change:
1. Adding a new optional `avatar_url` field to `GET /profile` response.
2. Adding a new mandatory field (`required: [phone]`) to `POST /auth/register` request.
3. Removing `description` from `GET /todos` response.

<details>
<summary>Show solution</summary>

1. **Non-Breaking (Safe)**: older clients simply ignore the new response field.
2. **Breaking Change!**: older mobile apps that never send `phone` immediately fail registration with `400`!
3. **Breaking Change!**: existing clients reading `todo.description` receive `undefined` or crash!

</details>

### Challenge 2: How Do You Roll Out a Breaking API Redesign Without Breaking Older Mobile Apps?

What safe versioning strategy should a team follow when an endpoint payload must change drastically?

<details>
<summary>Show solution</summary>

Introduce **API Versioning** (create `/api/v2/todos` while keeping `/api/v1/todos` alive during migration and marking `v1` with `deprecated: true` in `openapi.yaml`), retiring `v1` only once traffic metrics confirm older app versions have upgraded!

</details>

## Series Wrap-Up

Congratulations! You have completed all 6 parts of **Step-by-Step API Specs & OpenAPI 3.1 (Swagger) for Beginners**:
- **Contract Design**: Design-First vs Code-First, complete `openapi.yaml` (`paths`, `$ref`, `operationId`, standard errors), Auth (`HttpOnly` Cookies & Bearer JWT), Multipart Uploads, and modular multi-file bundling (`redocly bundle`).
- **Accessible Docs & Parallel Dev**: **Swagger UI**, **Scalar**, **Stoplight Prism Mock Server** via Docker Compose, plus FE (`openapi-typescript`) & Go BE (`oapi-codegen`) code generation.
- **CI/CD Governance**: Automated linting (`redocly lint`), breaking-change gating (`oasdiff`), and auto-published GitHub Pages docs.

Back to [Blog Index](/en/blog/).
