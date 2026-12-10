---
title: "Building Fullstack Apps with AI: Vertical Slice Workflow, Minimal Diff, & Design-to-Code"
---

# Building Fullstack Apps with AI: Vertical Slice Workflow, Minimal Diff, & Design-to-Code

Execution is where vibecoding succeeds or spirals into chaos. Most messy AI projects fail because someone asked for 15 features in one giant prompt. In this chapter we practice the **Vertical Slice Workflow**, **Minimal Diff Discipline**, and **Browser Visual Verification**.

## 1. The Vertical Slice Workflow: Ship Fast Without Chaos

Never prompt: *"Build all 8 database tables, 20 endpoints, and 12 dashboard views right now."*
Instead, build in **Vertical Slices**: thin, end-to-end working increments (**DB Migration -> Backend Endpoint -> Frontend Page -> Test -> Build Check**):

```text
Slice 1: Project scaffold + Health Check + DB connection (Verify: curl 200)
Slice 2: Auth Register + Login (HttpOnly Cookie) + Frontend Guard (Verify: auth tests pass)
Slice 3: Todo CRUD (List + Create + Toggle + Delete) + UI (Verify: live E2E flow in browser)
Slice 4: Multipart Avatar Upload + Live Preview (Verify: upload & render cleanly)
Slice 5: Polish, k6 Load Test, & Dockerize
```

Why Vertical Slices dominate:
- **Easy human review**: each slice touches 4-8 files, reviewable in 3 minutes.
- **Instant contract feedback**: JSON mismatches between Go backend and Vue/React frontend show up immediately in Slice 2 instead of after 40 files!
- **Safe Git checkpoints**: commit every verified slice so rolling back a bad turn takes 1 second.

## 2. Minimal Diff Discipline (Anti-Overengineering)

Left unconstrained, LLMs love to "helpfully" refactor unrelated files, invent extra abstraction layers, or add unnecessary npm dependencies.

Add **Minimal Diff** guardrails to your task prompt or `SKILL.md`:

```text
Implementation rules for this task:
- Edit ONLY files strictly required for the Todo status filter feature.
- Do NOT refactor unrelated existing code so git diff stays clean.
- Do NOT install new npm/Go dependencies without asking first.
- If you spot an unrelated bug, note it briefly at the end without editing it yet.
```

## 3. Keeping Fullstack Contracts 100% Synced (Backend <-> Frontend)

The #1 fullstack AI bug is field naming drift (backend serializes `created_at` snake_case while frontend reads `createdAt` camelCase!).

Fix it permanently:
1. Treat **Backend DTOs / OpenAPI Swagger** as the single source of truth.
2. Always point the agent directly at the backend DTO file when building frontend code:
   *"Read the response structs in `internal/delivery/http/dto/todo_dto.go`, then build matching TypeScript interfaces and Axios calls in `frontend/src/services/todoService.ts`."*

## 4. Design-to-Code & Live Browser Verification

Prevent generic or broken UI layouts with two simple habits:
1. **Establish Design Tokens upfront** (brand palette, spacing, radii, Dark Mode tokens in Tailwind v4 `@theme` or CSS variables).
2. **Verify live in a real browser** (Browser Subagent / Chrome DevTools MCP / Playwright):
   - Open `localhost:5173` at desktop (`1280px`) and mobile (`375px`) viewports.
   - Confirm **0 Browser Console errors** and **0 failed network requests (4xx/5xx)**.
   - Click through real interactive flows (form submit, empty state, loading state).

## Official References & Further Reading

- [Martin Fowler: Vertical Slice Architecture](https://martinfowler.com/bliki/VerticalSlice.html)
- [Playwright / Browser Automation for Verification](https://playwright.dev/docs/intro)

## Challenges

### Challenge 1: Break an "Expense Tracker" App into 4 Vertical Slices

You are building an Expense Tracker (Auth, Categories, Income/Expense Transactions, Monthly Summary Charts) with AI. Outline 4 ordered Vertical Slices with a verification check for each.

<details>
<summary>Show solution</summary>

1. **Slice 1 (Foundation & Auth)**: Project setup + Docker Postgres + Register/Login `HttpOnly` Cookie + Protected Route -> *Verify*: login succeeds, reload stays logged in, `go test` & `npm run build` green.
2. **Slice 2 (Core Transactions CRUD)**: `transactions` table + CRUD API + list/create UI -> *Verify*: create/edit/delete persists in DB and updates UI cleanly.
3. **Slice 3 (Categories, Month Filter, & Totals)**: Category FK + monthly `SUM` aggregation query + filter controls -> *Verify*: income/expense totals match DB rows.
4. **Slice 4 (Monthly Chart & CSV Export)**: Trend summary endpoint + chart UI + CSV download -> *Verify*: inspect desktop & mobile viewports in browser with 0 console errors.

</details>

### Challenge 2: Why Commit to Git After Every Verified Vertical Slice?

What practical safety net do per-slice commits give you when working with coding agents?

<details>
<summary>Show solution</summary>

Every verified commit acts as a **clean save point**. If the next slice goes off the rails or introduces tangled edits, a single `git restore` returns your repo to a known-good state in one second without losing prior progress.

</details>

## Summary

- Deliver features in **small Vertical Slices** (DB -> API -> UI -> Test -> Commit), never monolithic prompts.
- Enforce **Minimal Diff**, derive frontend types straight from backend DTOs, and verify UIs live in a browser.

Next: [Systematic Debugging, Automated Testing (Unit/E2E/k6), & Security Audits with AI](/en/blog/ai-dev-05-debugging-testing-security-audit-ai).
