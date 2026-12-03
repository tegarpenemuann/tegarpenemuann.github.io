---
title: "Scaling, Health Check, dan Resource Limit"
---

# Scaling, Health Check, dan Resource Limit

Aplikasi produksi perlu bisa menangani beban, pulih dari kegagalan, dan tidak memonopoli resource cluster. Di Kubernetes, ini ditangani dengan scaling, probes, dan resource requests/limits.

## Scaling

**Manual scaling**:

```bash
kubectl scale deployment web --replicas=4
```

**Horizontal Pod Autoscaler (HPA)** menambah/mengurangi replica berdasarkan metrik (biasanya CPU/memory/custom). Contoh konsep:

```bash
kubectl autoscale deployment web --cpu-percent=70 --min=2 --max=10
```

HPA membutuhkan metrics server/metrics pipeline yang tersedia di cluster.


## Liveness, Readiness, dan Startup Probe

- **Liveness probe**: apakah container masih hidup? Jika gagal, container di-restart.
- **Readiness probe**: apakah Pod siap menerima trafik? Jika gagal, Pod dikeluarkan dari endpoint Service.
- **Startup probe**: memberi waktu startup lama sebelum liveness aktif.

Contoh:

```yaml
livenessProbe:
  httpGet:
    path: /healthz
    port: 8080
  initialDelaySeconds: 10
readinessProbe:
  httpGet:
    path: /ready
    port: 8080
  initialDelaySeconds: 5
```


## Resource Requests dan Limits

```yaml
resources:
  requests:
    cpu: "100m"
    memory: "128Mi"
  limits:
    cpu: "500m"
    memory: "256Mi"
```

- **Request**: jaminan minimum untuk scheduling.
- **Limit**: batas maksimum penggunaan.

Tanpa request/limit, scheduling kurang efisien dan satu Pod bisa mengganggu Pod lain.


## Challenge

### Challenge 1: Tambah Readiness Probe

Tambahkan readiness probe HTTP ke `/ready` pada port 8080 di container Deployment.

<details>
<summary>Lihat solusi</summary>

```yaml
containers:
  - name: app
    image: my-app:1.0
    ports:
      - containerPort: 8080
    readinessProbe:
      httpGet:
        path: /ready
        port: 8080
      initialDelaySeconds: 5
      periodSeconds: 10
```

Readiness probe mencegah trafik dikirim ke Pod yang belum siap.

</details>

### Challenge 2: Request vs Limit

Apa bedanya `requests` dan `limits`?

<details>
<summary>Lihat solusi</summary>

- **Requests** adalah kebutuhan minimum resource yang dipakai scheduler untuk menempatkan Pod di node yang cukup.
- **Limits** adalah batas maksimum resource yang boleh dipakai container. Melewati limit memory bisa menyebabkan OOMKilled; CPU biasanya di-throttle.

</details>


## Ringkasan

- Scaling bisa manual atau otomatis dengan HPA.
- Liveness/readiness/startup probe meningkatkan reliabilitas.
- Requests dan limits penting untuk stabilitas cluster.

Lanjut ke [Debugging, Logs, dan Dasar Deploy Workflow](/blog/kubernetes-dasar-08-debugging-deploy).
