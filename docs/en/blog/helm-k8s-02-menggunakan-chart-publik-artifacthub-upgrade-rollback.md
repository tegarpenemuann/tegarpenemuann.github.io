---
title: "Using Public Charts from Artifact Hub: Repos, Custom Values, Atomic Upgrades, & Rollback"
---

# Using Public Charts from Artifact Hub: Repos, Custom Values, Atomic Upgrades, & Rollback

Before authoring your own Chart in Part 3, let us master installing and operating **thousands of battle-tested public Charts** (NGINX, PostgreSQL, Redis, Prometheus, Jaeger, Cert-Manager) from **[Artifact Hub (`artifacthub.io`)](https://artifacthub.io/)** along with the complete Helm Release lifecycle!

## 1. Step 1: Add a Repository & Search Charts

Let us deploy **NGINX** (or inspect **Bitnami PostgreSQL**):

```bash
# 1. Register Bitnami's official chart repository
helm repo add bitnami https://charts.bitnami.com/bitnami

# 2. Refresh local chart index
helm repo update

# 3. Search available charts and versions
helm search repo bitnami/nginx
helm search repo bitnami/postgresql --versions | head -n 10
```

## 2. Step 2: Inspect Every Configurable Option (`helm show values`)

Never run `helm install` blindly! Dump the Chart's default `values.yaml` to see all available knobs:

```bash
helm show values bitnami/nginx > nginx-default-values.yaml
```

Now create a clean override file `my-nginx-values.yaml` containing only the settings you want to customize:

```yaml
replicaCount: 2

service:
  type: ClusterIP
  port: 80

resources:
  requests:
    cpu: 50m
    memory: 64Mi
  limits:
    cpu: 200m
    memory: 128Mi
```

## 3. Step 3: Install into a Dedicated Namespace (`--create-namespace`)

Always isolate workloads in dedicated namespaces (avoid `default`) and pin chart versions (`--version`) in production for reproducibility:

```bash
helm install demo-web bitnami/nginx \
  --namespace demo \
  --create-namespace \
  -f my-nginx-values.yaml
```

Inspect your live Release and created Kubernetes objects:

```bash
helm list -n demo
helm status demo-web -n demo
kubectl get all -n demo
```

## 4. Step 4: Safe Upgrades (`--install`, `--atomic`, `--wait`) & 1-Second Rollback!

In production and CI/CD, prefer **`helm upgrade --install`** (idempotent: installs if missing, upgrades if present!) combined with the lifesaving **`--atomic`** flag!

```bash
# Safely scale replicas to 3 (auto-rolls back if new Pods fail Readiness!)
helm upgrade --install demo-web bitnami/nginx \
  --namespace demo \
  -f my-nginx-values.yaml \
  --set replicaCount=3 \
  --atomic \
  --timeout 3m
```

### Viewing History & Instant Rollback

```bash
# Inspect all revisions (REVISION 1, 2, etc.)
helm history demo-web -n demo

# Roll back every manifest to Revision 1 in seconds!
helm rollback demo-web 1 -n demo

# Check history again (Revision 3 appears as "Rollback to 1")
helm history demo-web -n demo
```

## 5. Helm Value Precedence Order (Highest Wins!)

When multiple value sources are supplied, Helm merges them bottom-to-top:
1. Default `values.yaml` bundled inside the Chart (lowest priority)
2. `-f values-base.yaml`
3. `-f values-prod.yaml` (overrides `values-base.yaml`)
4. CLI `--set key=value` flags (**highest priority!**)

> **Best Practice:** Keep durable configuration in version-controlled `-f values-*.yaml` files, and reserve `--set` for dynamic CI/CD inputs like `--set image.tag=sha-9f2a1b`!

## 6. Step 5: Clean Up (`helm uninstall`)

```bash
helm uninstall demo-web -n demo
kubectl delete namespace demo
```

## 7. Official References

- [Artifact Hub - Official Kubernetes Helm Charts Catalog](https://artifacthub.io/)
- [Helm CLI Reference (`install`, `upgrade`, `rollback`, `history`)](https://helm.sh/docs/helm/)

---

## Mini Challenges

### Challenge 1: What Does the `--atomic` Flag Do on `helm upgrade`?
An engineer upgrades an app with a mistyped image tag (`v9.9.9-typo`), leaving the new Pod stuck in `ImagePullBackOff`. How does `helm upgrade --atomic --timeout 2m` differ from a plain `helm upgrade`?

<details>
<summary>Show solution</summary>

- Without `--atomic`, the command exits immediately with status 0 while the broken Pod loops in `ImagePullBackOff` and the Release remains stuck in a bad state!
- With **`--atomic --timeout 2m`**, Helm automatically waits (`--wait`) for all Pods to become `Ready`. If 2 minutes elapse without readiness, Helm **automatically rolls back** to the previous healthy revision and returns a non-zero exit code to CI/CD!

</details>

### Challenge 2: Why Does `helm uninstall` Leave PersistentVolumeClaims (PVCs) Behind?
When you run `helm uninstall my-postgres`, the PostgreSQL Pod disappears while the data PVC remains in the cluster. Why is Helm designed this way?

<details>
<summary>Show solution</summary>

To **protect production database volumes from accidental deletion**! PVCs provisioned by a `StatefulSet` (`volumeClaimTemplates`) are intentionally detached from Helm Release ownership so an accidental `helm uninstall` never wipes persistent storage until an operator explicitly runs `kubectl delete pvc`.

</details>

---

**Previous part:** [Part 1 - Introduction to Helm & Helm v3 Architecture](/en/blog/helm-k8s-01-pengenalan-helm-arsitektur-install) | **Next part:** [Part 3 - Helm Chart Structure (`helm create`), `Chart.yaml`, & Multi-Environment Values](/en/blog/helm-k8s-03-struktur-chart-helm-create-values-multi-env)
