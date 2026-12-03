---
title: "Service dan Ingress Dasar"
---

# Service dan Ingress Dasar

Pod punya IP yang bisa berubah saat restart atau reschedule. **Service** memberi endpoint stabil untuk mengakses sekumpulan Pod. **Ingress** mengatur trafik HTTP/HTTPS dari luar cluster ke Service.

## Kenapa Service?

Pod bersifat dinamis. Service memberi:

- IP/DNS stabil di dalam cluster.
- Load balancing ke Pod yang cocok dengan selector.
- Abstraksi akses antar komponen.


## Tipe Service

| Tipe | Kegunaan |
|---|---|
| ClusterIP | Default, akses internal cluster saja. |
| NodePort | Ekspos lewat port di setiap node. |
| LoadBalancer | Minta load balancer dari cloud provider. |
| ExternalName | Alias DNS ke nama eksternal. |

Contoh ClusterIP:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: web-svc
spec:
  selector:
    app: web
  ports:
    - port: 80
      targetPort: 80
```


## Ingress Dasar

Ingress butuh **Ingress Controller** (mis. NGINX Ingress Controller). Ingress mendefinisikan rule routing HTTP.

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: web-ingress
spec:
  rules:
    - host: web.local
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: web-svc
                port:
                  number: 80
```

Untuk lokal, kamu bisa menambahkan `web.local` ke hosts file dan memakai Minikube ingress addon/kind setup.


## Challenge

### Challenge 1: Buat Service

Buat Service ClusterIP yang mengarah ke Pod berlabel `app: web` pada port 80.

<details>
<summary>Lihat solusi</summary>

```yaml
apiVersion: v1
kind: Service
metadata:
  name: web-svc
spec:
  type: ClusterIP
  selector:
    app: web
  ports:
    - port: 80
      targetPort: 80
```

```bash
kubectl apply -f service.yaml
kubectl get svc
kubectl describe svc web-svc
```

</details>

### Challenge 2: Kapan Pakai Ingress?

Kapan kamu memilih Ingress dibanding NodePort/LoadBalancer langsung per service?

<details>
<summary>Lihat solusi</summary>

Pakai **Ingress** saat kamu punya banyak service HTTP/HTTPS dan ingin routing berbasis host/path (mis. `api.example.com`, `app.example.com/blog`) lewat satu entry point. NodePort/LoadBalancer langsung cocok untuk kasus sederhana atau service non-HTTP tertentu, tapi Ingress lebih fleksibel untuk routing web.

</details>


## Ringkasan

- Service memberi endpoint stabil untuk Pod.
- ClusterIP untuk internal, NodePort/LoadBalancer untuk ekspos tertentu.
- Ingress mengatur routing HTTP/HTTPS dan butuh Ingress Controller.

Lanjut ke [ConfigMap dan Secret](/blog/kubernetes-dasar-05-configmap-secret).
