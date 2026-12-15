---
title: "Studi Kasus Step-by-Step: Membangun Helm Chart Produksi untuk REST API (Deployment, Probes, ConfigMap Checksum, Ingress, & HPA)"
---

# Studi Kasus Step-by-Step: Membangun Helm Chart Produksi untuk REST API (Deployment, Probes, ConfigMap Checksum, Ingress, & HPA)

Mari praktek langsung merakit **Helm Chart siap produksi** untuk REST API (`order-api` di port `8080`) lengkap dengan **Liveness & Readiness Probes**, **Auto-Restart saat ConfigMap berubah (Checksum Annotation)**, **Ingress TLS**, **HPA (HorizontalPodAutoscaler)**, dan validasi `helm lint` + `--dry-run`!

## 1. Step 1: Susun `values.yaml` yang Bersih & Terstruktur

Buat/ganti isi `order-api-chart/values.yaml`:

```yaml
replicaCount: 2

image:
  repository: ghcr.io/username/order-api
  tag: "1.0.0"
  pullPolicy: IfNotPresent

service:
  type: ClusterIP
  port: 80
  targetPort: 8080

env:
  APP_PORT: "8080"
  APP_ENV: "production"
  LOG_LEVEL: "info"

probes:
  path: /healthz
  initialDelaySeconds: 5
  periodSeconds: 10

resources:
  requests:
    cpu: 100m
    memory: 128Mi
  limits:
    cpu: 500m
    memory: 256Mi

ingress:
  enabled: false
  className: nginx
  host: api.example.com
  tlsSecretName: ""

autoscaling:
  enabled: true
  minReplicas: 2
  maxReplicas: 10
  targetCPUUtilizationPercentage: 75
```

## 2. Step 2: `templates/configmap.yaml`

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ include "order-api.fullname" . }}-config
  labels:
    {{- include "order-api.labels" . | nindent 4 }}
data:
  {{- range $key, $val := .Values.env }}
  {{ $key }}: {{ $val | quote }}
  {{- end }}
```

## 3. Step 3: `templates/deployment.yaml` (Dengan Trik Checksum ConfigMap & Non-Root Security!)

Perhatikan trik wajib produksi pada bagian `spec.template.metadata.annotations` di bawah ini:
- Secara bawaan, Kubernetes **TIDAK me-restart Pod** saat `ConfigMap` berubah!
- Dengan menambahkan anotasi `checksum/config` yang menghitung hash SHA-256 isi `configmap.yaml` secara dinamis, setiap kali kamu mengubah `LOG_LEVEL` di `values.yaml` lalu `helm upgrade`, nilai anotasi berubah -> Kubernetes otomatis menjalankan **Zero-Downtime Rolling Restart**!

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ include "order-api.fullname" . }}
  labels:
    {{- include "order-api.labels" . | nindent 4 }}
spec:
  {{- if not .Values.autoscaling.enabled }}
  replicas: {{ .Values.replicaCount }}
  {{- end }}
  selector:
    matchLabels:
      {{- include "order-api.selectorLabels" . | nindent 6 }}
  template:
    metadata:
      labels:
        {{- include "order-api.selectorLabels" . | nindent 8 }}
      annotations:
        # Otomatis memicu rolling restart Pod saat isi ConfigMap berubah!
        checksum/config: {{ include (print $.Template.BasePath "/configmap.yaml") . | sha256sum }}
    spec:
      securityContext:
        runAsNonRoot: true
        runAsUser: 10001
      containers:
        - name: {{ .Chart.Name }}
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}"
          imagePullPolicy: {{ .Values.image.pullPolicy }}
          ports:
            - name: http
              containerPort: {{ .Values.service.targetPort }}
              protocol: TCP
          envFrom:
            - configMapRef:
                name: {{ include "order-api.fullname" . }}-config
          readinessProbe:
            httpGet:
              path: {{ .Values.probes.path }}
              port: http
            initialDelaySeconds: {{ .Values.probes.initialDelaySeconds }}
            periodSeconds: {{ .Values.probes.periodSeconds }}
          livenessProbe:
            httpGet:
              path: {{ .Values.probes.path }}
              port: http
            initialDelaySeconds: 15
            periodSeconds: 20
          resources:
            {{- toYaml .Values.resources | nindent 12 }}
```

## 4. Step 4: `templates/service.yaml`, `templates/ingress.yaml`, & `templates/hpa.yaml`

**`templates/service.yaml`:**
```yaml
apiVersion: v1
kind: Service
metadata:
  name: {{ include "order-api.fullname" . }}
  labels:
    {{- include "order-api.labels" . | nindent 4 }}
spec:
  type: {{ .Values.service.type }}
  ports:
    - port: {{ .Values.service.port }}
      targetPort: http
      protocol: TCP
      name: http
  selector:
    {{- include "order-api.selectorLabels" . | nindent 4 }}
```

**`templates/ingress.yaml`:**
```yaml
{{- if .Values.ingress.enabled }}
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: {{ include "order-api.fullname" . }}
  labels:
    {{- include "order-api.labels" . | nindent 4 }}
spec:
  ingressClassName: {{ .Values.ingress.className }}
  {{- if .Values.ingress.tlsSecretName }}
  tls:
    - hosts:
        - {{ .Values.ingress.host | quote }}
      secretName: {{ .Values.ingress.tlsSecretName }}
  {{- end }}
  rules:
    - host: {{ .Values.ingress.host | quote }}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: {{ include "order-api.fullname" . }}
                port:
                  name: http
{{- end }}
```

**`templates/hpa.yaml`:**
```yaml
{{- if .Values.autoscaling.enabled }}
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: {{ include "order-api.fullname" . }}
  labels:
    {{- include "order-api.labels" . | nindent 4 }}
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: {{ include "order-api.fullname" . }}
  minReplicas: {{ .Values.autoscaling.minReplicas }}
  maxReplicas: {{ .Values.autoscaling.maxReplicas }}
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: {{ .Values.autoscaling.targetCPUUtilizationPercentage }}
{{- end }}
```

## 5. Step 5: Validasi 3 Tahap Sebelum Deploy ke Cluster!

```bash
# 1. Lint struktur Chart & praktik terbaik
helm lint ./order-api-chart

# 2. Render & inspeksi YAML mentah secara lokal (cek checksum/config & indentasi!)
helm template order-api ./order-api-chart --debug

# 3. Simulasi server-side dry-run ke Kubernetes API Server tanpa benar-benar membuat Pod
helm upgrade --install order-api ./order-api-chart -n dev --create-namespace --dry-run
```

## 6. Referensi Dokumentasi Resmi

- [Helm Tips & Tricks - Automatically Roll Deployments (`checksum/config`)](https://helm.sh/docs/howto/charts_tips_and_tricks/#automatically-roll-deployments)
- [Kubernetes HorizontalPodAutoscaler (`autoscaling/v2`) Docs](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/)

---

## Tantangan Mini

### Tantangan 1: Kenapa `replicas` di `deployment.yaml` Dihilangkan Saat `autoscaling.enabled` Bernilai `true`?
Lihat blok `if not .Values.autoscaling.enabled` pada `deployment.yaml` di atas. Apa yang terjadi saat `helm upgrade` jika `replicas: 2` tetap ditulis sementara HPA sudah men-scale aplikasi ke `8` Pod saat jam sibuk?

<details>
<summary>Lihat solusi</summary>

Jika `replicas: 2` tetap tertulis di manifest Deployment, setiap kali CI/CD menjalankan `helm upgrade` di jam sibuk, Kubernetes akan **memaksa mengecilkan jumlah Pod dari 8 turun mendadak ke 2** lalu menunggu HPA menaikkan lagi sehingga menyebabkan lonjakan latensi atau downtime! Dengan menghilangkan field `replicas` saat HPA aktif, jumlah replika 100% dikendalikan oleh HPA!

</details>

### Tantangan 2: Apa Bedanya `helm template` vs `helm install --dry-run`?
Kapan `helm template` lolos 100% bersih tetapi `helm install --dry-run` gagal?

<details>
<summary>Lihat solusi</summary>

`helm template` hanya berjalan **100% lokal** (mengecek sintaks Go Template & YAML), tanpa menghubungi Kubernetes cluster! Sedangkan **`helm install --dry-run`** mengirim hasil render ke **Kubernetes API Server** untuk memvalidasi skema API (`apiVersion` yang sudah deprecated di cluster v1.30+, izin RBAC, atau CRD yang belum terpasang).

</details>

---

**Bagian sebelumnya:** [Bagian 4 - Menguasai Go Template, Sprig, & `_helpers.tpl`](/blog/helm-k8s-04-go-template-sprig-flow-control-named-templates) | **Bagian berikutnya:** [Bagian 6 - Subcharts, Dependencies (`Chart.lock`), Umbrella Chart, & Library Charts](/blog/helm-k8s-06-subcharts-dependencies-library-charts-umbrella)
