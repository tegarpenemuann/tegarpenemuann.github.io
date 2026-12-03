---
title: "Debugging, Logs, dan Dasar Deploy Workflow"
---

# Debugging, Logs, dan Dasar Deploy Workflow

Part terakhir ini membahas cara debug masalah umum Kubernetes dan alur deploy dasar yang aman. Kamu akan sering memakai kombinasi `get`, `describe`, `logs`, dan `events`.

## Debugging Pod Bermasalah

Mulai dari status:

```bash
kubectl get pods
kubectl describe pod <pod>
kubectl logs <pod>
kubectl logs <pod> --previous
```

`--previous` berguna saat container crashloop dan restart.

Masalah umum:

- **ImagePullBackOff**: nama image/tag salah, registry auth bermasalah.
- **CrashLoopBackOff**: app error, command salah, env/config kurang.
- **Pending**: resource tidak cukup, PVC belum bound, node selector/taint.


## Events dan Observability Dasar

```bash
kubectl get events --sort-by=.metadata.creationTimestamp
kubectl top pods
kubectl top nodes
```

`top` membutuhkan metrics server. Untuk produksi, gunakan stack observability (Prometheus/Grafana, logging terpusat, tracing) sesuai kebutuhan.


## Dasar Deploy Workflow

Workflow sederhana:

1. Build image dan beri tag versi (`app:1.2.3`).
2. Push ke registry.
3. Update manifest Deployment (image tag baru).
4. `kubectl apply -f ...`
5. Pantau rollout: `kubectl rollout status deployment/app`.
6. Jika gagal, `kubectl rollout undo deployment/app`.

Contoh:

```bash
kubectl apply -f k8s/
kubectl rollout status deployment/web
kubectl get pods,svc
```


## Checklist Aman

- Gunakan image tag spesifik.
- Set resource requests/limits.
- Pasang liveness/readiness probes.
- Simpan config di ConfigMap/Secret.
- Gunakan Namespace untuk pemisahan environment/team.
- Backup data PVC penting.


## Challenge

### Challenge 1: CrashLoopBackOff

Pod dalam status `CrashLoopBackOff`. Tiga perintah apa yang kamu jalankan dulu?

<details>
<summary>Lihat solusi</summary>

```bash
kubectl describe pod <pod>
kubectl logs <pod>
kubectl logs <pod> --previous
```

`describe` untuk event, `logs` untuk error saat ini, `--previous` untuk log sebelum restart.

</details>

### Challenge 2: Rollback

Setelah deploy image baru, aplikasi error. Bagaimana cara rollback Deployment?

<details>
<summary>Lihat solusi</summary>

```bash
kubectl rollout history deployment/<name>
kubectl rollout undo deployment/<name>
kubectl rollout status deployment/<name>
```

Pastikan juga root cause diperbaiki sebelum deploy ulang.

</details>


## Ringkasan

- Debug K8s: `get`, `describe`, `logs`, `events`, `top`.
- Deploy aman: tag versi, apply manifest, pantau rollout, siapkan rollback.
- Seri ini memberi dasar Kubernetes; langkah lanjut: Helm, Ingress Controller, RBAC, GitOps, observability.
