---
title: "Helm Chart Structure (helm create), Chart.yaml Deep Dive, & Multi-Environment Values Strategy (Dev, Staging, Prod)"
---

# Helm Chart Structure (`helm create`), `Chart.yaml` Deep Dive, & Multi-Environment Values Strategy (Dev, Staging, Prod)

Now let us author **our own custom Helm Chart**! Start with Helm's official scaffolding command, unpack every file it creates, and adopt the clean multi-environment values structure used by production DevOps teams.

## 1. Step 1: Scaffold Your First Chart with `helm create`

```bash
helm create order-api-chart
```

Helm immediately generates the standard v3 directory layout:

```text
order-api-chart/
├── Chart.yaml                  # Chart metadata (name, chart version, appVersion, dependencies)
├── values.yaml                 # Default configuration values for templates
├── .helmignore                 # Files excluded from helm package (like .gitignore)
├── charts/                     # Downloaded Subcharts / dependencies
└── templates/                  # Templated Kubernetes manifests
    ├── _helpers.tpl            # Reusable named templates (_ prefix is never rendered as YAML!)
    ├── NOTES.txt               # Post-install help text shown in your terminal
    ├── deployment.yaml
    ├── service.yaml
    ├── serviceaccount.yaml
    ├── ingress.yaml
    ├── hpa.yaml
    └── tests/
        └── test-connection.yaml
```

## 2. Inside `Chart.yaml`: Never Confuse `version` vs `appVersion`!

Open `order-api-chart/Chart.yaml`:

```yaml
apiVersion: v2
name: order-api
description: Helm chart for Go Clean Architecture Order API
type: application

# Version of the HELM CHART itself (strict SemVer, bump when templates/values change!)
version: 0.1.0

# Version of the APPLICATION (Docker image) being deployed (any string, e.g., 1.4.2)
appVersion: "1.0.0"
```

Three critical fields:
1. **`apiVersion: v2`**: Declares a modern **Helm v3** Chart (`v1` was Helm v2).
2. **`type: application` vs `type: library`**:
   - `application` (default): A deployable Chart that creates a Release.
   - `library`: A shared helper-only Chart imported by other Charts (covered in Part 6!).
3. **`version` vs `appVersion`**:
   - Bump **`version`** (`0.1.0` -> `0.2.0`) whenever you edit Kubernetes templates (`deployment.yaml`, `values.yaml`).
   - Bump **`appVersion`** (`"1.0.0"` -> `"1.1.0"`) when releasing a new application image version.

## 3. Clean Multi-Environment Values Strategy (`dev`, `staging`, `prod`)

A classic beginner mistake is duplicating `order-api-chart/` into 3 separate folders (`chart-dev/`, `chart-prod/`). **NEVER do that!**

Keep **1 single Chart** and layer thin per-environment override files alongside it:

```text
deploy/helm/
├── order-api/                  # 1 Chart shared across EVERY environment!
│   ├── Chart.yaml
│   ├── values.yaml             # Safe defaults (great for dev/local)
│   └── templates/
└── envs/
    ├── values-dev.yaml         # Lightweight Dev overrides
    ├── values-staging.yaml     # Staging overrides
    └── values-prod.yaml        # Strict Production overrides (HA, HPA, Ingress TLS)
```

Compare `values-dev.yaml` vs `values-prod.yaml`:

**`envs/values-dev.yaml`:**
```yaml
replicaCount: 1

image:
  tag: "dev-latest"
  pullPolicy: Always

env:
  APP_ENV: "development"
  LOG_LEVEL: "debug"

autoscaling:
  enabled: false

resources:
  requests:
    cpu: 50m
    memory: 64Mi
  limits:
    cpu: 250m
    memory: 256Mi
```

**`envs/values-prod.yaml`:**
```yaml
replicaCount: 3

image:
  tag: "1.0.0"
  pullPolicy: IfNotPresent

env:
  APP_ENV: "production"
  LOG_LEVEL: "info"

autoscaling:
  enabled: true
  minReplicas: 3
  maxReplicas: 15
  targetCPUUtilizationPercentage: 70

resources:
  requests:
    cpu: 250m
    memory: 256Mi
  limits:
    cpu: 1000m
    memory: 512Mi
```

Deploying to each environment only swaps the `-f` flag:

```bash
# Deploy to Dev
helm upgrade --install order-api ./deploy/helm/order-api -n dev --create-namespace -f ./deploy/helm/envs/values-dev.yaml

# Deploy to Production
helm upgrade --install order-api ./deploy/helm/order-api -n prod --create-namespace -f ./deploy/helm/envs/values-prod.yaml --atomic
```

## 4. Validate Locally Without Touching a Cluster (`helm lint` & `helm template`)

Verify rendered production YAML anytime offline:

```bash
# 1. Lint Chart structure & best practices
helm lint ./order-api-chart

# 2. Render full Kubernetes YAML to stdout!
helm template order-api ./order-api-chart -f ./envs/values-prod.yaml
```

## 5. Official References

- [Helm Charts Structure & `Chart.yaml` Specification](https://helm.sh/docs/topics/charts/)
- [Helm Chart Best Practices - Values Files](https://helm.sh/docs/chart_best_practices/values/)

---

## Mini Challenges

### Challenge 1: Why Do Helper Templates Start With an Underscore (`_helpers.tpl`)?
What happens if you place a helper file named `helpers.yaml` (without a leading `_`) inside `templates/`?

<details>
<summary>Show solution</summary>

Helm renders every `.yaml`/`.yml` file in `templates/` and submits the result as a Kubernetes manifest! Files prefixed with **`_`** (such as `_helpers.tpl`) are explicitly excluded from manifest output and loaded purely as reusable helpers for `include`.

</details>

### Challenge 2: Why Is `image.tag: "latest"` Forbidden in `values-prod.yaml`?
What goes wrong during a `helm rollback` in production if you deploy with `image.tag: "latest"`?

<details>
<summary>Show solution</summary>

The `"latest"` tag is **mutable** (the underlying image digest was overwritten by the newest build!). Running `helm rollback` to an older revision that also points to `"latest"` still pulls the broken new image instead of the previous healthy version! In production, always pin **immutable tags** such as SemVer (`1.2.3`) or Git commit SHAs (`sha-7f8a91c`).

</details>

---

**Previous part:** [Part 2 - Using Public Charts from Artifact Hub](/en/blog/helm-k8s-02-menggunakan-chart-publik-artifacthub-upgrade-rollback) | **Next part:** [Part 4 - Mastering Go Templates in Helm: Built-in Objects, Sprig Pipelines, Control Flow, & `_helpers.tpl`](/en/blog/helm-k8s-04-go-template-sprig-flow-control-named-templates)
