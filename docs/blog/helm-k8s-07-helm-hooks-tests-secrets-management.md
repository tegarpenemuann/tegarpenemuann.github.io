---
title: "Helm Hooks (Database Migration Otomatis), helm test, & Manajemen Secrets yang Aman di Produksi"
---

# Helm Hooks (Database Migration Otomatis), `helm test`, & Manajemen Secrets yang Aman di Produksi

Sering kali deploy aplikasi tidak cukup hanya memperbarui Deployment: kamu perlu menjalankan **Database Migration (`golang-migrate` / `Flyway`) SEBELUM Pod versi baru berjalan**, memverifikasi layanan hidup lewat **`helm test`**, serta menyimpan password DB/API Key secara aman tanpa pernah bocor ke Git!

## 1. Apa Itu Helm Hooks? (Siklus Hidup Release)

**Helm Hooks** adalah manifest Kubernetes biasa (biasanya `Job` atau `Pod`) yang diberi anotasi **`helm.sh/hook`** agar dieksekusi Helm pada momen tertentu dalam siklus hidup `install`, `upgrade`, `rollback`, atau `delete`:

```mermaid
flowchart LR
    H1["1. pre-install / pre-upgrade (Job: DB Migration!)"] --> APPLY["2. Apply Deployment & Service Baru"]
    APPLY --> H2["3. post-install / post-upgrade (Job: Smoke Check / Cache Warmup)"]
    H2 --> TEST["4. helm test (Pod: Integration / Health Test)"]
```

## 2. Step 1: Job Database Migration Otomatis (`templates/job-migrate.yaml`)

Buat file `templates/job-migrate.yaml` dengan **3 anotasi wajib produksi**:
- `helm.sh/hook: pre-install,pre-upgrade`: jalan **sebelum** Pod versi baru di-rollout! Jika migrasi gagal, `helm upgrade --atomic` otomatis berhenti sebelum merusak Pod produksi!
- `helm.sh/hook-weight: "-5"`: urutan eksekusi (angka lebih kecil jalan lebih dulu).
- `helm.sh/hook-delete-policy: before-hook-creation,hook-succeeded`: hapus Job lama sebelum membuat Job baru (mencegah error `AlreadyExists` pada upgrade ke-2!) dan bersihkan Job setelah sukses!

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
                name: {{ .Values.secrets.existingSecretName | required "secrets.existingSecretName wajib diisi!" }}
{{- end }}
```

## 3. Step 2: Menulis Smoke Test Resmi (`templates/tests/test-connection.yaml`)

Dengan anotasi `"helm.sh/hook": test`, kamu bisa memverifikasi Service internal cluster bisa diakses langsung setelah deploy dengan satu perintah `helm test`:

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

Jalankan pengujian langsung di cluster (atau di pipeline CI/CD setelah `helm upgrade`):

```bash
helm test order-api -n prod --logs
```

## 4. Manajemen Secrets yang Aman di Helm (JANGAN Commit Password di `values.yaml`!)

Kesalahan fatal paling umum di Helm adalah menaruh `dbPassword: "rahasia123"` secara polos di `values-prod.yaml` lalu mem-push ke Git (atau mengirim lewat `--set` sehingga tersimpan polos di dalam Secret release Helm `sh.helm.release.v1.*`!).

Pilih salah satu dari **3 pola produksi aman** ini:

| Pola Aman | Cara Kerja | Rekomendasi |
|---|---|---|
| **1. `existingSecretName` + External Secrets Operator (ESO)** | Password hidup di **AWS Secrets Manager / GCP Secret Manager / HashiCorp Vault**; ESO menyinkronkannya menjadi Kubernetes Secret, lalu Helm Chart hanya mereferensikan namanya (`existingSecretName: "order-api-secrets"`). | **Paling direkomendasikan di produksi!** |
| **2. Bitnami Sealed Secrets** | Kamu mengenkripsi Secret memakai public key cluster (`kubeseal`) menjadi `SealedSecret` yang **100% aman di-commit ke Git**! | Sangat populer untuk GitOps murni |
| **3. `helm-secrets` + Mozilla SOPS (Age/KMS)** | Mengenkripsi nilai di dalam `secrets-prod.yaml` memakai KMS/Age dan mendekripsinya hanya saat deploy. | Praktis jika belum pakai ESO |

## 5. Referensi Dokumentasi Resmi

- [Helm Official Documentation - Chart Hooks](https://helm.sh/docs/topics/charts_hooks/)
- [Helm Official Documentation - Chart Tests (`helm test`)](https://helm.sh/docs/topics/chart_tests/)
- [External Secrets Operator Documentation](https://external-secrets.io/)

---

## Tantangan Mini

### Tantangan 1: Apa yang Terjadi Jika Lupa Menaruh `before-hook-creation` pada Job Migrasi?
Di `job-migrate.yaml` kita menulis `"helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded`. Apa yang terjadi pada `helm upgrade` kedua jika migrasi pertama **gagal** (sehingga `hook-succeeded` tidak terpicu) dan kamu lupa memasang `before-hook-creation`?

<details>
<summary>Lihat solusi</summary>

Job gagal dari percobaan pertama tetap tertinggal di namespace dengan nama `order-api-migrate`. Saat kamu memperbaiki bug lalu menjalankan `helm upgrade` kedua, Kubernetes langsung menolak dengan error **`jobs.batch "order-api-migrate" already exists`**! Menambahkan **`before-hook-creation`** membuat Helm otomatis menghapus Job lama sebelum membuat Job migrasi yang baru!

</details>

### Tantangan 2: Mengapa `--set db.password=rahasia` Masih Berbahaya Meski Tidak Masuk Git?
Jika kamu menyuntikkan password dari GitHub Secrets via `helm upgrade --set db.password=$DB_PASS`, di mana saja password polos itu tetap terekam?

<details>
<summary>Lihat solusi</summary>

1. Helm menyimpan **seluruh computed values** termasuk `--set` ke dalam **Kubernetes Secret `sh.helm.release.v1.*`** (bisa dibaca siapa pun yang punya akses `helm get values` atau `kubectl get secret` di namespace itu!).
2. Nilai `--set` bisa bocor di terminal log/shell history (`ps aux`) atau audit log CI. Karena itu, di produksi jauh lebih aman memakai **`existingSecretName`** yang dikelola oleh External Secrets Operator / Vault!

</details>

---

**Bagian sebelumnya:** [Bagian 6 - Subcharts, Dependencies, Umbrella, & Library Charts](/blog/helm-k8s-06-subcharts-dependencies-library-charts-umbrella) | **Bagian berikutnya:** [Bagian 8 - OCI Registry (`ghcr.io`), Validasi `values.schema.json`, CI/CD GitHub Actions, Argo CD GitOps, & Checklist Produksi](/blog/helm-k8s-08-oci-registry-cicd-github-actions-argocd-checklist)
