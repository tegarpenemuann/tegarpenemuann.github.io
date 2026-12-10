---
title: "Designing Apps with AI: Spec Interviews, PRDs, ERDs, Mermaid Diagrams, & Architecture Decision Records (ADRs)"
---

# Designing Apps with AI: Spec Interviews, PRDs, ERDs, Mermaid Diagrams, & Architecture Decision Records (ADRs)

One hour of structured design with AI saves **three days of refactoring**! The costliest mistake in vibecoding is jumping straight into code while requirements are still fuzzy. In this chapter we walk through designing software end-to-end with AI: **Spec Interviews**, **PRDs**, **ERDs & Indexes**, **Mermaid Diagrams**, and **ADRs**.

## 1. Technique #1: The Spec Interview (Have AI Interview You!)

Instead of letting AI guess missing rules, flip the table: **ask AI to act as a Principal Architect interviewing you** to surface hidden edge cases before writing a single line of code!

```text
I want to design an internal Meeting Room Booking app for 300 employees.
DO NOT write code yet.
Interview me one question at a time (up to 6 sharp questions) to clarify:
- Business rules & scheduling conflicts (double booking / timezones)
- Permissions & approvals
- Notifications & cancellations
- Scale & stack constraints (Go + PostgreSQL + Vue 3)
Once answered, synthesize everything into a concise technical spec.
```

You will be amazed how many subtle production bugs this catches upfront (e.g., *"What if two users book 10:00 AM at the exact same millisecond? Use a PostgreSQL Exclusion Constraint or `SELECT ... FOR UPDATE`?"*).

## 2. Turning Interview Answers into an Executable PRD & API Contract

Save the finalized spec in `docs/specs/booking-spec.md`:

```markdown
## 1. Goals & Scope
- Users can check room availability by date and book slots with zero double bookings.
- Non-goals (v1): two-way Google Calendar sync (deferred to v2).

## 2. Business Rules & Edge Cases
- Booking duration: minimum 30 minutes, maximum 4 hours.
- Anti double-booking enforced at the database layer (PostgreSQL `btree_gist` exclusion constraint).
- Only the booking creator or an `admin` can cancel a reservation.

## 3. Core API Contract
- `GET /api/v1/rooms?date=2026-12-10` -> room list + reserved slots
- `POST /api/v1/bookings` -> `{ room_id, start_at, end_at, title }` -> `201` or `409 Conflict`
- `DELETE /api/v1/bookings/:id` -> `204` or `403 Forbidden`
```

## 3. Designing Database Schemas (ERD) & Flows with Mermaid

Visual diagrams expose design flaws in seconds. Ask AI to produce **Mermaid diagrams** (rendered natively by GitHub, GitLab, Notion, and VitePress!):

```text
Based on docs/specs/booking-spec.md, generate:
1. A Mermaid ERD with column types, Primary Keys, Foreign Keys, and recommended Composite Indexes.
2. A Mermaid Sequence Diagram for POST /api/v1/bookings including the 409 conflict path.
```

Sample output your team can review in 60 seconds:

```mermaid
sequenceDiagram
  participant U as User (Vue 3)
  participant API as Go API
  participant DB as PostgreSQL

  U->>API: POST /api/v1/bookings (room_id, start, end)
  API->>API: Validate duration & HttpOnly Cookie auth
  API->>DB: INSERT bookings (Exclusion Constraint active)
  alt No overlapping slot
    DB-->>API: Row created
    API-->>U: 201 Created
  else Overlapping slot (exclusion violation)
    DB-->>API: Error 23P01
    API-->>U: 409 Conflict ("Room already booked")
  end
```

## 4. Writing Architecture Decision Records (ADRs) with AI

For high-stakes technical trade-offs (*"RabbitMQ vs Kafka?"*, *"Redis sessions vs HttpOnly JWT?"*), have AI draft an objective **ADR**:

```text
Draft Architecture Decision Record (ADR-004) for:
"Choosing PostgreSQL Exclusion Constraints vs Redis Distributed Locks to prevent double room bookings."
Include: Context, Options Considered (Pros/Cons table), Decision, Consequences, and Risks.
```

> **Design Red-Teaming Trick**: right after AI generates your design, reply: *"Now act as a skeptical Principal SRE and Security Auditor. Find 5 failure modes, database bottlenecks, or security flaws in the design above!"*

## Official References & Further Reading

- [Mermaid Official Documentation (Flowcharts, Sequence, ERDs)](https://mermaid.js.org/intro/)
- [Architecture Decision Records (ADR) Organization](https://adr.github.io/)

## Challenges

### Challenge 1: Write a Red-Team Prompt for a Flash Sale Architecture

You just drafted a Flash Sale architecture with AI (Go + Redis + Postgres). Write a short prompt forcing AI to stress-test concurrency, overselling, and crash recovery.

<details>
<summary>Show solution</summary>

```text
Act as a skeptical Principal SRE and Security Engineer.
Red-team the Flash Sale spec in docs/specs/flashsale.md and identify at least 5 critical failure modes covering:
1. Race conditions / overselling when 500 buyers click checkout in the same millisecond.
2. Inventory drift between Redis and PostgreSQL if a worker crashes mid-order.
3. Duplicate orders / bots (idempotency keys & rate limits).
4. DB connection pool exhaustion or cache stampede.
For each risk, propose a concrete mitigation verifiable via a k6 load test.
```

</details>

### Challenge 2: Why Is a "Non-Goals" Section Critical in AI Specs?

What happens if you omit *Non-Goals* from `spec.md` before handing it to a coding agent?

<details>
<summary>Show solution</summary>

Without explicit *Non-Goals*, coding agents frequently suffer from *scope creep* (inventing unrequested bonus features like email templates, analytics dashboards, or premature generic abstractions), inflating diffs and bug surface area. *Non-Goals* draw a firm boundary line.

</details>

## Summary

- Start significant features with **Spec Interview** -> **PRD + Non-Goals** -> **Mermaid Diagrams (ERD + Sequence)** -> **ADR**.
- Always **Red-Team** AI-generated designs before writing implementation code.

Next: [The Agent Skills Ecosystem: Authoring `SKILL.md`, Project Rules (`AGENTS.md`), MCP Servers, & Hooks](/en/blog/ai-dev-03-membangun-skill-ai-rules-mcp-hooks).
