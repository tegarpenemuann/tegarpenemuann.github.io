---
title: "Pengenalan Helm untuk Kubernetes: Kenapa Butuh Package Manager, Arsitektur Helm v3, & Setup Environment"
---

# Pengenalan Helm untuk Kubernetes: Kenapa Butuh Package Manager, Arsitektur Helm v3, & Setup Environment

Saat pertama kali belajar Kubernetes, kamu mungkin menjalankan `kubectl apply -f deployment.yaml` dan `kubectl apply -f service.yaml`. Namun di dunia kerja nyata, 1 microservice saja butuh minimal 6 file YAML (Deployment, Service, Ingress, ConfigMap, HPA, ServiceAccount) dikalikan 3 environment (`dev`, `staging`, `prod`) dan 15 microservice = **270 file YAML statis** yang hampir identik!

Di seri **8 bagian step-by-step** ini, kita akan menguasai **[Helm v3](https://helm.sh/)** (*The Package Manager for Kubernetes*) dari nol sampai siap produksi: memakai chart publik dari Artifact Hub, membuat Chart sendiri, menguasai Go Template & Sprig, mengelola Multi-Environment Values, Subcharts, Database Migration Hooks, OCI Registry, hingga CI/CD GitHub Actions & Argo CD!

## 1. Masalah `kubectl apply` Mentah vs Solusi Helm

| Masalah Tanpa Helm | Solusi dengan **Helm** |
|---|---|
| Copy-paste ratusan file YAML untuk `dev`, `staging`, `prod` | Cukup **1 Template Chart** + file `values-dev.yaml` / `values-prod.yaml` |
| Sulit tahu versi berapa yang sedang jalan dan susah rollback 1 paket utuh | Setiap deploy tercatat sebagai **Release** bernomor revisi (`helm history`, `helm rollback`) |
| Deploy Redis, PostgreSQL, atau Prometheus butuh merangkai puluhan manifest manual | Tinggal `helm install` chart resmi teruji dari **Artifact Hub** dalam 10 detik! |
| Mengubah 1 label atau image tag harus edit banyak file satu per satu | Ubah 1 nilai di `values.yaml` atau `--set image.tag=v1.2.0` |

## 2. Tiga Konsep Inti Helm (Wajib Hafal!)

1. **Chart:** Paket cetak biru aplikasi Kubernetes (berisi `Chart.yaml`, `values.yaml`, dan folder `templates/`). Mirip seperti `package` di `apt`/`brew` atau formula di `npm`.
2. **Repository / OCI Registry:** Tempat menyimpan dan membagikan Chart (bisa HTTP chart repo tradisional atau **OCI Registry** modern seperti GitHub Container Registry `ghcr.io` dan Docker Hub).
3. **Release:** Satu instance Chart yang sudah ter-install di cluster Kubernetes! Satu Chart yang sama (misal `bitnami/postgresql`) bisa di-install 2 kali menjadi 2 Release terpisah (`orders-db` dan `users-db`) dengan `values.yaml` berbeda!

## 3. Arsitektur Helm v3 (Client-Only, Tanpa Tiller!)

Jika kamu pernah membaca artikel lama tentang komponen server bernama **Tiller**, itu adalah arsitektur **Helm v2** yang sudah pensiun karena masalah keamanan (Tiller dulu butuh hak superadmin di cluster!).

Di **Helm v3**, arsitektur jauh lebih sederhana dan 100% aman:
- **Client-Only:** CLI `helm` di laptop/CI langsung membaca file **`kubeconfig`** (`~/.kube/config`) dan berkomunikasi langsung ke **Kubernetes API Server** memakai hak akses **RBAC** milik user tersebut!
- **Riwayat Release di Secret:** Setiap kali kamu menjalankan `helm install` atau `helm upgrade`, Helm v3 menyimpan metadata revisi sebagai **Kubernetes Secret** (bertype `helm.sh/release.v1`) di namespace tempat Release tersebut berjalan.

```mermaid
flowchart LR
    DEV["Developer / CI (Helm v3 CLI)"] -->|"1. Gabung Chart + values.yaml -> Render YAML"| KAPI["2. Kubernetes API Server (RBAC kubeconfig)"]
    REPO["Chart Repo / OCI Registry"] -.->|"Pull Chart"| DEV
    KAPI -->|"3. Apply Resources"| RES["Deployment, Service, Ingress, HPA"]
    KAPI -->|"4. Simpan Revisi"| SEC["Secret: sh.helm.release.v1.my-api.v1"]
```

## 4. Step-by-Step: Install Helm v3 & Cek Environment Lokal

### Step 1: Install CLI Helm v3

**macOS (Homebrew):**
```bash
brew install helm
```

**Windows (Winget / Chocolatey):**
```powershell
winget install Helm.Helm
# atau: choco install kubernetes-helm
```

**Linux (Official Script):**
```bash
curl https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash
```

### Step 2: Verifikasi Environment Kubernetes + Helm

Pastikan cluster lokal (`Docker Desktop Kubernetes`, `minikube`, atau `kind`) aktif dan terhubung:

```bash
helm version
kubectl cluster-info
kubectl get nodes
```

Jika `helm version` mencetak `v3.x.x` dan `kubectl get nodes` menampilkan minimal 1 node berstatus `Ready`, environment kamu sudah siap untuk praktek di Bagian 2!

## 5. Referensi Dokumentasi Resmi

- [Helm Official Documentation - Architecture & Concepts](https://helm.sh/docs/topics/architecture/)
- [Helm Installation Guide](https://helm.sh/docs/intro/install/)

---

## Tantangan Mini

### Tantangan 1: Di Mana Helm v3 Menyimpan Riwayat Revisi Release?
Jika kamu menjalankan `helm install my-api ./my-api -n staging`, di mana Helm v3 menyimpan metadata revisi v1, v2, v3, dan perintah `kubectl` apa yang bisa melihatnya?

<details>
<summary>Lihat solusi</summary>

Helm v3 menyimpannya sebagai **Kubernetes Secret** di namespace yang sama (`staging`) dengan format nama `sh.helm.release.v1.<release>.v<revision>`! Kamu bisa melihatnya langsung dengan:

```bash
kubectl get secrets -n staging -l owner=helm
```

</details>

### Tantangan 2: Bisakah 1 Chart Di-install Dua Kali di Namespace yang Sama?
Misal kamu punya 1 Chart `my-api`, lalu ingin menjalankan versi `my-api-a` dan `my-api-b` di namespace `default`. Apakah bisa, dan apa syaratnya di template?

<details>
<summary>Lihat solusi</summary>

**Bisa!** Cukup beri **nama Release berbeda** (`helm install my-api-a ./my-api` dan `helm install my-api-b ./my-api`). Syarat wajibnya: semua resource di dalam `templates/` harus memakai prefix nama dinamis yang menyertakan nama Release (via helper `fullname`), bukan nama statis hardcoded seperti `name: my-api-service` agar tidak bentrok di namespace yang sama!

</details>

---

**Bagian berikutnya:** [Bagian 2 - Menggunakan Chart Publik dari Artifact Hub: Install, Override Values, Upgrade `--atomic`, & Rollback](/blog/helm-k8s-02-menggunakan-chart-publik-artifacthub-upgrade-rollback)
