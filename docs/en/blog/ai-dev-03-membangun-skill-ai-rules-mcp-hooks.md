---
title: "The Agent Skills Ecosystem: Authoring SKILL.md, Project Rules (AGENTS.md), MCP Servers, & Hooks"
---

# The Agent Skills Ecosystem: Authoring `SKILL.md`, Project Rules (`AGENTS.md`), MCP Servers, & Hooks

If you still repeat the same instructions (*"use strict TypeScript"*, *"use Tailwind v4"*, *"never put JWTs in `localStorage`"*) in every new AI session, you are leaving huge leverage on the table. Modern AI engineering codifies team standards via **Rules, Agent Skills (`SKILL.md`), MCP Servers, and Hooks**.

## 1. When to Use Rules, Skills, MCP, or Hooks?

| Mechanism | When It Activates | Primary Role | Real-World Example |
|---|---|---|---|
| **Project Rules (`AGENTS.md` / `CLAUDE.md`)** | **Always loaded** in every session for this repo | Compact repo constitution: stack, test/build commands, hard bans | *"Repo uses Go 1.24 + Gin + Postgres. Run `go test ./...` before finishing."* |
| **Agent Skill (`SKILL.md`)** | **On-demand** when its description matches the user's task | Deep specialized SOP / multi-step playbook | `db-query-audit`, `sprint-reporter`, `k6-loadtest-writer`, `pr-security-review` |
| **MCP Server** | When the agent needs live external data or actions | Standardized bridge between AI and external systems | Read-only Postgres MCP, Figma, GitHub, Linear, Context7 live docs |
| **Hooks** | **Deterministically** before/after tool calls | 100% reliable automation independent of LLM memory | Auto-run `prettier`/`gofmt` after edits; block `rm -rf` or force-push |

## 2. Anatomy of a High-Signal `SKILL.md` (Cross-Agent Standard)

The **Agent Skills (`SKILL.md`)** convention works across Antigravity, Claude Code, Codex, Cursor, and OpenCode. Place project skills under `.agents/skills/<skill-name>/SKILL.md` (or globally in `~/.agents/skills/`):

```markdown
---
name: api-security-guard
description: Audit and enforce REST API security standards (HttpOnly Cookie auth, input validation, anti-IDOR, rate limits). Use when building new endpoints or reviewing backend diffs.
---

# API Security Guard

Whenever creating, editing, or reviewing backend endpoints:

## 1. Mandatory Checklist
- **Auth & Sessions**: Web apps MUST use `HttpOnly; Secure; SameSite=Lax` Cookies. Never store JWTs in `localStorage`.
- **Anti-IDOR (Ownership Checks)**: Every `GET/PUT/DELETE` on user-owned rows MUST scope by `WHERE id = $1 AND user_id = $2` (taking `userID` from verified auth context, never from request body!).
- **SQL & Input Safety**: Always use parameterized queries, enforce string length bounds, and cap multipart upload bodies (`http.MaxBytesReader`).
- **CORS & Error Hygiene**: Never pair `AllowOrigins: ["*"]` with `AllowCredentials: true`. Never leak raw SQL stack traces in `500` responses.

## 2. Audit Output Format
Group findings by severity (`Critical`, `High`, `Medium`), cite exact file + line number, and provide a minimal patch.
```

### 3 Secrets to Writing Effective `SKILL.md` Files
1. **Laser-sharp `description` frontmatter**: coding agents decide whether to load a skill by reading `description`. State clearly *what it does* and *when to trigger it*!
2. **Concise, imperative, verifiable**: avoid 500-line essays! Stick to concrete checklists, good-vs-bad examples, and exact verification commands.
3. **Keep templates external**: store long templates or helper scripts in sibling folders (`templates/`, `scripts/`) so the agent reads them only when needed.

## 3. Must-Have Developer Skill Catalog

- **Architecture & Planning**: `spec-interviewer` (requirements & edge cases), `adr-writer` (architecture trade-offs).
- **Frontend**: `frontend-craft` (Tailwind v4 / Vue 3 / ReactTS + a11y standards), `browser-verifier` (visual + console checks in live Chromium).
- **Backend & DB**: `api-security-guard` (OWASP & anti-IDOR), `sql-index-advisor` (N+1 & B-Tree index tuning via `EXPLAIN ANALYZE`).
- **Testing & Quality**: `systematic-debugger` (repro -> root cause -> failing test -> fix), `minimal-diff` (anti-overengineering).
- **Reporting**: `dev-reporter` (Sprint Reports, Release Notes, Benchmark Reports, & Blameless Postmortems from real git/log data).

## 4. Connecting AI to Real Systems with MCP Servers

With **Model Context Protocol (MCP)**, you stop copy-pasting tickets and schemas manually:
- **Context7 / Docs MCP**: fetches up-to-date official library docs live (eliminating outdated API hallucinations).
- **Figma MCP**: reads design tokens, spacing, and layout specs directly from Figma files.
- **Database MCP (Read-Only!)**: inspects staging schemas and runs `EXPLAIN` to suggest optimal composite indexes.
- **GitHub / Linear / Notion MCP**: reads issues/PR feedback and drafts release notes or sprint updates directly.

> **MCP Security Rule**: always connect MCP servers with **least-privilege** credentials (e.g., `SELECT`-only staging DB accounts; never grant destructive production write access!).

## Official References & Further Reading

- [Agent Skills Open Standard (`agentskills.io`)](https://agentskills.io/)
- [Model Context Protocol (MCP) Architecture & Servers](https://modelcontextprotocol.io/docs/learn/architecture)

## Challenges

### Challenge 1: Why Not Dump Every Instruction Into `AGENTS.md`?

If your team has 15 deep playbooks (SQL tuning, k6 load testing, postmortems, mobile releases), what goes wrong if you paste all 3,000 lines into `AGENTS.md`?

<details>
<summary>Show solution</summary>

`AGENTS.md` loads on **every single session and turn**. Stuffing 3,000 lines of mostly irrelevant guides burns tokens, accelerates *context rot*, and buries critical rules. Moving task-specific workflows into dedicated **`SKILL.md`** files keeps baseline context tiny and loads specialized SOPs strictly on-demand!

</details>

### Challenge 2: Pick the Right Mechanism (Rules vs Skill vs MCP vs Hook)

Match each need to the best tool:
1. Auto-format every edited `.go` file with `gofmt`.
2. Connect AI to your team's Notion workspace to read PRDs.
3. A 6-step procedure for writing Blameless Incident Postmortems.
4. A repo-wide mandate to always use `pnpm` instead of `npm`.

<details>
<summary>Show solution</summary>

1. **Hook** (deterministic post-edit hook running `gofmt`).
2. **MCP Server** (Notion MCP server).
3. **Agent Skill (`SKILL.md`)** (loaded only when drafting a postmortem).
4. **Project Rules (`AGENTS.md`)** (concise global rule active in every session).

</details>

## Summary

- Use **Rules (`AGENTS.md`)** for short always-on repo laws, **Skills (`SKILL.md`)** for on-demand SOPs, **MCP** for live external tools, and **Hooks** for deterministic guardrails.
- Craft crisp `description` frontmatter and concise checklists so your skills trigger reliably every time.

Next: [Building Fullstack Apps with AI: Vertical Slice Workflow, Minimal Diff, & Design-to-Code](/en/blog/ai-dev-04-membangun-aplikasi-fullstack-vertical-slice).
