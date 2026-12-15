---
title: "Complete Catalog of Casbin Access Control Models: ACL, RBAC, Multi-Tenant Domains, ABAC, RESTful, Deny-Override, & Hybrid"
---

# Complete Catalog of Casbin Access Control Models: ACL, RBAC, Multi-Tenant Domains, ABAC, RESTful, Deny-Override, & Hybrid

One of the most common beginner questions is: **"How many access control models exist in Casbin, and which one should I choose?"**

Because Casbin is built on the flexible **PERM Metamodel**, it supports **7 major model families** (plus variations) that you can use individually or combine! Let us walk through every single one with copy-pasteable `model.conf` snippets ready for [editor.casbin.org](https://editor.casbin.org/)!

## 1. Quick Map of the 7 Model Families in Casbin

| # | Casbin Model | Core Idea | Best Used For |
|---|---|---|---|
| **1** | **ACL** (Basic / Superuser) | Attach permissions directly to users (`alice -> data1 -> read`) | Small apps, direct file sharing, simple allowlists |
| **2** | **RBAC** (Basic / Hierarchical / Resource Roles) | Assign users to **Roles** (`g`), attach permissions to Roles | Most internal web apps & admin dashboards |
| **3** | **RBAC with Domains (Multi-Tenant)** | Scope roles & permissions per **Tenant/Workspace** (`dom`) | B2B SaaS (Slack, Notion, multi-branch ERPs) |
| **4** | **ABAC** (Attribute-Based) | Evaluate dynamic attributes on User/Object/Context (`r.obj.Owner == r.sub.ID`) | Ownership checks, business hours, approval amount limits |
| **5** | **RESTful** (`keyMatch2` + HTTP Methods) | Match dynamic URL routes `/api/v1/orders/:id` + `GET`/`POST` | REST API Backends (Gin, Echo, Fiber, Express, Spring) |
| **6** | **Deny-Override & Priority** | Add an `eft` column (`allow`/`deny`) where **`deny` always wins** | Blocking a specific user action without stripping their role |
| **7** | **Hybrid (RBAC + Domains + RESTful + Deny + Root)** | Combines the best of all worlds into 1 `model.conf`! | Modern production SaaS & enterprise APIs! |

---

## 2. Deep Dive & `model.conf` Snippets for Each Model

### Model 1: ACL (Access Control List) & ACL with Superuser
No roles (`[role_definition]` is omitted). Every policy row names a user directly:

```ini
[request_definition]
r = sub, obj, act

[policy_definition]
p = sub, obj, act

[policy_effect]
e = some(where (p.eft == allow))

[matchers]
# Basic ACL: m = r.sub == p.sub && r.obj == p.obj && r.act == p.act
# ACL with Superuser (root bypasses everything!):
m = (r.sub == p.sub && r.obj == p.obj && r.act == p.act) || r.sub == "root"
```

*Other ACL variations in Casbin docs:* **ACL without users** (`obj, act`) and **ACL without resources** (`sub, act`).

### Model 2: RBAC (Basic, Hierarchical, & Resource Roles)
Introduces **`[role_definition]`** (`g = _, _`). Need to group resources too (e.g., `invoice_01` belongs to `finance_docs`)? Add **`g2 = _, _`**!

```ini
[request_definition]
r = sub, obj, act

[policy_definition]
p = sub, obj, act

[role_definition]
g = _, _
g2 = _, _

[policy_effect]
e = some(where (p.eft == allow))

[matchers]
m = g(r.sub, p.sub) && g2(r.obj, p.obj) && r.act == p.act
```

*Sample Policy:* `g, alice, staff` + `g2, invoice_01, finance_docs` + `p, staff, finance_docs, read` -> `alice` can automatically read `invoice_01`!

### Model 3: RBAC with Domains (Multi-Tenant SaaS)
Every Request, Policy, and Grouping includes **`dom`** (Tenant / Organization / Branch):

```ini
[request_definition]
r = sub, dom, obj, act

[policy_definition]
p = sub, dom, obj, act

[role_definition]
g = _, _, _

[policy_effect]
e = some(where (p.eft == allow))

[matchers]
m = g(r.sub, p.sub, r.dom) && r.dom == p.dom && r.obj == p.obj && r.act == p.act
```

`alice` can be `admin` inside `tenant_a` (`g, alice, admin, tenant_a`) while only a `viewer` inside `tenant_b` (`g, alice, viewer, tenant_b`) with strict isolation!

### Model 4: ABAC (Attribute-Based Access Control) & ABAC Policy Rules (`eval`)
In ABAC, `r.sub` or `r.obj` are **Go structs** rather than plain strings, letting matchers inspect fields dynamically:

```ini
[request_definition]
r = sub, obj, act

[policy_definition]
p = sub_rule, obj, act

[policy_effect]
e = some(where (p.eft == allow))

[matchers]
# Example 1 (Owner check): m = r.sub == r.obj.Owner
# Example 2 (Dynamic policy rule with eval):
m = eval(p.sub_rule) && r.obj == p.obj && r.act == p.act
```

With `eval(p.sub_rule)`, business rules can live in your database, such as:
`p, r.sub.Department == "Finance" && r.sub.Level >= 3, /api/v1/disbursements, APPROVE`!

### Model 5: RESTful Model (`keyMatch2` & `regexMatch`)
Built specifically for REST APIs so you never list `/orders/1`, `/orders/2`, `/orders/3` individually:

```ini
[request_definition]
r = sub, obj, act

[policy_definition]
p = sub, obj, act

[policy_effect]
e = some(where (p.eft == allow))

[matchers]
m = r.sub == p.sub && keyMatch2(r.obj, p.obj) && regexMatch(r.act, p.act)
```

### Model 6: Deny-Override & Priority Model
By default Casbin policies only allow. What if `alice` holds the `editor` role (which allows `DELETE`), yet you need to **explicitly block** `alice` from deleting docs without revoking her entire `editor` role?

Add an **`eft`** column in `[policy_definition]` and set `[policy_effect]` to **Deny-Override**:

```ini
[request_definition]
r = sub, obj, act

[policy_definition]
p = sub, obj, act, eft

[role_definition]
g = _, _

[policy_effect]
# Allow IF at least 1 allow matches AND ZERO deny rules match!
e = some(where (p.eft == allow)) && !some(where (p.eft == deny))

[matchers]
m = g(r.sub, p.sub) && r.obj == p.obj && r.act == p.act
```

*Policy:*
```csv
p, editor, /api/v1/docs, DELETE, allow
p, alice, /api/v1/docs, DELETE, deny
g, alice, editor
```
`Enforce("alice", "/api/v1/docs", "DELETE")` evaluates to **`false`** (`deny` overrides `allow`!).

### Model 7: Production Hybrid Model (Used in Our Parts 4-7 Project!)
Combines **RBAC + Multi-Tenant Domains + RESTful (`keyMatch2`) + Deny-Override + Superadmin** in one clean `casbin_model.conf`:

```ini
[request_definition]
r = sub, dom, obj, act

[policy_definition]
p = sub, dom, obj, act, eft

[role_definition]
g = _, _, _

[policy_effect]
e = some(where (p.eft == allow)) && !some(where (p.eft == deny))

[matchers]
m = (g(r.sub, p.sub, r.dom) && (r.dom == p.dom || p.dom == "*") && keyMatch2(r.obj, p.obj) && (r.act == p.act || p.act == "*")) || r.sub == "superadmin"
```

## 3. Official References

- [Casbin Official Documentation - Supported Models Catalog](https://casbin.org/docs/supported-models)
- [Casbin Official Documentation - RBAC with Domains](https://casbin.org/docs/rbac-with-domains)
- [Casbin Official Documentation - ABAC & `eval()`](https://casbin.org/docs/abac)

---

## Mini Challenges

### Challenge 1: Choosing the Right Model for a Multi-Branch Retail App
An inventory platform has 20 store branches (`store_jkt`, `store_bdg`, etc.). Cashier A can edit stock in `store_jkt`, but only view stock in `store_bdg`. Additionally, you must be able to block one specific branch manager from `DELETE` without changing the role for all other branch managers. Which Casbin model fits best?

<details>
<summary>Show solution</summary>

Use the **Hybrid Model: RBAC with Domains (Multi-Tenant) + Deny-Override**!
- Each store branch becomes `dom` (`store_jkt`, `store_bdg`), so Cashier A gets `g, cashier_a, stock_editor, store_jkt` and `g, cashier_a, viewer, store_bdg`.
- To block one branch manager from deleting, add 1 explicit deny row: `p, mgr_b, store_bdg, /api/v1/stocks/:id, DELETE, deny` paired with `some(where (p.eft == allow)) && !some(where (p.eft == deny))`.

</details>

### Challenge 2: Security Caution When Using ABAC `eval()`
In Model 4 (ABAC), `eval(p.sub_rule)` evaluates an expression string loaded from the database. What security risk arises if regular users are allowed to enter arbitrary text into `sub_rule`?

<details>
<summary>Show solution</summary>

Accepting arbitrary user input into `eval(p.sub_rule)` introduces **Expression Injection** (an attacker could supply `true || ...` to bypass authorization, or craft heavy expressions for DoS!). Restrict `sub_rule` to curated, developer/superadmin-validated presets only.

</details>

---

**Previous part:** [Part 2 - Complete Guide to the Casbin Online Editor](/en/blog/casbin-dasar-02-panduan-casbin-editor-simulasi-live) | **Next part:** [Part 4 - Step-by-Step Casbin Project (1/4): Environment, Go Clean Architecture, Docker Postgres, Viper Nested Struct, & `casbin_model.conf`](/en/blog/casbin-dasar-04-step-by-step-setup-project-go-clean-arch-viper-docker)
