---
title: "Helm Hooks (Automated DB Migrations), helm test, & Secure Secrets Management in Production"
---

# Helm Hooks (Automated DB Migrations), `helm test`, & Secure Secrets Management in Production

Real deployments rarely end at updating a Deployment: you often need to run **Database Migrations (`golang-migrate` / `Flyway`) BEFORE new Pods start**, verify cluster connectivity via **`helm test`**, and inject DB passwords/API keys safely without ever leaking secrets into Git!

## 1. What Are Helm Hooks? (Release Lifecycle)

**Helm Hooks** are regular Kubernetes manifests (usually a `Job` or `Pod`) annotated with **`helm.sh/hook`** so Helm executes them at exact milestones during `install`, `upgrade`, `rollback`, or `delete`:

```mermaid
flowchart LR
    H1["1. pre-install / pre-upgrade (Job: DB Migration!)"] --> APPLY["2. Apply New Deployment & Service"]
    APPLY --> H2["3. post-install / post-upgrade (Job: Smoke Check / Cache Warmup)"]
    H2 --> TEST["4. helm test (Pod: Integration / Health Test)"]
```

## 2. Step 1: Automated Database Migration Job (`templates/job-migrate.yaml`)

Create `templates/job-migrate.yaml` with **3 mandatory production annotations**:
- `helm.sh/hook: pre-install,pre-upgrade`: runs **before** new application Pods roll out! If migration fails, `helm upgrade --atomic` halts cleanly before breaking production Pods!
- `helm.sh/hook-weight: "-5"`: controls execution order (lower weights run first).
- `helm.sh/hook-delete-policy: before-hook-creation,hook-succeeded`: deletes any leftover Job before creating a fresh one (preventing `AlreadyExists` errors on the 2nd upgrade!) and cleans up once it succeeds!

```yaml
{{- if .Values.migration.enabled }}
apiVersion: batch/v1
kind: Job
metadata:
  name: {{ include "order-api.fullname" . }}-migrate
  labels:
    {{- include "order-api.labels" . | nindent 4 }}
  annotations:
    "helm.sh/hook": pre-install,pre-upgrade
    "helm.sh/hook-weight": "-5"
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  backoffLimit: 2
  activeDeadlineSeconds: 300
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}"
          command: ["/bin/migrate", "-path", "/migrations", "-database", "$(DATABASE_URL)", "up"]
          envFrom:
            - secretRef:
                name: {{ .Values.secrets.existingSecretName | required "secrets.existingSecretName is required!" }}
{{- end }}
```

## 3. Step 2: Writing a Release Smoke Test (`templates/tests/test-connection.yaml`)

With `"helm.sh/hook": test`, you can verify internal cluster reachability right after every deploy using a single `helm test` command:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: "{{ include "order-api.fullname" . }}-test-health"
  labels:
    {{- include "order-api.labels" . | nindent 4 }}
  annotations:
    "helm.sh/hook": test
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  restartPolicy: Never
  containers:
    - name: curl-health
      image: curlimages/curl:8.10.1
      command: ["curl", "-fsS", "http://{{ include "order-api.fullname" . }}:{{ .Values.service.port }}/healthz"]
```

Run it directly against the cluster (or in CI/CD right after `helm upgrade`):

```bash
helm test order-api -n prod --logs
```

## 4. Secure Secrets Management in Helm (NEVER Commit Passwords in `values.yaml`!)

The #1 Helm security mistake is placing plaintext `dbPassword: "secret123"` in `values-prod.yaml` (or passing it via `--set`, which persists plaintext inside the `sh.helm.release.v1.*` release Secret!).

Use one of these **3 battle-tested production patterns**:

| Secure Pattern | How It Works | Recommendation |
|---|---|---|
| **1. `existingSecretName` + External Secrets Operator (ESO)** | Secrets live in **AWS Secrets Manager / GCP Secret Manager / HashiCorp Vault**; ESO syncs them into Kubernetes Secrets, and your Helm Chart only references the name (`existingSecretName: "order-api-secrets"`). | **Gold standard for production!** |
| **2. Bitnami Sealed Secrets** | Encrypt Secrets locally with your cluster's public key (`kubeseal`) into `SealedSecret` manifests that are **100% safe to commit to Git**! | Popular for pure GitOps |
| **3. `helm-secrets` + Mozilla SOPS (Age/KMS)** | Encrypts values inside `secrets-prod.yaml` using KMS/Age and decrypts on the fly during deployment. | Convenient when ESO is not installed |

## 5. Official References

- [Helm Official Documentation - Chart Hooks](https://helm.sh/docs/topics/charts_hooks/)
- [Helm Official Documentation - Chart Tests (`helm test`)](https://helm.sh/docs/topics/chart_tests/)
- [External Secrets Operator Documentation](https://external-secrets.io/)

---

## Mini Challenges

### Challenge 1: What Breaks If You Omit `before-hook-creation` on a Migration Job?
In `job-migrate.yaml` we set `"helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded`. What happens on the second `helm upgrade` if the first migration **failed** (so `hook-succeeded` never fired) and you omitted `before-hook-creation`?

<details>
<summary>Show solution</summary>

The failed Job from the first attempt stays behind in the namespace as `order-api-migrate`. Once you fix the SQL migration and run a second `helm upgrade`, Kubernetes immediately rejects it with **`jobs.batch "order-api-migrate" already exists`**! Including **`before-hook-creation`** instructs Helm to delete any prior Job before launching the fresh one!

</details>

### Challenge 2: Why Is `--set db.password=$DB_PASS` Still Risky Even Without Committing to Git?
If CI injects a secret via `helm upgrade --set db.password=$DB_PASS`, where does that plaintext secret still end up?

<details>
<summary>Show solution</summary>

1. Helm stores **all computed values** including `--set` overrides inside the **`sh.helm.release.v1.*` Kubernetes Secret** (readable by anyone with `helm get values` or `kubectl get secret` access in that namespace!).
2. CLI `--set` flags can leak into process listings (`ps aux`) or CI audit logs. In production, always prefer **`existingSecretName`** managed by External Secrets Operator or Vault!

</details>

---

**Previous part:** [Part 6 - Subcharts, Dependencies, Umbrella, & Library Charts](/en/blog/helm-k8s-06-subcharts-dependencies-library-charts-umbrella) | **Next part:** [Part 8 - Production Helm: OCI Registry (`ghcr.io`), `values.schema.json`, GitHub Actions CI/CD, Argo CD GitOps, & Checklist](/en/blog/helm-k8s-08-oci-registry-cicd-github-actions-argocd-checklist)
