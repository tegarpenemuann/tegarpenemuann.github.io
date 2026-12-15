---
title: "Introduction to Casbin from Scratch: AuthN vs AuthZ, PERM Metamodel, & Enforcer Architecture"
---

# Introduction to Casbin from Scratch: AuthN vs AuthZ, PERM Metamodel, & Enforcer Architecture

Early in an app's life, checking `if user.Role == "admin"` feels fast. The moment your product grows into multi-tenant workspaces, dynamic custom roles editable from an admin dashboard without redeploying, or explicit *deny-override* rules, scattered `if/else` checks across dozens of handlers quickly turn into a security nightmare!

In this **8-part step-by-step series**, you will master **[Casbin](https://casbin.org/)** from first principles, practice interactively in the **Casbin Online Editor (`editor.casbin.org`)**, tour **every supported access-control model** (ACL, RBAC, Multi-Tenant Domains, ABAC, RESTful, Deny-Override), and build a **complete project step by step** using **Go Clean Architecture (Gin + GORM + Viper + PostgreSQL + Docker)**!

## 1. Authentication (AuthN) vs Authorization (AuthZ)

Never conflate these two security layers:
- **Authentication (AuthN) - *"Who are you?"*:** Verifying identity (email/password login, JWT, OAuth 2.0, Google SSO). This is **NOT** Casbin's job!
- **Authorization (AuthZ) - *"What are you allowed to do?"*:** Deciding whether an already authenticated user (`alice`) may perform an action (`DELETE`) on a resource (`/api/v1/projects/42`) inside a specific tenant (`tenant_a`). **This is exactly what Casbin solves!**

## 2. What Is Casbin & How Does It Work?

**Casbin** is an ultra-fast open-source authorization library (supporting Go, Node.js, Java, Python, .NET, PHP, Rust) that decouples your **Access Control Model (`.conf`)** from your **Policy Data (CSV / PostgreSQL)** so you can evolve from ACL to Multi-Tenant RBAC without rewriting your business logic!

```mermaid
flowchart LR
    REQ["1. Incoming Check: Enforce(sub, obj, act)"] --> ENF["2. Casbin Enforcer (PERM Evaluator)"]
    MODEL["Model File (model.conf): P-E-R-M Rules"] --> ENF
    DB[("3. Adapter (PostgreSQL casbin_rule)")] <--> ENF
    WATCH["4. Watcher (Redis Pub/Sub Multi-Pod Sync)"] -.-> ENF
    ENF --> RES{"Decision: true (Allow) / false (Deny)"}
```

Three core building blocks:
1. **Enforcer:** In-memory engine evaluating `e.Enforce(sub, obj, act)` in microseconds.
2. **Adapter:** Storage layer for policies (a `.csv` file while learning, or a PostgreSQL `casbin_rule` table via **`gorm-adapter/v3`** in production!).
3. **Watcher (Optional Multi-Instance):** Keeps in-memory policies synchronized across multiple pods/containers (e.g., via Redis Pub/Sub).

## 3. Inside the PERM Metamodel (The Heart of Casbin!)

Everything in Casbin rests on a single clean abstraction called **PERM** (**P**olicy, **E**ffect, **R**equest, **M**atchers) declared in `model.conf`:

```ini
# 1. R (Request): The question sent into e.Enforce(...)
[request_definition]
r = sub, obj, act

# 2. P (Policy): The shape of rule rows stored in DB / CSV
[policy_definition]
p = sub, obj, act

# 3. Role (Optional, for RBAC): User-to-role inheritance links
[role_definition]
g = _, _

# 4. E (Effect): How to combine multiple matching policy rows
[policy_effect]
e = some(where (p.eft == allow))

# 5. M (Matchers): Boolean expression matching Request (r) against Policy (p)
[matchers]
m = g(r.sub, p.sub) && r.obj == p.obj && r.act == p.act
```

Read those 5 sections in plain English:
- **`r = sub, obj, act`**: We ask: *"Can subject (`sub`) perform action (`act`) on object (`obj`)?"*
- **`p = sub, obj, act`**: In DB we store permissions: `p, admin, /api/v1/orders, DELETE`.
- **`g = _, _`**: In DB we store role assignments: `g, alice, admin` (`alice` inherits all `admin` permissions).
- **`e = some(where (p.eft == allow))`**: If **at least 1** matching policy evaluates to `allow`, grant access (otherwise **deny by default**!).
- **`m = g(r.sub, p.sub) && r.obj == p.obj && r.act == p.act`**: Match when `r.sub` has role `p.sub`, objects match, and actions match!

## 4. When to Choose Casbin vs Simple `if role == "admin"`

| App Requirement | Plain `if/else` | Use **Casbin** |
|---|---|---|
| Only 2 fixed roles (`admin` & `user`) forever | Fine | Optional (overkill) |
| **Multi-Tenant / Workspaces** (different role per organization) | Gets messy fast | **Strongly recommended!** |
| Admins create **Custom Roles & Permission Matrices** via UI | Fragile & bug-prone | **Strongly recommended!** |
| Needs **RESTful URL Patterns** (`/api/v1/projects/:id`) + **Deny Override** | Error-prone | **Strongly recommended!** |

## 5. Official References

- [Casbin Official Documentation - How It Works (PERM Metamodel)](https://casbin.org/docs/how-it-works)
- [Casbin Go SDK Repository (`github.com/casbin/casbin`)](https://github.com/casbin/casbin)

---

## Mini Challenges

### Challenge 1: What Does `Default Deny` Mean in `[policy_effect]`?
If `casbin_rule` is completely empty and your code calls `e.Enforce("alice", "/api/v1/orders", "GET")` using `e = some(where (p.eft == allow))`, does it return `true` or `false`? Why is this crucial for security?

<details>
<summary>Show solution</summary>

It returns **`false` (Deny)**! Because zero `allow` policies matched, `some(where (p.eft == allow))` evaluates to `false`. This **Default Deny (Fail-Closed)** guarantee ensures that if a developer ships a new endpoint and forgets to register its policy, the endpoint stays safely locked instead of accidentally public!

</details>

### Challenge 2: Why Should Passwords & JWT Verification Never Live Inside Casbin?
A beginner tries storing user password hashes inside column `v3` of `casbin_rule` to handle login via Casbin. Why is that an anti-pattern?

<details>
<summary>Show solution</summary>

Casbin is built strictly for **Authorization (AuthZ)** and loads `casbin_rule` into RAM for ultra-fast `Enforce()` checks. Mixing **Authentication (AuthN)** credentials into `casbin_rule` breaks separation of concerns and risks exposing auth secrets inside policy caches. Always verify JWT/Sessions in an AuthN middleware first to extract `user_id`, then invoke Casbin!

</details>

---

**Next part:** [Part 2 - Complete Guide to the Casbin Online Editor (`editor.casbin.org`) & Live Simulations](/en/blog/casbin-dasar-02-panduan-casbin-editor-simulasi-live)
