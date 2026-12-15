---
title: "Complete Guide to the Casbin Online Editor (editor.casbin.org): Panels, Model Gallery, & Live Simulations"
---

# Complete Guide to the Casbin Online Editor (`editor.casbin.org`): Panels, Model Gallery, & Live Simulations

Before writing a single line of Go, the fastest way to make Casbin **click in 15 minutes** is the free **[Casbin Online Editor (`https://editor.casbin.org`)](https://editor.casbin.org/)**!

Inside this interactive browser playground, you can craft `model.conf`, test `policy.csv` rules, inspect **role inheritance graphs**, and verify dozens of request edge cases in real time before bringing them into your Go codebase!

## 1. Understanding the 4 Panels in `editor.casbin.org`

```mermaid
flowchart TD
    G["Dropdown: Select Your Model (ACL, RBAC, ABAC, Domains, RESTful Templates)"] --> M["Panel 1: Model (.conf) - PERM Rules"]
    M --> R["Button: RUN THE TEST"]
    P["Panel 2: Policy (.csv) - p & g Rows"] --> R
    Q["Panel 3: Request - Test Cases (sub, obj, act)"] --> R
    R --> O["Panel 4: Enforcement Result (true / false + Matched Policy Row!)"]
```

Here is what each panel does:
1. **Model Panel (Top Left):** Define your **PERM** blocks (`[request_definition]`, `[policy_definition]`, `[role_definition]`, `[policy_effect]`, `[matchers]`). Use the **Select your model** dropdown above it to load official templates instantly!
2. **Policy Panel (Top Right):** Enter CSV policy rows:
   - Lines starting with **`p,`** declare permissions (e.g., `p, admin, /orders, DELETE`).
   - Lines starting with **`g,`** declare role assignments (e.g., `g, alice, admin`).
   - Lines starting with **`g2,`** group resources (used in *RBAC with Resource Roles*).
3. **Request Panel (Bottom Left):** Enter test requests (1 line = 1 `Enforce(...)` call):
   ```text
   alice, /orders, DELETE
   bob, /orders, DELETE
   ```
4. **Enforcement Result Panel (Bottom Right):** Click **RUN THE TEST** to see **`true` (green)** or **`false` (red)** for every request! Toggle **Show reason / explain** to see *which exact policy row* triggered the decision!

## 2. Live Lab 1: Simulating Hierarchical RBAC in Casbin Editor

Open [https://editor.casbin.org](https://editor.casbin.org/) and paste the following into the 3 panels:

**Model Panel:**
```ini
[request_definition]
r = sub, obj, act

[policy_definition]
p = sub, obj, act

[role_definition]
g = _, _

[policy_effect]
e = some(where (p.eft == allow))

[matchers]
m = g(r.sub, p.sub) && r.obj == p.obj && r.act == p.act
```

**Policy Panel:**
```csv
p, viewer, report, read
p, editor, report, write
p, manager, report, approve

# Role Hierarchy:
# manager inherits editor, and editor inherits viewer!
g, editor, viewer
g, manager, editor

# User-to-Role Assignments:
g, budi, viewer
g, siti, manager
```

**Request Panel:**
```text
budi, report, read
budi, report, approve
siti, report, read
siti, report, write
siti, report, approve
```

Click **RUN THE TEST** and inspect the output:
- `budi, report, read` -> **`true`**
- `budi, report, approve` -> **`false`**
- `siti, report, read` -> **`true`** (automatically inherited via `siti -> manager -> editor -> viewer`!)
- `siti, report, write` -> **`true`**
- `siti, report, approve` -> **`true`**

## 3. Live Lab 2: Testing Multi-Tenant (Domains) + RESTful URLs + Superuser

Now level up to a real SaaS authorization pattern right inside Casbin Editor:

**Model Panel:**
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
m = g(r.sub, p.sub, r.dom) && r.dom == p.dom && keyMatch2(r.obj, p.obj) && regexMatch(r.act, p.act) || r.sub == "superadmin"
```

**Policy Panel:**
```csv
p, admin, tenant_a, /api/v1/projects/:id, (GET)|(PUT)|(DELETE)
p, viewer, tenant_b, /api/v1/projects/:id, GET

# alice is admin in tenant_a, BUT only a viewer in tenant_b!
g, alice, admin, tenant_a
g, alice, viewer, tenant_b
```

**Request Panel:**
```text
alice, tenant_a, /api/v1/projects/99, DELETE
alice, tenant_b, /api/v1/projects/99, DELETE
alice, tenant_b, /api/v1/projects/99, GET
superadmin, tenant_b, /api/v1/projects/99, DELETE
```

Click **RUN THE TEST**:
1. `alice` DELETE in `tenant_a` -> **`true`** (`keyMatch2` matches `/api/v1/projects/99` to `/api/v1/projects/:id`!).
2. `alice` DELETE in `tenant_b` -> **`false`** (clean tenant isolation!).
3. `alice` GET in `tenant_b` -> **`true`**.
4. `superadmin` DELETE in `tenant_b` -> **`true`** (matches `|| r.sub == "superadmin"`!).

## 4. Pro Tips When Prototyping in Casbin Editor

- **Inspect the Role Graph Tab:** Visually verify your `g` hierarchy has no accidental cycles (`admin -> editor -> admin`).
- **Copy Verified Models Directly to Git:** Once every test case turns green in the Editor, paste the Model Panel directly into `config/casbin_model.conf` in your Go project!
- **Testing ABAC Objects:** When testing **ABAC** attributes in the Editor, pass JSON objects in the Request Panel such as `alice, {"Owner": "alice"}, read` and toggle **Parse ABAC** on.

## 5. Official References

- [Casbin Online Editor (`editor.casbin.org`)](https://editor.casbin.org/)
- [Casbin Official Built-In Functions (`keyMatch2`, `regexMatch`, `globMatch`)](https://casbin.org/docs/function)

---

## Mini Challenges

### Challenge 1: Matching Nested Sub-Paths (`/api/v1/projects/42/tasks/7`)
In Lab 2 we used `keyMatch2(r.obj, p.obj)`. If a policy declares `/api/v1/projects/*`, does `keyMatch2("/api/v1/projects/42/tasks/7", "/api/v1/projects/*")` return `true`? Test it in Casbin Editor!

<details>
<summary>Show solution</summary>

Yes, **`true`**! Built-in **`keyMatch2`** supports both `:param` placeholders (like `/projects/:id`) and trailing `*` wildcards (like `/projects/*` matching any nested sub-path). If you want strict single-segment matching without sub-paths, use `/api/v1/projects/:id`!

</details>

### Challenge 2: Avoiding Partial Matches in `regexMatch("GET_ALL", "GET")`
In Lab 2 we wrote `regexMatch(r.act, p.act)` with policy `GET`. What is the risk of an unanchored pattern `GET` if your system has an action named `GET_SECRET`, and how do you tighten it?

<details>
<summary>Show solution</summary>

Without regex anchors, `regexMatch("GET_SECRET", "GET")` returns **`true`** because `"GET"` matches as a substring inside `"GET_SECRET"`! Always anchor regexes explicitly (**`^(GET|POST)$`**) or prefer exact equality `r.act == p.act` (1 policy row per HTTP method) in production to eliminate partial-match bugs!

</details>

---

**Previous part:** [Part 1 - Introduction to Casbin & PERM Metamodel](/en/blog/casbin-dasar-01-pengenalan-perm-metamodel-authz-vs-authn) | **Next part:** [Part 3 - Complete Catalog of Casbin Access Control Models: ACL, RBAC, Multi-Tenant Domains, ABAC, RESTful, & Deny-Override](/en/blog/casbin-dasar-03-peta-lengkap-model-casbin-acl-rbac-abac-restful)
