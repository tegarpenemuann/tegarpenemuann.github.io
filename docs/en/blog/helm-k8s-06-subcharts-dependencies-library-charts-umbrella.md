---
title: "Subcharts, Dependencies (Chart.lock), Umbrella Charts, & Library Charts in Helm"
---

# Subcharts, Dependencies (`Chart.lock`), Umbrella Charts, & Library Charts in Helm

In real systems, `order-api` rarely lives alone: it depends on **PostgreSQL**, **Redis**, or ships alongside 5 sibling microservices. Helm gives you 2 clean architectural patterns to organize multi-component systems: **Subcharts / Umbrella Charts** and **Library Charts**!

## 1. Declaring Dependencies (Subcharts) in `Chart.yaml`

Suppose you want `order-api` to optionally deploy **PostgreSQL** and **Redis** in dev/preview (while disabling them in production in favor of managed RDS/Cloud SQL!). Add a `dependencies` block to `Chart.yaml`:

```yaml
apiVersion: v2
name: order-api
version: 0.2.0
appVersion: "1.0.0"

dependencies:
  - name: postgresql
    version: "15.5.x"
    repository: "https://charts.bitnami.com/bitnami"
    condition: postgresql.enabled

  - name: redis
    version: "19.6.x"
    repository: "https://charts.bitnami.com/bitnami"
    condition: redis.enabled
```

Download subcharts into `charts/` and lock exact versions into **`Chart.lock`** (just like `package-lock.json` or `go.sum`!):

```bash
helm dependency update ./order-api-chart
helm dependency list ./order-api-chart
```

## 2. Passing Values to Subcharts & Sharing `global` Values

Two simple rules inside the Parent Chart's `values.yaml`:
- A top-level key **matching a subchart's name** (`postgresql:` or `redis:`) is forwarded automatically into that subchart!
- Anything under **`global:`** is visible to **both the Parent Chart AND every Subchart**!

```yaml
global:
  storageClass: "standard"
  imageRegistry: "docker.io"

# Enabled in dev/local; flip to false in prod to use managed RDS!
postgresql:
  enabled: true
  auth:
    username: app
    database: orders_db
    existingSecret: "orders-db-secret"

redis:
  enabled: false
  architecture: standalone
```

In `values-prod.yaml`, disabling in-cluster databases takes just 4 lines:
```yaml
postgresql:
  enabled: false
redis:
  enabled: false
```

## 3. The Umbrella Chart Pattern (One Package for Multiple Microservices)

When your team deploys 3 microservices (`auth-api`, `order-api`, `payment-api`) together into QA/preview namespaces, create 1 **Umbrella Chart** (`platform-stack/`) whose `templates/` folder is empty and whose `Chart.yaml` lists all microservice charts as dependencies:

```mermaid
flowchart TD
    UMB["Umbrella Chart: platform-stack (Chart.yaml)"] --> A["Subchart: auth-api"]
    UMB --> B["Subchart: order-api"]
    UMB --> C["Subchart: payment-api"]
    UMB --> PG["Subchart: postgresql (dev only)"]
```

A single `helm upgrade --install qa-env ./platform-stack -n qa` boots the entire platform cleanly!

## 4. Library Charts (`type: library`): DRY Across 20 Microservices!

If your organization runs 20 Go/Java microservices whose `Deployment`, `Service`, `Ingress`, and `HPA` templates are 95% identical, stop copy-pasting templates across 20 repositories!

Create **1 Library Chart** (`common-lib/`):
1. Set **`type: library`** in `common-lib/Chart.yaml`.
2. Define reusable manifests (`common.deployment`, `common.service`) inside `common-lib/templates/_deployment.tpl`.
3. In each microservice (`order-api`, `user-api`), declare `common-lib` under `dependencies`, and each microservice's `templates/deployment.yaml` shrinks to **1 single line**:

```gotemplate
{{- include "common.deployment" . -}}
```

When your Platform team rolls out a new Pod security standard (`seccompProfile` or `topologySpreadConstraints`) in `common-lib` v1.2.0, all 20 microservices adopt it by bumping 1 dependency line!

## 5. Official References

- [Helm Official Documentation - Subcharts and Globals](https://helm.sh/docs/chart_template_guide/subcharts_and_globals/)
- [Helm Official Documentation - Library Charts](https://helm.sh/docs/topics/library_charts/)

---

## Mini Challenges

### Challenge 1: Why Commit `Chart.lock` to Git (While `.tgz` Archives in `charts/` Can Stay Ignored)?
What can go wrong in CI/CD if `Chart.yaml` declares a version range `version: "15.5.x"` without committing `Chart.lock`?

<details>
<summary>Show solution</summary>

Without `Chart.lock`, Monday's deploy might pull `15.5.1` while Tuesday's deploy pulls `15.5.4` with unexpected breaking behavior! Committing **`Chart.lock`** and running `helm dependency build` in CI/CD guarantees every environment (`dev`, `staging`, `prod`) uses the **exact deterministic subchart version** verified by SHA-256 digest!

</details>

### Challenge 2: Why Avoid Bundling Production Databases as App Subcharts?
Why do most SRE teams enable `postgresql.enabled: true` only for dev/ephemeral previews and disable it in production?

<details>
<summary>Show solution</summary>

Coupling a stateless app deployed 10 times a day (`order-api`) with a stateful production database (`postgresql`) inside a single Helm Release is risky: running `helm rollback` or `helm uninstall` on the app could accidentally disrupt or restart the database! In production, manage databases independently via managed cloud services (RDS/Cloud SQL) or dedicated Operators (like CloudNativePG).

</details>

---

**Previous part:** [Part 5 - Step-by-Step Production REST API Chart](/en/blog/helm-k8s-05-studi-kasus-step-by-step-chart-api-go-postgres-ingress) | **Next part:** [Part 7 - Helm Hooks (Automated DB Migrations), `helm test`, & Secure Secrets Management](/en/blog/helm-k8s-07-helm-hooks-tests-secrets-management)
