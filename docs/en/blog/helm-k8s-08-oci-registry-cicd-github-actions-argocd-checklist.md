---
title: "Production Helm: OCI Registry (ghcr.io), values.schema.json, GitHub Actions CI/CD, Argo CD GitOps, & Checklist"
---

# Production Helm: OCI Registry (`ghcr.io`), `values.schema.json`, GitHub Actions CI/CD, Argo CD GitOps, & Checklist

In this finale we bring your Helm Chart up to **enterprise operational standards**: strict input validation with **JSON Schema**, distributing Charts via **OCI Registries (`ghcr.io`)**, automating delivery with **GitHub Actions** & **Argo CD GitOps**, plus a complete Production Checklist!

## 1. Strict Input Validation with `values.schema.json`

Ever mistyped `replicaCount: "three"` or forgotten `image.repository` only to discover it mid-deploy? Place a **`values.schema.json`** file beside `Chart.yaml`, and Helm automatically validates every `helm lint`, `helm template`, `helm install`, and `helm upgrade` against your schema!

```json
{
  "$schema": "https://json-schema.org/draft-07/schema#",
  "type": "object",
  "required": ["image", "service"],
  "properties": {
    "replicaCount": {
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "image": {
      "type": "object",
      "required": ["repository", "tag"],
      "properties": {
        "repository": { "type": "string", "minLength": 1 },
        "tag": { "type": "string", "minLength": 1 }
      }
    },
    "service": {
      "type": "object",
      "required": ["port", "targetPort"],
      "properties": {
        "port": { "type": "integer", "minimum": 1, "maximum": 65535 },
        "targetPort": { "type": "integer", "minimum": 1, "maximum": 65535 }
      }
    }
  }
}
```

## 2. Modern Distribution: Push & Install Charts via OCI Registry (`ghcr.io`)

Since Helm v3.8+, you no longer need to host a dedicated HTTP Chart Repository (`index.yaml`)! Publish Charts straight into the same **OCI Container Registry** that holds your Docker images (GitHub Container Registry `ghcr.io`, Docker Hub, AWS ECR, or Google Artifact Registry):

```bash
# 1. Authenticate to GitHub Container Registry
echo $GITHUB_TOKEN | helm registry login ghcr.io -u username --password-stdin

# 2. Package the Chart into a versioned .tgz archive (order-api-0.2.0.tgz)
helm package ./order-api-chart

# 3. Push directly to OCI Registry!
helm push order-api-0.2.0.tgz oci://ghcr.io/username/charts

# 4. Install straight from OCI in any cluster!
helm upgrade --install order-api oci://ghcr.io/username/charts/order-api \
  --version 0.2.0 \
  --namespace prod \
  --create-namespace \
  -f values-prod.yaml \
  --atomic
```

## 3. GitHub Actions CI/CD Pipeline (Lint + Render + Atomic Deploy + Test)

Sample `.github/workflows/helm-deploy.yml`:

```yaml
name: Helm Lint & Deploy

on:
  push:
    branches: [main]

jobs:
  lint-and-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: azure/setup-helm@v4
        with:
          version: v3.16.2
      - name: Lint Helm Chart & Validate Prod Values
        run: |
          helm lint ./deploy/helm/order-api -f ./deploy/helm/envs/values-prod.yaml
          helm template order-api ./deploy/helm/order-api -f ./deploy/helm/envs/values-prod.yaml > /dev/null

  deploy-prod:
    needs: lint-and-test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: azure/setup-helm@v4
        with:
          version: v3.16.2
      - name: Configure kubeconfig & Upgrade Atomic
        env:
          KUBE_CONFIG_DATA: ${{ secrets.KUBE_CONFIG_B64 }}
        run: |
          mkdir -p ~/.kube
          echo "$KUBE_CONFIG_DATA" | base64 -d > ~/.kube/config
          helm upgrade --install order-api ./deploy/helm/order-api \
            --namespace prod \
            --create-namespace \
            -f ./deploy/helm/envs/values-prod.yaml \
            --set image.tag=${{ github.sha }} \
            --atomic \
            --timeout 5m
          helm test order-api -n prod --logs
```

## 4. GitOps Delivery with Argo CD (`Application` Manifest)

If your team follows **GitOps** (pull-based reconciliation rather than CI push), **Argo CD** supports Helm Charts natively: simply point it at your Git repo or OCI Registry with per-environment `valueFiles`:

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: order-api-prod
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/username/go-order-api.git
    targetRevision: main
    path: deploy/helm/order-api
    helm:
      valueFiles:
        - values.yaml
        - ../envs/values-prod.yaml
  destination:
    server: https://kubernetes.default.svc
    namespace: prod
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
```

## 5. Production Helm Kubernetes Checklist

- **Chart Hygiene:** Passes `helm lint`, ships `values.schema.json`, and commits `Chart.lock` to Git.
- **Zero-Downtime & Hardening:** Every Deployment defines `readinessProbe`, `livenessProbe`, `resources.requests/limits`, `runAsNonRoot: true`, and `checksum/config` annotation.
- **Immutable Tags & Safe Rollouts:** Never use `image.tag: latest` in production; deploy with `--atomic --timeout 5m` and verify via `helm test`.
- **HPA vs Replicas:** Omit `replicas` from Deployment manifests whenever `autoscaling.enabled: true`.
- **Zero Plaintext Secrets:** Never store passwords in Git or `--set`; use `existingSecretName` backed by ESO, Vault, or Sealed Secrets.

## 6. Official References

- [Helm Official Documentation - OCI-Based Registries](https://helm.sh/docs/topics/registries/)
- [Helm Official Documentation - Schema Files (`values.schema.json`)](https://helm.sh/docs/topics/charts/#schema-files)
- [Argo CD Official Documentation - Helm Support](https://argo-cd.readthedocs.io/en/stable/user-guide/helm/)

---

## Mini Challenges

### Challenge 1: Why Does Argo CD Run `helm template` Under the Hood (Instead of `helm install`)?
What practical side effects come from Argo CD rendering your Chart via `helm template` and applying the resulting manifests directly?

<details>
<summary>Show solution</summary>

Because Argo CD does not invoke `helm install`, Releases **do not appear in `helm list`**, and Helm Hooks are mapped by Argo CD into **Argo CD Sync Waves / Resource Hooks** (`PreSync`, `PostSync`). In return, Argo CD continuously detects *configuration drift* (manual cluster edits) and automatically reconciles it via `selfHeal: true`!

</details>

### Challenge 2: Capping Stored Release Secrets (`--history-max`)
If CI/CD deploys 5 times per day for a year, hundreds of `sh.helm.release.v1.*` Secrets accumulate in etcd. Which flag limits retained Helm revisions?

<details>
<summary>Show solution</summary>

Pass **`--history-max 10`** (Helm's default is `10`; pinning it explicitly in CI/CD via `helm upgrade --install ... --history-max 10`) instructs Helm to prune old revision Secrets automatically and keep cluster etcd lean!

</details>

---

**Previous part:** [Part 7 - Helm Hooks, `helm test`, & Secure Secrets Management](/en/blog/helm-k8s-07-helm-hooks-tests-secrets-management)

**Congratulations!** You now command **Helm v3 & Kubernetes from zero to production** (Artifact Hub, Custom Charts, Go Templates & Sprig, Multi-Env Values, Subcharts, Library Charts, DB Migration Hooks, Secure Secrets, OCI Registries, & Argo CD GitOps)!
