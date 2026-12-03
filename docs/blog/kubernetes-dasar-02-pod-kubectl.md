---
title: "Pod dan Kubectl Dasar"
---

# Pod dan Kubectl Dasar

Pod adalah unit deploy terkecil di Kubernetes. Sebelum masuk ke Deployment dan Service, kamu perlu nyaman membuat, memeriksa, dan menghapus Pod dengan `kubectl`.

## Apa Itu Pod?

Pod adalah wrapper untuk satu atau lebih container yang:

- Berbagi **IP** dan port network yang sama.
- Bisa berbagi **volume**.
- Dijadwalkan bersama di node yang sama.

Kebanyakan kasus memakai satu container per Pod. Multi-container Pod dipakai untuk pola khusus seperti sidecar.


## Kubectl: Alat Utama

`kubectl` adalah CLI untuk berinteraksi dengan API Server. Pola umum:

```bash
kubectl <verb> <resource> [name] [flags]
```

Contoh:

```bash
kubectl get pods
kubectl get pods -o wide
kubectl describe pod my-pod
kubectl delete pod my-pod
```


## Membuat Pod

Cara cepat (imperatif):

```bash
kubectl run nginx --image=nginx:alpine --port=80
```

Cara deklaratif dengan YAML (direkomendasikan untuk yang serius):

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: nginx-pod
  labels:
    app: nginx
spec:
  containers:
    - name: nginx
      image: nginx:alpine
      ports:
        - containerPort: 80
```

Apply:

```bash
kubectl apply -f pod.yaml
kubectl get pods
```


## Inspect, Logs, dan Exec

```bash
kubectl describe pod nginx-pod
kubectl logs nginx-pod
kubectl exec -it nginx-pod -- sh
```

Jika Pod punya banyak container, tambahkan `-c <container-name>`.

Untuk debug cepat, kamu juga bisa port-forward:

```bash
kubectl port-forward pod/nginx-pod 8080:80
```


## Challenge

### Challenge 1: Buat Pod Nginx

Buat Pod bernama `web` memakai image `nginx:alpine`, lalu cek statusnya sampai `Running`.

<details>
<summary>Lihat solusi</summary>

```bash
kubectl run web --image=nginx:alpine
kubectl get pods -w
```

Atau dengan YAML:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: web
spec:
  containers:
    - name: nginx
      image: nginx:alpine
```

```bash
kubectl apply -f web.yaml
kubectl get pods
```

</details>

### Challenge 2: Debug Pod

Pod kamu gagal start. Perintah apa yang kamu pakai untuk melihat event dan log?

<details>
<summary>Lihat solusi</summary>

```bash
kubectl describe pod <nama-pod>
kubectl logs <nama-pod>
```

`describe` menunjukkan event seperti image pull error, scheduling issue, atau probe failure. `logs` menunjukkan output aplikasi/container.

</details>


## Ringkasan

- Pod adalah unit terkecil di Kubernetes.
- `kubectl` dipakai untuk create/get/describe/logs/exec/delete.
- YAML deklaratif lebih mudah di-version control daripada perintah imperatif.

Lanjut ke [Deployment dan ReplicaSet](/blog/kubernetes-dasar-03-deployment).
