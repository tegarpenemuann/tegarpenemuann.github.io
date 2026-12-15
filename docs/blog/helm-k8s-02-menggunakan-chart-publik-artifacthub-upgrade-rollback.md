---
title: "Menggunakan Chart Publik dari Artifact Hub: Repo, Custom Values, Upgrade Atomic, & Rollback"
---

# Menggunakan Chart Publik dari Artifact Hub: Repo, Custom Values, Upgrade `--atomic`, & Rollback

Sebelum membangun Chart sendiri di Bagian 3, mari kuasai dulu cara menggunakan **ribuan Chart publik teruji** (NGINX, PostgreSQL, Redis, Prometheus, Jaeger, Cert-Manager) dari **[Artifact Hub (`artifacthub.io`)](https://artifacthub.io/)** beserta seluruh perintah siklus hidup Release Helm!

## 1. Step 1: Menambah Repository & Mencari Chart

Contoh kita ingin men-deploy **NGINX** (atau **Bitnami PostgreSQL**):

```bash
# 1. Daftarkan repository chart resmi Bitnami
helm repo add bitnami https://charts.bitnami.com/bitnami

# 2. Sinkronkan daftar versi chart terbaru
helm repo update

# 3. Cari chart yang tersedia di repo lokal
helm search repo bitnami/nginx
helm search repo bitnami/postgresql --versions | head -n 10
```

## 2. Step 2: Mengintip Semua Opsi Konfigurasi (`helm show values`)

Jangan pernah langsung `helm install` tanpa tahu parameter apa saja yang tersedia! Lihat seluruh `values.yaml` bawaan chart:

```bash
helm show values bitnami/nginx > nginx-default-values.yaml
```

Sekarang buat file override bersih `my-nginx-values.yaml` yang hanya berisi nilai yang ingin kamu ubah:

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

## 3. Step 3: Install Release ke Namespace Khusus (`--create-namespace`)

Selalu biasakan meletakkan aplikasi di namespace terpisah (bukan `default`) dan kunci versi chart (`--version`) agar deployment selalu *reproducible*:

```bash
helm install demo-web bitnami/nginx \
  --namespace demo \
  --create-namespace \
  -f my-nginx-values.yaml
```

Cek status Release dan Pod yang tercipta:

```bash
helm list -n demo
helm status demo-web -n demo
kubectl get all -n demo
```

## 4. Step 4: Upgrade Aman (`--install`, `--atomic`, `--wait`) & Rollback 1 Detik!

Di produksi maupun CI/CD, gunakan **`helm upgrade --install`** (jika belum ada langsung install, jika sudah ada langsung upgrade!) ditambah flag penyelamat **`--atomic`**!

```bash
# Upgrade jumlah replika menjadi 3 secara aman (otomatis rollback jika pod gagal Ready!)
helm upgrade --install demo-web bitnami/nginx \
  --namespace demo \
  -f my-nginx-values.yaml \
  --set replicaCount=3 \
  --atomic \
  --timeout 3m
```

### Melihat Riwayat & Melakukan Rollback Instan

```bash
# Lihat seluruh revisi (REVISION 1, 2, dst.)
helm history demo-web -n demo

# Kembalikan seluruh manifest ke Revisi 1 dalam hitungan detik!
helm rollback demo-web 1 -n demo

# Cek ulang history (akan muncul Revisi 3 berstatus "Rollback to 1")
helm history demo-web -n demo
```

## 5. Urutan Prioritas Nilai di Helm (Paling Tinggi Menang!)

Jika kamu memberikan banyak sumber nilai sekaligus, Helm menggabungkannya dari bawah ke atas:
1. `values.yaml` bawaan di dalam Chart (prioritas terendah)
2. `-f values-base.yaml`
3. `-f values-prod.yaml` (menimpa `values-base.yaml`)
4. `--set key=value` di CLI (prioritas **paling tinggi**!)

> **Best Practice:** Simpan konfigurasi permanen di file `-f values-*.yaml` (masuk Git!), dan pakai `--set` hanya untuk nilai dinamis dari CI/CD seperti `--set image.tag=sha-9f2a1b`!

## 6. Step 5: Membersihkan Release (`helm uninstall`)

```bash
helm uninstall demo-web -n demo
kubectl delete namespace demo
```

## 7. Referensi Dokumentasi Resmi

- [Artifact Hub - Official Kubernetes Helm Charts Catalog](https://artifacthub.io/)
- [Helm CLI Reference (`install`, `upgrade`, `rollback`, `history`)](https://helm.sh/docs/helm/)

---

## Tantangan Mini

### Tantangan 1: Apa Fungsi Flag `--atomic` pada `helm upgrade`?
Seorang engineer meng-upgrade image aplikasi ke tag yang salah (`v9.9.9-typo`) sehingga Pod baru terkena `ImagePullBackOff`. Apa perbedaan jika ia menjalankan `helm upgrade` biasa dibanding `helm upgrade --atomic --timeout 2m`?

<details>
<summary>Lihat solusi</summary>

- Tanpa `--atomic`, command langsung selesai dengan status sukses sementara Pod baru macet di `ImagePullBackOff` dan Release tertahan di revisi rusak!
- Dengan **`--atomic --timeout 2m`**, Helm otomatis menunggu (`--wait`) hingga semua Pod baru berstatus `Ready`. Jika melewati 2 menit masih gagal, Helm **otomatis mengeksekusi rollback** ke revisi sehat sebelumnya dan mengembalikan exit code non-zero ke CI/CD!

</details>

### Tantangan 2: Mengapa `helm uninstall` Tidak Menghapus PVC (PersistentVolumeClaim) secara Default?
Saat kamu menjalankan `helm uninstall my-postgres`, Pod PostgreSQL terhapus tetapi PVC data sering tetap tertinggal di cluster. Mengapa desain Helm sengaja dibuat begitu?

<details>
<summary>Lihat solusi</summary>

Untuk **melindungi data database produksi dari penghapusan tidak sengaja**! PVC yang dibuat oleh `StatefulSet` (`volumeClaimTemplates`) tidak dimiliki langsung oleh Release manifest Helm sehingga jika seseorang tidak sengaja menjalankan `helm uninstall`, volume disk berisi data penting tetap selamat di cluster sampai dihapus manual lewat `kubectl delete pvc`.

</details>

---

**Bagian sebelumnya:** [Bagian 1 - Pengenalan Helm & Arsitektur Helm v3](/blog/helm-k8s-01-pengenalan-helm-arsitektur-install) | **Bagian berikutnya:** [Bagian 3 - Struktur Helm Chart (`helm create`), `Chart.yaml`, & Strategi Multi-Environment Values](/blog/helm-k8s-03-struktur-chart-helm-create-values-multi-env)
