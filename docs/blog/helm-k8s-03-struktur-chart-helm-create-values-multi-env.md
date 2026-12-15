---
title: "Struktur Helm Chart (helm create), Bedah Chart.yaml, & Strategi Multi-Environment Values (Dev, Staging, Prod)"
---

# Struktur Helm Chart (`helm create`), Bedah `Chart.yaml`, & Strategi Multi-Environment Values (Dev, Staging, Prod)

Sekarang kita belajar membuat **Helm Chart sendiri** untuk aplikasi kita! Cukup jalankan satu perintah scaffolding resmi, lalu kita bedah setiap file beserta pola multi-environment yang dipakai tim DevOps di produksi.

## 1. Step 1: Scaffolding Chart Pertama dengan `helm create`

```bash
helm create order-api-chart
```

Perintah tersebut langsung menciptakan struktur standar Helm v3:

```text
order-api-chart/
├── Chart.yaml                  # Metadata Chart (nama, versi chart, versi aplikasi, dependencies)
├── values.yaml                 # Nilai default konfigurasi untuk semua template
├── .helmignore                 # Daftar file yang diabaikan saat helm package (mirip .gitignore)
├── charts/                     # Tempat menyimpan Subcharts / dependency terunduh
└── templates/                  # Kumpulan file manifest Kubernetes ber-template
    ├── _helpers.tpl            # Fungsi template helper reusable (prefix _ tidak dirender jadi YAML!)
    ├── NOTES.txt               # Pesan panduan yang tampil di terminal setelah helm install
    ├── deployment.yaml
    ├── service.yaml
    ├── serviceaccount.yaml
    ├── ingress.yaml
    ├── hpa.yaml
    └── tests/
        └── test-connection.yaml
```

## 2. Membedah `Chart.yaml`: Jangan Tertukar `version` vs `appVersion`!

Buka `order-api-chart/Chart.yaml`:

```yaml
apiVersion: v2
name: order-api
description: Helm chart untuk Go Clean Architecture Order API
type: application

# Versi dari HELM CHART-nya (wajib SemVer, naik saat template/values berubah!)
version: 0.1.0

# Versi dari APLIKASI (image Docker) yang di-deploy (boleh string bebas, misal 1.4.2)
appVersion: "1.0.0"
```

Perbedaan 3 field krusial:
1. **`apiVersion: v2`**: Menandakan Chart memakai format modern **Helm v3** (v1 adalah Helm v2).
2. **`type: application` vs `type: library`**:
   - `application` (default): Chart yang bisa di-install menjadi Release.
   - `library`: Chart berisi helper `_helpers.tpl` saja untuk di-import oleh Chart lain (kita bahas di Bagian 6!).
3. **`version` vs `appVersion`**:
   - Naikkan **`version`** (misal `0.1.0` -> `0.2.0`) setiap kali kamu mengubah template Kubernetes (`deployment.yaml`, `values.yaml`).
   - Naikkan **`appVersion`** (misal `"1.0.0"` -> `"1.1.0"`) saat merilis versi binary/Docker aplikasi baru.

## 3. Strategi Rapi Multi-Environment Values (`dev`, `staging`, `prod`)

Kesalahan umum pemula adalah menyalin seluruh folder `order-api-chart/` menjadi 3 folder terpisah (`chart-dev/`, `chart-prod/`). **JANGAN lakukan itu!**

Cukup simpan **1 folder Chart**, lalu buat file override tipis di luar/dalam repo per environment:

```text
deploy/helm/
├── order-api/                  # 1 Chart tunggal untuk SEMUA environment!
│   ├── Chart.yaml
│   ├── values.yaml             # Default aman (cocok untuk dev/lokal)
│   └── templates/
└── envs/
    ├── values-dev.yaml         # Override kecil khusus Dev
    ├── values-staging.yaml     # Override khusus Staging
    └── values-prod.yaml        # Override ketat khusus Production (HA, HPA, Ingress TLS)
```

Contoh perbedaan `values-dev.yaml` vs `values-prod.yaml`:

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

Cara deploy ke masing-masing environment hanya beda 1 flag `-f`:

```bash
# Deploy ke Dev
helm upgrade --install order-api ./deploy/helm/order-api -n dev --create-namespace -f ./deploy/helm/envs/values-dev.yaml

# Deploy ke Production
helm upgrade --install order-api ./deploy/helm/order-api -n prod --create-namespace -f ./deploy/helm/envs/values-prod.yaml --atomic
```

## 4. Uji Render Lokal Tanpa Menyentuh Cluster (`helm lint` & `helm template`)

Kamu bisa mengecek hasil akhir YAML untuk `prod` kapan saja bahkan tanpa punya akses ke cluster produksi:

```bash
# 1. Validasi struktur & praktik terbaik Chart
helm lint ./order-api-chart

# 2. Cetak seluruh YAML Kubernetes hasil render di terminal!
helm template order-api ./order-api-chart -f ./envs/values-prod.yaml
```

## 5. Referensi Dokumentasi Resmi

- [Helm Charts Structure & `Chart.yaml` Specification](https://helm.sh/docs/topics/charts/)
- [Helm Chart Best Practices - Values Files](https://helm.sh/docs/chart_best_practices/values/)

---

## Tantangan Mini

### Tantangan 1: Kenapa File Helper Diberi Awalan Underscore (`_helpers.tpl`)?
Apa yang terjadi jika kamu menaruh template helper bernama `helpers.yaml` (tanpa awalan `_`) di dalam folder `templates/`?

<details>
<summary>Lihat solusi</summary>

Helm merender semua file `.yaml`/`.yml` di `templates/` dan mengirim hasilnya ke Kubernetes API Server sebagai manifest! File yang diawali underscore **`_`** (seperti `_helpers.tpl`) secara khusus diabaikan dari output manifest Kubernetes dan hanya dimuat oleh mesin template untuk dipanggil via `include`.

</details>

### Tantangan 2: Mengapa `image.tag: "latest"` Dilarang di `values-prod.yaml`?
Apa bahaya memakai `image.tag: "latest"` di production saat menjalankan `helm rollback`?

<details>
<summary>Lihat solusi</summary>

Tag `"latest"` bersifat **mutable** (isi image di balik tag `"latest"` sudah tertimpa build terbaru!). Saat kamu menjalankan `helm rollback` ke revisi sebelumnya yang juga memakai tag `"latest"`, Kubernetes tetap menarik image rusak yang baru alih-alih versi lama yang sehat! Di produksi, selalu gunakan **tag immutable** seperti SemVer (`1.2.3`) atau Git commit SHA (`sha-7f8a91c`).

</details>

---

**Bagian sebelumnya:** [Bagian 2 - Menggunakan Chart Publik dari Artifact Hub](/blog/helm-k8s-02-menggunakan-chart-publik-artifacthub-upgrade-rollback) | **Bagian berikutnya:** [Bagian 4 - Menguasai Go Template di Helm: Built-in Objects, Sprig Pipelines, Whitespace Trimming, & `_helpers.tpl`](/blog/helm-k8s-04-go-template-sprig-flow-control-named-templates)
