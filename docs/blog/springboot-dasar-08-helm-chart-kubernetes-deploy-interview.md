---
title: "Deploy Spring Boot ke Kubernetes dengan Helm Chart (values.yaml, Probes, Rollback) & Cheat Sheet Interview Loker Java"
---

# Deploy Spring Boot ke Kubernetes dengan Helm Chart (`values.yaml`, Probes, Rollback) & Cheat Sheet Interview Loker Java

Di banyak lowongan **Java Spring Boot** di bank, fintech, dan perusahaan cloud-native, sering muncul syarat: *"Experience with Docker, Kubernetes, and **Helm**"*.

Banyak developer backend baru bertanya: *"Apa sih Helm itu? Kenapa tidak langsung `kubectl apply -f deployment.yaml` saja?"*

Di bagian penutup seri ini, kita akan belajar **Helm dari nol** sampai bisa membungkus aplikasi **Spring Boot 3** kita menjadi **Helm Chart siap produksi** (`values-dev.yaml` vs `values-prod.yaml`, liveness/readiness probes Actuator, HPA, & rollback 1 detik), lalu ditutup dengan **Cheat Sheet Pertanyaan Interview Loker Java Spring Boot**!

## 1. Analogi Pemula: Apa Itu Helm?

- **Kubernetes** adalah sistem operasi cluster.
- **Helm** adalah **Package Manager (`npm` / `apt` / `Maven`) + Template Engine untuk Kubernetes**!

Bayangkan kamu punya 1 microservice Spring Boot (`taskapi`) yang punya 5 file YAML Kubernetes (`deployment.yaml`, `service.yaml`, `configmap.yaml`, `ingress.yaml`, `hpa.yaml`), dan harus di-deploy ke **3 environment** (`dev`, `staging`, `prod`) dengan jumlah replica, batas RAM, dan URL database yang berbeda-beda!

- **Tanpa Helm:** kamu harus copy-paste 15 file YAML (5 file x 3 env), rawan typo, susah di-upgrade, dan repot rollback!
- **Dengan Helm:** kamu cukup menulis **1 set template YAML** di folder `templates/`, lalu membedakan konfigurasinya lewat file kecil **`values-dev.yaml`** dan **`values-prod.yaml`**! Helm juga menyimpan **riwayat revisi release** sehingga jika deploy jam 2 siang bermasalah, kamu cukup ketik `helm rollback taskapi 1` dan sistem kembali sehat dalam 3 detik!

```mermaid
flowchart LR
    T["templates/ (Deployment, Service, Ingress)"] --> ENGINE["Helm Template Engine"]
    V["values-prod.yaml (image tag, replicas, RAM, env)"] --> ENGINE
    ENGINE -->|"helm upgrade --install"| K8S["Kubernetes Cluster (Pods + Service)"]
```

## 2. Step 1: Install Helm & Struktur Folder Helm Chart

Install Helm CLI dari [helm.sh](https://helm.sh/docs/intro/install/) (di Windows: `winget install Helm.Helm`, di macOS: `brew install helm`), lalu buat chart baru di dalam proyek Spring Boot kita:

```bash
helm create charts/taskapi
```

Struktur folder penting di dalam `charts/taskapi/`:

```text
charts/taskapi/
├── Chart.yaml          # Identitas chart (nama, versi chart, appVersion)
├── values.yaml         # Nilai default (dipakai lokal / dev)
├── values-prod.yaml    # Override khusus produksi (replica lebih banyak, RAM lebih besar)
└── templates/
    ├── deployment.yaml # Template Deployment Spring Boot + Actuator probes
    ├── service.yaml    # Template Service internal cluster
    └── configmap.yaml  # Template konfigurasi non-rahasia (DB_URL, SPRING_PROFILES_ACTIVE)
```

## 3. Step 2: Menulis `Chart.yaml`, `values.yaml`, & `values-prod.yaml`

### A. `charts/taskapi/Chart.yaml`

```yaml
apiVersion: v2
name: taskapi
description: Helm chart untuk microservice Spring Boot 3 Task API
type: application
version: 0.1.0
appVersion: "1.0.0"
```

### B. `charts/taskapi/values.yaml` (Default / Dev)

```yaml
replicaCount: 1

image:
  repository: ghcr.io/tegarpenemuann/taskapi
  tag: "1.0.0"
  pullPolicy: IfNotPresent

service:
  type: ClusterIP
  port: 80
  targetPort: 8080

resources:
  requests:
    cpu: 200m
    memory: 384Mi
  limits:
    cpu: 500m
    memory: 512Mi

env:
  SPRING_PROFILES_ACTIVE: "dev"
  DB_URL: "jdbc:postgresql://postgres-dev:5432/taskdb"

# Nama Kubernetes Secret yang sudah dibuat di cluster (JANGAN taruh password di values.yaml!)
existingSecretName: "taskapi-secrets"
```

### C. `charts/taskapi/values-prod.yaml` (Override Produksi)

Di produksi, kita cukup menimpa bagian yang berbeda saja:

```yaml
replicaCount: 3

resources:
  requests:
    cpu: 500m
    memory: 768Mi
  limits:
    cpu: 1000m
    memory: 1024Mi

env:
  SPRING_PROFILES_ACTIVE: "prod"
  DB_URL: "jdbc:postgresql://postgres-prod.internal:5432/taskdb"
```

## 4. Step 3: Template `deployment.yaml` Khusus Spring Boot 3 (Dengan Actuator Probes!)

Perhatikan bagaimana kita menyambungkan endpoint **`/actuator/health/liveness`** dan **`/actuator/health/readiness`** dari Part 7 langsung ke `templates/deployment.yaml`, plus `startupProbe` agar JVM punya waktu warming-up tanpa keburu dibunuh Kubernetes!

Buat `charts/taskapi/templates/deployment.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ .Release.Name }}
  labels:
    app: {{ .Chart.Name }}
spec:
  replicas: {{ .Values.replicaCount }}
  selector:
    matchLabels:
      app: {{ .Chart.Name }}
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0 # Zero-downtime: Pod baru harus Ready dulu sebelum Pod lama dimatikan!
      maxSurge: 1
  template:
    metadata:
      labels:
        app: {{ .Chart.Name }}
      annotations:
        prometheus.io/scrape: "true"
        prometheus.io/path: "/actuator/prometheus"
        prometheus.io/port: "8080"
    spec:
      terminationGracePeriodSeconds: 40 # Lebih besar dari timeout-per-shutdown-phase Spring (30s)!
      containers:
        - name: {{ .Chart.Name }}
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          imagePullPolicy: {{ .Values.image.pullPolicy }}
          ports:
            - containerPort: {{ .Values.service.targetPort }}
          env:
            - name: SPRING_PROFILES_ACTIVE
              value: {{ .Values.env.SPRING_PROFILES_ACTIVE | quote }}
            - name: DB_URL
              value: {{ .Values.env.DB_URL | quote }}
          envFrom:
            - secretRef:
                name: {{ .Values.existingSecretName }}
          resources:
            {{- toYaml .Values.resources | nindent 12 }}
          startupProbe:
            httpGet:
              path: /actuator/health/liveness
              port: {{ .Values.service.targetPort }}
            failureThreshold: 30
            periodSeconds: 5
          livenessProbe:
            httpGet:
              path: /actuator/health/liveness
              port: {{ .Values.service.targetPort }}
            periodSeconds: 10
          readinessProbe:
            httpGet:
              path: /actuator/health/readiness
              port: {{ .Values.service.targetPort }}
            periodSeconds: 5
```

## 5. Step 4: Perintah Helm Sehari-Hari di Kerja & CI/CD

Hafalkan 6 perintah Helm ini, karena inilah yang dipakai setiap hari di pipeline GitLab CI / GitHub Actions perusahaan:

```bash
# 1. Validasi sintaks Chart sebelum deploy (wajib di CI!)
helm lint charts/taskapi

# 2. Preview YAML hasil render tanpa menyentuh cluster (dry-run lokal)
helm template taskapi charts/taskapi -f charts/taskapi/values-prod.yaml

# 3. Install baru atau upgrade release yang sudah ada (idempoten, standar CI/CD!)
helm upgrade --install taskapi charts/taskapi \
  --namespace production --create-namespace \
  -f charts/taskapi/values-prod.yaml \
  --set image.tag=1.0.1 \
  --atomic --timeout 5m

# 4. Lihat status & riwayat revisi release
helm list -n production
helm history taskapi -n production

# 5. Rollback instan ke revisi sebelumnya jika ada bug di produksi!
helm rollback taskapi 1 -n production
```

> **Pro Tip `--atomic`:** Jika upgrade gagal (misal Pod Spring Boot baru gagal `readinessProbe` karena error migrasi DB), flag `--atomic` otomatis me-rollback cluster ke versi sebelumnya yang sehat!

## 6. Cheat Sheet Persiapan Interview Loker Java Spring Boot

Simpan ringkasan ini sebagai catatan cepat sebelum wawancara teknis:

1. **Java 21:** Bedanya `record` vs `class`, `Optional.orElse()` vs `orElseGet()`, `HashMap` vs `ConcurrentHashMap`, dan apa manfaat **Virtual Threads**.
2. **Spring Core:** Cara kerja **IoC Container**, **Bean Lifecycle & Scope** (default `singleton`!), dan kenapa **Constructor Injection** lebih baik daripada Field Injection `@Autowired`.
3. **JPA / Hibernate:** Apa itu **N+1 Query Problem** dan solusinya (`JOIN FETCH` / `@EntityGraph`), kenapa `open-in-view: false`, jebakan **self-invocation** di `@Transactional`, serta fungsi **Flyway**.
4. **Spring Security 6:** Cara kerja `SecurityFilterChain`, stateless JWT (`HttpOnly` Cookie vs Bearer), dan bedanya `401 Unauthorized` vs `403 Forbidden`.
5. **Distributed System:** Kapan pakai **Redis** vs **Kafka**, **Transactional Outbox Pattern**, idempotency consumer, dan **Dead Letter Topic (DLT)**.
6. **Production & DevOps:** Layered Docker + `-XX:MaxRAMPercentage=75.0`, beda **Liveness vs Readiness Probe** (`/actuator/health`), dan manfaat **Helm Chart** (`values.yaml`, `helm upgrade --install --atomic`, `helm rollback`).

## 7. Referensi Dokumentasi Resmi

- [Helm Official Documentation](https://helm.sh/docs/)
- [Kubernetes - Configure Liveness, Readiness, and Startup Probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
- [Spring Boot on Kubernetes Official Guide](https://spring.io/guides/topicals/spring-on-kubernetes)

---

## Tantangan Mini

### Tantangan 1: Kenapa Jangan Menaruh `DB_PASS` atau `JWT_SECRET` di `values-prod.yaml`?
Seorang junior menaruh `DB_PASS: "rahasia123"` langsung di dalam `values-prod.yaml` lalu men-commit-nya ke Git. Apa risikonya dan bagaimana cara yang aman di Helm?

<details>
<summary>Lihat solusi</summary>

`values-prod.yaml` biasanya disimpan di Git repository, sehingga menaruh password di sana langsung membocorkan kredensial produksi ke seluruh histori Git! Cara aman di Helm: cukup referensikan `existingSecretName` lewat `envFrom: secretRef` (seperti di template kita di atas), sementara isi Kubernetes Secret-nya dikelola oleh **External Secrets Operator (AWS Secrets Manager / Vault)** atau **Sealed Secrets** / **Helm Secrets (SOPS)**.

</details>

### Tantangan 2: Kenapa `terminationGracePeriodSeconds` (40s) Harus Lebih Besar dari `timeout-per-shutdown-phase` (30s)?
Lihat konfigurasi `deployment.yaml` kita di atas (`terminationGracePeriodSeconds: 40`) dan `application.yml` Part 7 (`timeout-per-shutdown-phase: 30s`). Apa yang terjadi jika dibalik (K8s 15 detik, Spring 30 detik)?

<details>
<summary>Lihat solusi</summary>

Jika Kubernetes hanya memberi waktu 15 detik, pada detik ke-15 Kubernetes langsung mengirim **`SIGKILL` (bunuh paksa)** padahal Spring Boot masih butuh waktu sampai 30 detik untuk menyelesaikan transaksi yang berjalan dan menutup HikariCP pool dengan bersih! Oleh karena itu `terminationGracePeriodSeconds` Kubernetes harus selalu diberi buffer lebih lama (misal +10 detik) dibanding batas graceful shutdown Spring Boot.

</details>

---

**Bagian sebelumnya:** [Bagian 7 - Actuator, Observability, Layered Docker, & JVM Tuning](/blog/springboot-dasar-07-actuator-observability-docker-jvm)

**Ingin memperdalam fondasi ekosistem pendukungnya?** Kamu juga bisa melengkapi catatan belajarmu dengan seri [Belajar Docker dari Dasar](/blog/docker-dasar-01-pengenalan), [Belajar Kubernetes dari Dasar](/blog/kubernetes-dasar-01-pengenalan), [Belajar Apache Kafka](/blog/kafka-dasar-01-pengenalan-kraft-docker-compose), dan [Belajar PostgreSQL](/blog/postgres-dasar-01-pengenalan-docker-compose)!
