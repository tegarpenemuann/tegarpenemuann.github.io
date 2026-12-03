---
title: "Volume, PersistentVolume, dan PVC"
---

# Volume, PersistentVolume, dan PVC

Sama seperti Docker, data di container bisa hilang. Kubernetes punya mekanisme storage: Volume di Pod, **PersistentVolume (PV)**, dan **PersistentVolumeClaim (PVC)** untuk penyimpanan yang lebih tahan lama.

## Volume di Pod

Volume paling sederhana hidup selama Pod hidup. Contoh `emptyDir` berguna untuk data sementara antar container dalam Pod yang sama.

```yaml
volumes:
  - name: cache
    emptyDir: {}
```

Saat Pod dihapus, data `emptyDir` ikut hilang.


## PV dan PVC

- **PV (PersistentVolume)**: resource storage di cluster (disediakan admin atau dynamic provisioning).
- **PVC (PersistentVolumeClaim)**: permintaan storage oleh aplikasi/user.

Contoh PVC:

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: app-pvc
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 1Gi
```

Pakai di Pod/Deployment:

```yaml
volumes:
  - name: data
    persistentVolumeClaim:
      claimName: app-pvc
containers:
  - name: app
    image: busybox
    volumeMounts:
      - name: data
        mountPath: /data
```


## Access Modes dan StorageClass

Access modes umum:

- `ReadWriteOnce` (RWO): baca/tulis oleh satu node.
- `ReadOnlyMany` (ROX): baca oleh banyak node.
- `ReadWriteMany` (RWX): baca/tulis oleh banyak node (tergantung storage).

**StorageClass** mengatur provisioning dinamis. Di cluster cloud, PVC sering otomatis membuat PV lewat StorageClass.


## Challenge

### Challenge 1: Buat PVC

Buat PVC bernama `data-pvc` yang meminta 500Mi dengan akses `ReadWriteOnce`.

<details>
<summary>Lihat solusi</summary>

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: data-pvc
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 500Mi
```

```bash
kubectl apply -f pvc.yaml
kubectl get pvc
```

Status bisa `Pending` jika tidak ada StorageClass/PV yang cocok.

</details>

### Challenge 2: PV vs PVC

Jelaskan perbedaan PV dan PVC dengan analogi sederhana.

<details>
<summary>Lihat solusi</summary>

- **PV** adalah "stok storage" yang tersedia di cluster.
- **PVC** adalah "permintaan" storage dari aplikasi.

Analogi: PV seperti kamar kosong di gedung, PVC seperti formulir permintaan kamar. Jika ada yang cocok, claim terikat ke storage tersebut.

</details>


## Ringkasan

- `emptyDir` bersifat sementara; data hilang saat Pod hilang.
- PV adalah resource storage; PVC adalah claim/permintaan storage.
- StorageClass memungkinkan dynamic provisioning.

Lanjut ke [Scaling, Health Check, dan Resource](/blog/kubernetes-dasar-07-scaling-health-resource).
