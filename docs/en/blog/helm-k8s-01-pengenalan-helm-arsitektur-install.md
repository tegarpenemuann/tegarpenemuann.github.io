---
title: "Introduction to Helm for Kubernetes: Why You Need a Package Manager, Helm v3 Architecture, & Environment Setup"
---

# Introduction to Helm for Kubernetes: Why You Need a Package Manager, Helm v3 Architecture, & Environment Setup

When first learning Kubernetes, running `kubectl apply -f deployment.yaml` and `kubectl apply -f service.yaml` feels simple enough. In real production teams, however, 1 microservice easily needs 6 YAML files (Deployment, Service, Ingress, ConfigMap, HPA, ServiceAccount) multiplied by 3 environments (`dev`, `staging`, `prod`) and 15 microservices = **270 nearly identical static YAML files**!

In this **8-part step-by-step series**, you will master **[Helm v3](https://helm.sh/)** (*The Package Manager for Kubernetes*) from first principles to production: deploying public charts from Artifact Hub, authoring custom Charts, mastering Go Templates & Sprig, Multi-Environment Values, Subcharts, Database Migration Hooks, OCI Registries, GitHub Actions CI/CD, and Argo CD GitOps!

## 1. Raw `kubectl apply` Pain vs Helm

| Problem Without Helm | Solved with **Helm** |
|---|---|
| Copy-pasting hundreds of YAML files for `dev`, `staging`, `prod` | Maintain **1 Template Chart** + thin `values-dev.yaml` / `values-prod.yaml` overrides |
| Hard to track active versions or roll back an entire release cleanly | Every deployment is a versioned **Release** (`helm history`, `helm rollback`) |
| Deploying Redis, PostgreSQL, or Prometheus requires assembling dozens of manifests | `helm install` battle-tested charts from **Artifact Hub** in 10 seconds! |
| Updating 1 label or image tag requires editing multiple files manually | Change 1 value in `values.yaml` or `--set image.tag=v1.2.0` |

## 2. Three Core Helm Concepts

1. **Chart:** A packaged blueprint of a Kubernetes application (`Chart.yaml`, `values.yaml`, and `templates/`). Similar to an `apt`/`brew`/`npm` package.
2. **Repository / OCI Registry:** Where Charts are stored and shared (classic HTTP chart repositories or modern **OCI Registries** like GitHub Container Registry `ghcr.io` and Docker Hub).
3. **Release:** A single running instance of a Chart installed into a Kubernetes cluster! The exact same Chart (e.g., `bitnami/postgresql`) can be installed twice as 2 separate Releases (`orders-db` and `users-db`) with different `values.yaml`!

## 3. Helm v3 Architecture (Client-Only, Zero Tiller!)

Older tutorials mention a server-side component named **Tiller** from **Helm v2**, which was removed for security reasons (Tiller required cluster-wide admin privileges!).

In **Helm v3**, the architecture is streamlined and secure:
- **Client-Only:** The `helm` CLI reads your **`kubeconfig`** (`~/.kube/config`) and talks directly to the **Kubernetes API Server** using your standard **RBAC** permissions!
- **Release History Stored in Secrets:** Every `helm install` or `helm upgrade` stores revision metadata as a **Kubernetes Secret** (`helm.sh/release.v1`) inside the Release's namespace.

```mermaid
flowchart LR
    DEV["Developer / CI (Helm v3 CLI)"] -->|"1. Merge Chart + values.yaml -> Render YAML"| KAPI["2. Kubernetes API Server (kubeconfig RBAC)"]
    REPO["Chart Repo / OCI Registry"] -.->|"Pull Chart"| DEV
    KAPI -->|"3. Apply Resources"| RES["Deployment, Service, Ingress, HPA"]
    KAPI -->|"4. Store Revision"| SEC["Secret: sh.helm.release.v1.my-api.v1"]
```

## 4. Step-by-Step: Install Helm v3 & Verify Local Environment

### Step 1: Install the Helm v3 CLI

**macOS (Homebrew):**
```bash
brew install helm
```

**Windows (Winget / Chocolatey):**
```powershell
winget install Helm.Helm
# or: choco install kubernetes-helm
```

**Linux (Official Script):**
```bash
curl https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash
```

### Step 2: Verify Kubernetes + Helm Access

Confirm your local cluster (`Docker Desktop Kubernetes`, `minikube`, or `kind`) is reachable:

```bash
helm version
kubectl cluster-info
kubectl get nodes
```

Once `helm version` prints `v3.x.x` and `kubectl get nodes` reports a `Ready` node, you are ready for Part 2!

## 5. Official References

- [Helm Official Documentation - Architecture & Concepts](https://helm.sh/docs/topics/architecture/)
- [Helm Installation Guide](https://helm.sh/docs/intro/install/)

---

## Mini Challenges

### Challenge 1: Where Does Helm v3 Store Release Revision History?
When you run `helm install my-api ./my-api -n staging`, where does Helm v3 persist revisions v1, v2, v3, and which `kubectl` command lists them?

<details>
<summary>Show solution</summary>

Helm v3 stores revisions as **Kubernetes Secrets** inside the exact same namespace (`staging`) named `sh.helm.release.v1.<release>.v<revision>`! Inspect them with:

```bash
kubectl get secrets -n staging -l owner=helm
```

</details>

### Challenge 2: Can You Install the Same Chart Twice in One Namespace?
Suppose you have 1 Chart `my-api` and want both `my-api-a` and `my-api-b` in the `default` namespace. Is it possible, and what must your templates do?

<details>
<summary>Show solution</summary>

**Yes!** Give each installation a distinct **Release name** (`helm install my-api-a ./my-api` and `helm install my-api-b ./my-api`). The requirement: every resource inside `templates/` must derive its `metadata.name` dynamically from the Release name (via a `fullname` helper) rather than hardcoding static names like `name: my-api-service` so resources never collide!

</details>

---

**Next part:** [Part 2 - Using Public Charts from Artifact Hub: Install, Override Values, Atomic Upgrade, & Rollback](/en/blog/helm-k8s-02-menggunakan-chart-publik-artifacthub-upgrade-rollback)
