---
title: "Pengenalan Kubernetes: Konsep, Arsitektur, dan Setup"
---

# Pengenalan Kubernetes: Konsep, Arsitektur, dan Setup

Kubernetes (K8s) adalah platform orkestrasi container untuk menjalankan, menskalakan, dan mengelola aplikasi container secara otomatis. Jika Docker membantu kamu membungkus aplikasi, Kubernetes membantu kamu menjalankannya di banyak mesin dengan andal.

## Kenapa Kubernetes?

Saat aplikasi tumbuh, menjalankan container manual tidak cukup. Kamu butuh:

- **Scaling**: menambah/mengurangi instance aplikasi otomatis.
- **Self-healing**: container yang gagal di-restart atau diganti.
- **Rolling update**: update aplikasi tanpa downtime besar.
- **Service discovery & load balancing**: trafik diarahkan ke Pod yang sehat.
- **Declarative config**: kamu mendeskripsikan state yang diinginkan, K8s menjaga state itu.

Kubernetes bukan wajib untuk semua proyek. Untuk app kecil, Docker Compose bisa cukup. K8s kuat saat kamu butuh skalabilitas, reliabilitas, dan operasi multi-service.


## Konsep Inti

| Istilah | Penjelasan singkat |
|---|---|
| Cluster | Sekumpulan mesin (node) yang menjalankan Kubernetes. |
| Node | Mesin worker (VM/fisik) tempat Pod berjalan. |
| Pod | Unit terkecil di K8s; satu atau lebih container yang berbagi network/storage. |
| Deployment | Mengelola replica Pod dan rolling update. |
| Service | Endpoint stabil untuk mengakses Pod. |
| Namespace | Pemisahan logis resource dalam cluster. |


## Arsitektur Kubernetes

**Control Plane** (otak cluster):

- **API Server**: pintu masuk semua perintah (`kubectl` berbicara ke sini).
- **etcd**: database key-value untuk state cluster.
- **Scheduler**: menentukan Pod berjalan di node mana.
- **Controller Manager**: menjalankan loop kontrol agar state aktual mendekati state desired.

**Worker Node**:

- **kubelet**: agen yang memastikan container di Pod berjalan.
- **kube-proxy**: mengatur networking/service.
- **Container runtime**: menjalankan container (containerd, CRI-O, dll).

```text
kubectl -> API Server -> etcd/scheduler/controllers
                    -> kubelet on nodes -> Pods
```


## Setup Lokal

Untuk belajar, gunakan cluster lokal:

- **Minikube**: cluster lokal sederhana.
- **kind**: Kubernetes in Docker, ringan untuk testing.
- **Docker Desktop**: punya opsi Kubernetes bawaan.

Verifikasi setelah install:

```bash
kubectl version --client
kubectl cluster-info
kubectl get nodes
```

Jika `kubectl get nodes` menampilkan node `Ready`, cluster siap dipakai.


## Challenge

### Challenge 1: Cek Cluster

Jalankan perintah untuk memastikan `kubectl` terhubung ke cluster dan node dalam status Ready.

<details>
<summary>Lihat solusi</summary>

```bash
kubectl cluster-info
kubectl get nodes
```

Output `get nodes` harus menunjukkan status `Ready`. Jika belum ada cluster, jalankan misalnya `minikube start` atau buat cluster `kind`.

</details>

### Challenge 2: Control Plane vs Worker

Sebutkan satu komponen control plane dan satu komponen worker node beserta fungsinya.

<details>
<summary>Lihat solusi</summary>

- **API Server (control plane)**: menerima request dari `kubectl`/client dan menjadi pintu masuk ke cluster.
- **kubelet (worker node)**: agen di node yang memastikan container dalam Pod berjalan sesuai spesifikasi.

Contoh lain: etcd menyimpan state cluster; kube-proxy mengatur jaringan service.

</details>


## Ringkasan

- Kubernetes mengorkestrasi container di banyak node.
- Control plane mengelola state; worker node menjalankan Pod.
- Untuk belajar, gunakan Minikube/kind/Docker Desktop dan verifikasi dengan `kubectl`.

Lanjut ke [Pod dan Kubectl Dasar](/blog/kubernetes-dasar-02-pod-kubectl).
