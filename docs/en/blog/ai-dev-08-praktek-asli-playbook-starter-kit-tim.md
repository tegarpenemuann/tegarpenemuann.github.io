---
title: "Real-World Starter Kit: Building Your Team's .agents/ Playbook (Rules + 4 Custom Skills + Compound Engineering)"
---

# Real-World Starter Kit: Building Your Team's `.agents/` Playbook (Rules + 4 Custom Skills + Compound Engineering)

Theory alone will not speed up your team tomorrow morning. In this final part you get a **copy-paste AI Playbook Starter Kit** ready for any repository today: 1 `AGENTS.md` + 4 core `SKILL.md` playbooks (Designing, Building Safely, Reporting, & Pre-PR Auditing), plus the **Compound Engineering** loop!

## 1. Playbook Folder Structure Inside Your Repository

Commit this directory straight to Git so every teammate (and every coding agent they use!) shares identical standards automatically:

```text
my-fullstack-repo/
├── AGENTS.md                                      # Repo constitution (always active)
└── .agents/
    └── skills/
        ├── spec-interviewer/
        │   └── SKILL.md                           # Skill 1: Feature & architecture design
        ├── fullstack-guard/
        │   └── SKILL.md                           # Skill 2: Safe, clean vertical-slice coding
        ├── dev-reporter/
        │   └── SKILL.md                           # Skill 3: Sprint Reports, Release Notes, RCAs
        └── pr-audit/
            └── SKILL.md                           # Skill 4: Security, Big O, & Test audit
```

## 2. `AGENTS.md` (Concise Always-On Project Constitution)

```markdown
# Project Rules (AGENTS.md)

## Tech Stack
- Backend: Go 1.24 + Gin + GORM + PostgreSQL (Clean Architecture in `backend/`)
- Frontend: Vue 3 (`<script setup lang="ts">`) + Pinia + Tailwind CSS v4 (`frontend/`)

## Mandatory Verification Commands
- Backend tests: `cd backend && go test ./...`
- Frontend tests & build: `cd frontend && npm run test:unit && npm run build`

## Hard Constraints
1. **Auth Security**: Web apps MUST use `HttpOnly; Secure; SameSite=Lax` Cookies. NEVER store JWTs in `localStorage`.
2. **Minimal Diff**: Touch only files required for the current task. Never install new packages without explicit approval.
3. **Objective Verification**: Never claim completion until test & build commands exit with code 0.
4. **Zero Fabricated Metrics**: Reports and benchmarks must cite real `git log`, server logs, or tool outputs; mark missing figures `[NEEDS CONFIRMATION]`.
```

## 3. 4 Ready-to-Use Custom Skills (`.agents/skills/*/SKILL.md`)

### Skill 1: `.agents/skills/spec-interviewer/SKILL.md` (Designing Software)

```markdown
---
name: spec-interviewer
description: Structured interview to design new features, PRDs, ERDs, Mermaid diagrams, and ADRs before coding. Use whenever planning a new app or complex feature.
---

# Spec Interviewer & Architect

1. Do not write implementation code until the spec is approved.
2. Ask 4-6 sharp questions covering business rules, edge cases (concurrency, authorization, failures), and Non-Goals.
3. Synthesize answers into a concise spec containing:
   - Goals & Non-Goals
   - Database schema + recommended indexes (Mermaid ERD)
   - API contract (endpoints, payloads, error codes)
   - Mermaid Sequence Diagram for happy path + failure path
   - Ordered Vertical Slices for incremental delivery.
```

### Skill 2: `.agents/skills/fullstack-guard/SKILL.md` (Building Software)

```markdown
---
name: fullstack-guard
description: Fullstack Vertical Slice standards (Go + Vue/React + DB) enforcing minimal diffs, DTO sync, and full build/test verification.
---

# Fullstack Implementation Guard

1. Read 1 canonical reference file in the repo before creating new files to match conventions.
2. Keep frontend TypeScript interfaces 100% synced with backend JSON DTO tags.
3. Scope every user-owned DB query by authenticated `user_id` from auth context (anti-IDOR).
4. Add unit tests for happy path + at least 2 edge cases.
5. Run tests and production build, fixing until exit code 0 with zero warnings.
```

### Skill 3: `.agents/skills/dev-reporter/SKILL.md` (Creating Reports & Docs)

```markdown
---
name: dev-reporter
description: Draft Weekly/Sprint Reports, Release Notes, Performance Benchmark Reports (Before/After), and Blameless Incident Postmortems (RCA) strictly from real git/log/metric inputs.
---

# Developer & Engineering Reporter

1. Gather ground-truth inputs first (`git log`, `git diff --stat`, k6 outputs, or raw incident logs).
2. Never fabricate metrics, timestamps, or impact counts. Use `[NEEDS CONFIRMATION]` for missing facts.
3. Tailor tone to the audience:
   - PM/Stakeholders: emphasize business impact, risks, and dates (avoid low-level jargon).
   - Engineering/DevOps: call out breaking changes, DB migrations, env vars, and rollback steps.
   - Postmortem: keep it strictly blameless SRE style (Timeline, 5 Whys, Preventive Action Items).
```

### Skill 4: `.agents/skills/pr-audit/SKILL.md` (Pre-Merge Audit)

```markdown
---
name: pr-audit
description: Audit git diff as a Senior Security & Performance Reviewer before opening a Pull Request.
---

# Pre-PR Security & Performance Audit

Inspect `git diff main...HEAD` across 4 axes:
1. **Security (OWASP)**: SQL injection, IDOR, hardcoded secrets, CORS `*` + credentials, `localStorage` tokens, XSS.
2. **Performance & Big O**: `O(n^2)` nested loops, `.find()`/`.includes()` inside loops, N+1 DB queries, missing indexes.
3. **Reliability**: swallowed errors, leaked timers/listeners/blob URLs, race conditions.
4. **Testability**: confirm new business logic has matching unit tests.

Output a prioritized table (`BLOCKER`, `WARNING`, `INFO`) with file, line number, and minimal fix suggestion.
```

## 4. The Compound Engineering Loop: Make Your AI Smarter Every Week!

Top AI-native teams follow one compounding habit:
- **Every time you correct your coding agent** (e.g., *"Use `HttpOnly` cookies, not `localStorage`"* or *"Quote YAML descriptions containing `: `"*):
- **Never let that lesson vanish when the chat closes!** Add 1 crisp bullet to `AGENTS.md` or the matching `SKILL.md` immediately.
- Within a month, AI inside your repository operates like a seasoned Senior Engineer who already knows every footgun, convention, and architectural rule of your codebase!

## Official References & Further Reading

- [AGENTS.md Open Convention](https://agents.md/)
- [Agent Skills Specification (`agentskills.io`)](https://agentskills.io/)

## Challenges

### Challenge 1: Design One Custom `SKILL.md` Tailored to Your Daily Job

Pick one recurring weekly task (e.g., zero-downtime PostgreSQL migrations, OpenAPI doc sync, or daily client status updates) and draft its frontmatter (`name`, `description`) plus 4 concrete checklist steps!

<details>
<summary>Show solution</summary>

Example **Zero-Downtime DB Migration Skill**:

```markdown
---
name: safe-db-migration
description: Author production-safe PostgreSQL SQL migrations (zero-downtime, non-blocking indexes, verified down rollback scripts).
---

# Safe DB Migration Checklist
1. Every new index on large tables MUST use `CREATE INDEX CONCURRENTLY`.
2. Never run `ALTER TABLE ... ADD COLUMN ... NOT NULL` without a `DEFAULT` or expand-contract rollout.
3. Always provide a matching `.down.sql` rollback migration.
4. Test both `up` and `down` migrations against local Docker PostgreSQL before committing.
```

</details>

### Challenge 2: Why Commit `AGENTS.md` and `.agents/skills/` to Git Instead of Putting Them in `.gitignore`?

What team-wide benefit comes from version-controlling your AI playbook alongside application source code?

<details>
<summary>Show solution</summary>

Committing `.agents/` ensures every engineer (including day-one hires!) inherits the exact same architectural guardrails, security checklists, and report templates automatically. Rule updates go through Pull Requests just like code, keeping team standards synchronized.

</details>

## Series Wrap-Up

Congratulations! You have completed all 8 parts of **AI Engineering & Agent Skills for Developers in the Vibecoding Era**:
- **Mindset & Design**: Context Engineering, anti-*AI slop*, Spec Interviews, PRDs + Non-Goals, Mermaid Diagrams, & ADRs.
- **Customization & Execution**: Project Rules (`AGENTS.md`), Agent Skills (`SKILL.md`), MCP Servers, Hooks, Vertical Slices, Minimal Diff, Systematic Debugging, Test Matrices (Unit + k6), & Security/Big O Audits.
- **Reporting & Automation**: Sprint Reports, Release Notes, Benchmark Reports, Blameless Postmortems, Atomic Commits/PRs, Parallel Subagents, and a complete **`.agents/` Playbook Starter Kit**.

Back to [Blog Index](/en/blog/).
