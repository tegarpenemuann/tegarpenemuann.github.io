---
title: "Helm di Produksi: OCI Registry (ghcr.io), values.schema.json, CI/CD GitHub Actions, Argo CD GitOps, & Checklist"
---

# Helm di Produksi: OCI Registry (`ghcr.io`), `values.schema.json`, CI/CD GitHub Actions, Argo CD GitOps, & Checklist

Di bagian penutup ini kita membawa Helm Chart kamu ke **standar operasional enterprise**: memvalidasi input `values.yaml` secara otomatis dengan **JSON Schema**, mendistribusikan Chart lewat **OCI Registry (`ghcr.io`)**, mengotomatiskan deploy via **GitHub Actions** & **Argo CD GitOps**, plus Checklist Produksi!

## 1. Validasi Ketat Input dengan `values.schema.json`

Pernah salah ketik `replicaCount: "tiga"` atau lupa mengisi `image.repository` sehingga gagal saat deploy? Buat file **`values.schema.json`** di root folder Chart (sejajar `Chart.yaml`), dan Helm otomatis memvalidasi setiap `helm lint`, `helm template`, `helm install`, dan `helm upgrade` terhadap skema tersebut!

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

## 2. Distribusi Modern: Push & Install Chart via OCI Registry (`ghcr.io`)

Sejak Helm v3.8+, kamu tidak perlu lagi repot menghosting HTTP Chart Repository (`index.yaml`) sendiri! Gunakan **OCI Container Registry** yang sama dengan image Docker-mu (GitHub Container Registry `ghcr.io`, Docker Hub, AWS ECR, atau Google Artifact Registry):

```bash
# 1. Login ke GitHub Container Registry
echo $GITHUB_TOKEN | helm registry login ghcr.io -u username --password-stdin

# 2. Paketkan Chart menjadi file .tgz terversi (order-api-0.2.0.tgz)
helm package ./order-api-chart

# 3. Push ke OCI Registry!
helm push order-api-0.2.0.tgz oci://ghcr.io/username/charts

# 4. Install langsung dari OCI di cluster mana pun!
helm upgrade --install order-api oci://ghcr.io/username/charts/order-api \
  --version 0.2.0 \
  --namespace prod \
  --create-namespace \
  -f values-prod.yaml \
  --atomic
```

## 3. Pipeline CI/CD GitHub Actions (Lint + Package + Push + Deploy)

Contoh workflow `.github/workflows/helm-deploy.yml`:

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

## 4. Integrasi GitOps dengan Argo CD (`Application` Manifest)

Jika timmu menerapkan **GitOps** (bukan push `kubectl`/`helm` dari CI), **Argo CD** mendukung Helm Chart secara native: cukup arahkan ke repo Git atau OCI Registry + `valueFiles` per environment:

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

## 5. Checklist Produksi Helm Kubernetes

- **Chart Hygiene:** Lulus `helm lint` + dilengkapi `values.schema.json` + `Chart.lock` ter-commit ke Git.
- **Zero-Downtime & Stability:** Setiap Deployment punya `readinessProbe`, `livenessProbe`, `resources.requests/limits`, `runAsNonRoot: true`, dan `checksum/config` annotation.
- **Tag Immutable & Rollback Aman:** Tidak pernah memakai `image.tag: latest` di produksi; selalu deploy dengan `--atomic --timeout 5m` dan verifikasi lewat `helm test`.
- **HPA vs Replicas:** Field `replicas` otomatis dihilangkan dari Deployment ketika `autoscaling.enabled: true`.
- **Secrets Aman:** Nol password polos di Git maupun `--set`; selalu pakai `existingSecretName` (ESO / Vault / Sealed Secrets).

## 6. Referensi Dokumentasi Resmi

- [Helm Official Documentation - OCI-Based Registries](https://helm.sh/docs/topics/registries/)
- [Helm Official Documentation - Schema Files (`values.schema.json`)](https://helm.sh/docs/topics/charts/#schema-files)
- [Argo CD Official Documentation - Helm Support](https://argo-cd.readthedocs.io/en/stable/user-guide/helm/)

---

## Tantangan Mini

### Tantangan 1: Kenapa Argo CD Memakai `helm template` di Balik Layar (Bukan `helm install`)?
Apa implikasi praktis dari fakta bahwa Argo CD merender Helm Chart dengan `helm template` lalu meng-apply manifest-nya langsung ke cluster?

<details>
<summary>Lihat solusi</summary>

Karena Argo CD tidak menjalankan `helm install`, Release **tidak akan muncul di `helm list`** dan Helm Hooks standar dipetakan oleh Argo CD menjadi **Argo CD Sync Waves / Resource Hooks** (`PreSync`, `PostSync`). Keuntungannya, Argo CD mendeteksi *configuration drift* (jika ada orang mengedit manifest manual di cluster) dan otomatis memperbaikinya via `selfHeal: true`!

</details>

### Tantangan 2: Membatasi Jumlah Revisi Secret Helm (`--history-max`)
Jika pipeline CI/CD men-deploy 5 kali sehari selama setahun, ratusan Secret `sh.helm.release.v1.*` akan menumpuk di etcd Kubernetes. Flag apa yang dipakai untuk membatasi riwayat revisi Helm?

<details>
<summary>Lihat solusi</summary>

Gunakan flag **`--history-max 10`** (default Helm adalah `10`, bisa kamu kunci eksplisit di CI/CD: `helm upgrade --install ... --history-max 10`) agar Helm otomatis memangkas Secret revisi yang paling lama dan menjaga etcd cluster tetap ramping!

</details>

---

**Bagian sebelumnya:** [Bagian 7 - Helm Hooks, `helm test`, & Manajemen Secrets Aman](/blog/helm-k8s-07-helm-hooks-tests-secrets-management)

**Selamat!** Kamu sekarang sudah menguasai **Helm v3 & Kubernetes dari nol sampai siap produksi** (Artifact Hub, Custom Chart, Go Templates & Sprig, Multi-Env, Subcharts, Library Charts, DB Migration Hooks, Secrets Aman, OCI Registry, & GitOps Argo CD)!
