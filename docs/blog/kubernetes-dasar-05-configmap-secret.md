---
title: "ConfigMap dan Secret"
---

# ConfigMap dan Secret

Konfigurasi sebaiknya dipisahkan dari image. Kubernetes menyediakan **ConfigMap** untuk config non-sensitif dan **Secret** untuk data sensitif seperti password atau token.

## ConfigMap

ConfigMap menyimpan key-value atau file config.

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: app-config
data:
  APP_ENV: production
  APP_PORT: "8080"
```

Pakai sebagai env:

```yaml
envFrom:
  - configMapRef:
      name: app-config
```

Atau sebagai file lewat volume mount.


## Secret

Secret mirip ConfigMap tapi ditujukan untuk data sensitif. Nilai di YAML biasanya base64-encoded (bukan enkripsi).

```bash
kubectl create secret generic db-secret \
  --from-literal=DB_USER=app \
  --from-literal=DB_PASSWORD=secret
```

Pakai di Pod:

```yaml
env:
  - name: DB_PASSWORD
    valueFrom:
      secretKeyRef:
        name: db-secret
        key: DB_PASSWORD
```

Jangan commit Secret plain sensitif ke repo publik. Gunakan Sealed Secrets, External Secrets, atau secret manager sesuai kebutuhan.


## Best Practices

- Pisahkan config dari image.
- Jangan taruh password di ConfigMap.
- Batasi akses Secret dengan RBAC.
- Rotasi secret secara berkala.
- Gunakan `envFrom` untuk banyak key, `valueFrom` untuk key spesifik.


## Challenge

### Challenge 1: ConfigMap ke Env

Buat ConfigMap berisi `APP_MODE=debug` dan pakai di Pod sebagai environment variable.

<details>
<summary>Lihat solusi</summary>

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: app-config
data:
  APP_MODE: debug
---
apiVersion: v1
kind: Pod
metadata:
  name: app
spec:
  containers:
    - name: app
      image: busybox
      command: ["sh", "-c", "echo $APP_MODE && sleep 3600"]
      envFrom:
        - configMapRef:
            name: app-config
```

```bash
kubectl apply -f app.yaml
kubectl logs app
```

</details>

### Challenge 2: Secret Aman

Kenapa tidak boleh menyimpan password database di ConfigMap?

<details>
<summary>Lihat solusi</summary>

Karena ConfigMap dirancang untuk data non-sensitif dan biasanya lebih mudah terekspos dalam workflow biasa. Password sebaiknya disimpan di Secret dan dikelola dengan kontrol akses/RBAC, serta bila memungkinkan diintegrasikan dengan secret manager. Ingat: base64 di Secret bukan enkripsi.

</details>


## Ringkasan

- ConfigMap untuk config non-sensitif, Secret untuk data sensitif.
- Keduanya bisa dipakai sebagai env var atau file volume.
- Kelola Secret dengan hati-hati: RBAC, rotasi, dan hindari commit plain secret.

Lanjut ke [Volume, PV, dan PVC](/blog/kubernetes-dasar-06-volume-storage).
