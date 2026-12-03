---
title: "Deployment dan ReplicaSet"
---

# Deployment dan ReplicaSet

Pod sendiri rapuh: jika mati, tidak otomatis dibuat ulang. **Deployment** memberi cara deklaratif untuk menjalankan N replica Pod, melakukan rolling update, dan rollback.

## Kenapa Deployment?

Deployment mengelola **ReplicaSet**, dan ReplicaSet memastikan jumlah Pod sesuai desired state. Kamu biasanya berinteraksi dengan Deployment, bukan ReplicaSet langsung.

Manfaat:

- Menjaga jumlah replica.
- Rolling update image/config.
- Rollback ke versi sebelumnya.
- Self-healing saat Pod gagal.


## Contoh YAML Deployment

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web-deploy
spec:
  replicas: 3
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
        - name: nginx
          image: nginx:1.27-alpine
          ports:
            - containerPort: 80
```

Apply dan cek:

```bash
kubectl apply -f deployment.yaml
kubectl get deployments
kubectl get pods -l app=web
```


## Scaling dan Update

Scale:

```bash
kubectl scale deployment web-deploy --replicas=5
```

Update image:

```bash
kubectl set image deployment/web-deploy nginx=nginx:1.28-alpine
kubectl rollout status deployment/web-deploy
```

Rollback:

```bash
kubectl rollout undo deployment/web-deploy
```


## Challenge

### Challenge 1: Buat Deployment

Buat Deployment `api` dengan 2 replica memakai image `httpd:alpine`. Pastikan 2 Pod berjalan.

<details>
<summary>Lihat solusi</summary>

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
spec:
  replicas: 2
  selector:
    matchLabels:
      app: api
  template:
    metadata:
      labels:
        app: api
    spec:
      containers:
        - name: httpd
          image: httpd:alpine
```

```bash
kubectl apply -f api.yaml
kubectl get deployments
kubectl get pods -l app=api
```

</details>

### Challenge 2: Rolling Update

Bagaimana cara update image Deployment dan cek status rollout-nya?

<details>
<summary>Lihat solusi</summary>

```bash
kubectl set image deployment/api httpd=httpd:2.4-alpine
kubectl rollout status deployment/api
kubectl rollout history deployment/api
```

Jika ada masalah, rollback:

```bash
kubectl rollout undo deployment/api
```

</details>


## Ringkasan

- Deployment mengelola ReplicaSet dan Pod replica.
- Gunakan Deployment untuk scaling, rolling update, dan rollback.
- Hindari mengelola Pod produksi secara langsung tanpa controller.

Lanjut ke [Service dan Ingress Dasar](/blog/kubernetes-dasar-04-service-ingress).
