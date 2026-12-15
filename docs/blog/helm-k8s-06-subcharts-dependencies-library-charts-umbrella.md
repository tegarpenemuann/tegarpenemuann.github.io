---
title: "Subcharts, Dependencies (Chart.lock), Umbrella Chart, & Library Charts di Helm"
---

# Subcharts, Dependencies (`Chart.lock`), Umbrella Chart, & Library Charts di Helm

Di dunia nyata, aplikasi `order-api` jarang berdiri sendirian: ia sering membutuhkan **PostgreSQL**, **Redis**, atau berjalan bersama 5 microservice lain dalam satu paket. Helm menyediakan 2 pola arsitektur besar untuk mengaturnya: **Subcharts / Umbrella Chart** dan **Library Charts**!

## 1. Menambahkan Dependencies (Subcharts) di `Chart.yaml`

Bayangkan kamu ingin `order-api` otomatis ikut men-deploy **PostgreSQL** dan **Redis** (opsional bisa dimatikan di produksi jika memakai RDS/Managed DB!). Tambahkan blok `dependencies` di `Chart.yaml`:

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

Jalankan perintah ini untuk mengunduh subchart ke folder `charts/` dan mengunci versi pastinya ke **`Chart.lock`** (mirip `package-lock.json` / `go.sum`!):

```bash
helm dependency update ./order-api-chart
helm dependency list ./order-api-chart
```

## 2. Mengirim Konfigurasi ke Subchart & Memakai `global` Values

Aturan sederhana di `values.yaml` milik Parent Chart:
- Kunci top-level yang **namanya sama dengan nama subchart** (`postgresql:` atau `redis:`) otomatis diteruskan ke subchart tersebut!
- Kunci **`global:`** otomatis bisa dibaca oleh **Parent Chart DAN seluruh Subchart** sekaligus!

```yaml
global:
  storageClass: "standard"
  imageRegistry: "docker.io"

# Di dev/lokal nyalakan DB di cluster; di prod cukup set enabled: false lalu pakai RDS!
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

Di `values-prod.yaml`, kamu cukup menulis:
```yaml
postgresql:
  enabled: false
redis:
  enabled: false
```
Satu baris itu langsung mematikan pembuatan Pod PostgreSQL & Redis di produksi tanpa mengubah satu baris template pun!

## 3. Pola Umbrella Chart (Satu Paket untuk Banyak Microservice)

Jika timmu punya 3 microservice (`auth-api`, `order-api`, `payment-api`) yang sering dideploy serempak untuk environment QA/preview, buat 1 **Umbrella Chart** (`platform-stack/`) yang folder `templates/`-nya kosong dan `Chart.yaml`-nya hanya mendaftarkan ketiga chart microservice sebagai dependencies:

```mermaid
flowchart TD
    UMB["Umbrella Chart: platform-stack (Chart.yaml)"] --> A["Subchart: auth-api"]
    UMB --> B["Subchart: order-api"]
    UMB --> C["Subchart: payment-api"]
    UMB --> PG["Subchart: postgresql (dev only)"]
```

Dengan 1 perintah `helm upgrade --install qa-env ./platform-stack -n qa`, seluruh ekosistem aplikasi langsung menyala utuh!

## 4. Library Chart (`type: library`): DRY untuk 20 Microservice!

Jika perusahaanmu memiliki 20 microservice Go/Java yang struktur `Deployment`, `Service`, `Ingress`, dan `HPA`-nya 95% sama, jangan copy-paste template ke 20 repo!

Buat **1 Library Chart** (`common-lib/`):
1. Set **`type: library`** di `common-lib/Chart.yaml`.
2. Simpan semua template reusable (`common.deployment`, `common.service`) di `common-lib/templates/_deployment.tpl`.
3. Di setiap microservice (`order-api`, `user-api`), cukup deklarasikan `common-lib` di `dependencies`, lalu `templates/deployment.yaml` di tiap microservice **cukup 1 baris saja**:

```gotemplate
{{- include "common.deployment" . -}}
```

Begitu tim Platform memperbarui standar keamanan Pod (`seccompProfile` atau `topologySpreadConstraints`) di `common-lib` v1.2.0, semua 20 microservice langsung mendapat update hanya dengan menaikkan 1 baris versi dependency!

## 5. Referensi Dokumentasi Resmi

- [Helm Official Documentation - Subcharts and Globals](https://helm.sh/docs/chart_template_guide/subcharts_and_globals/)
- [Helm Official Documentation - Library Charts](https://helm.sh/docs/topics/library_charts/)

---

## Tantangan Mini

### Tantangan 1: Kenapa File `Chart.lock` Wajib Di-Commit ke Git (Sedangkan Folder `charts/*.tgz` Boleh Diabaikan)?
Apa risiko di pipeline CI/CD jika kamu memakai rentang versi `version: "15.5.x"` di `Chart.yaml` tanpa meng-commit `Chart.lock`?

<details>
<summary>Lihat solusi</summary>

Tanpa `Chart.lock`, build hari Senin bisa menarik `15.5.1` sementara build hari Selasa menarik `15.5.4` yang punya perubahan perilaku tak terduga! Dengan meng-commit **`Chart.lock`** dan menjalankan `helm dependency build` di CI/CD, setiap environment (`dev`, `staging`, `prod`) dijamin menggunakan **versi persis sama (deterministik)** dengan hash SHA-256 yang terverifikasi!

</details>

### Tantangan 2: Kapan Sebaiknya TIDAK Menaruh Database Produksi sebagai Subchart?
Mengapa mayoritas tim SRE menyalakan `postgresql.enabled: true` hanya di dev/ephemeral preview, dan mematikannya di produksi?

<details>
<summary>Lihat solusi</summary>

Menggabungkan lifecycle aplikasi stateless (`order-api`) yang di-upgrade 10 kali sehari dengan database stateful produksi (`postgresql`) di dalam 1 Release Helm sangat berisiko: `helm rollback` atau `helm uninstall` aplikasi bisa ikut mengganggu database atau memicu restart database tak terduga! Di produksi, kelola database secara terpisah (Managed RDS/Cloud SQL atau Operator khusus seperti CloudNativePG).

</details>

---

**Bagian sebelumnya:** [Bagian 5 - Studi Kasus Step-by-Step Chart Produksi API](/blog/helm-k8s-05-studi-kasus-step-by-step-chart-api-go-postgres-ingress) | **Bagian berikutnya:** [Bagian 7 - Helm Hooks (Database Migration Otomatis), `helm test`, & Manajemen Secrets Aman](/blog/helm-k8s-07-helm-hooks-tests-secrets-management)
