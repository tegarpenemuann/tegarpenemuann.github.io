---
title: "Step-by-Step Case Study: Building a Production REST API Helm Chart (Deployment, Probes, ConfigMap Checksum, Ingress, & HPA)"
---

# Step-by-Step Case Study: Building a Production REST API Helm Chart (Deployment, Probes, ConfigMap Checksum, Ingress, & HPA)

Let us assemble a **production-grade Helm Chart** step by step for a REST API (`order-api` on port `8080`) featuring **Liveness & Readiness Probes**, **Automatic Pod Rollout on ConfigMap Changes (Checksum Annotation)**, **TLS Ingress**, **HPA (HorizontalPodAutoscaler)**, and 3-stage validation (`helm lint`, `helm template`, `--dry-run`)!

## 1. Step 1: Design Clean, Structured `values.yaml`

Update `order-api-chart/values.yaml`:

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

## 3. Step 3: `templates/deployment.yaml` (With ConfigMap Checksum Rollout & Non-Root Security!)

Pay close attention to `spec.template.metadata.annotations` below:
- By default, Kubernetes **does NOT restart Pods** when a `ConfigMap` changes!
- Adding a `checksum/config` annotation that hashes rendered `configmap.yaml` with SHA-256 ensures that editing `LOG_LEVEL` in `values.yaml` and running `helm upgrade` triggers a **Zero-Downtime Rolling Restart** automatically!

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
        # Triggers automatic rolling Pod restart whenever ConfigMap data changes!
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

## 5. Step 5: 3-Stage Validation Before Deploying to Your Cluster!

```bash
# 1. Lint Chart structure & best practices
helm lint ./order-api-chart

# 2. Render & inspect raw YAML locally (verify checksum/config & indentation!)
helm template order-api ./order-api-chart --debug

# 3. Server-side dry-run against Kubernetes API Server without creating Pods
helm upgrade --install order-api ./order-api-chart -n dev --create-namespace --dry-run
```

## 6. Official References

- [Helm Tips & Tricks - Automatically Roll Deployments (`checksum/config`)](https://helm.sh/docs/howto/charts_tips_and_tricks/#automatically-roll-deployments)
- [Kubernetes HorizontalPodAutoscaler (`autoscaling/v2`) Docs](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/)

---

## Mini Challenges

### Challenge 1: Why Omit `replicas` in `deployment.yaml` When `autoscaling.enabled` Is `true`?
Look at the `if not .Values.autoscaling.enabled` guard in `deployment.yaml` above. What happens during a peak-hour `helm upgrade` if `replicas: 2` stays hardcoded while HPA has already scaled the app up to `8` Pods?

<details>
<summary>Show solution</summary>

If `replicas: 2` remains in the Deployment manifest, every CI/CD `helm upgrade` during peak traffic **forcefully scales the service down from 8 Pods to 2** before HPA slowly scales it back up, triggering latency spikes or outages! Omitting `replicas` when HPA is active lets HPA own replica scaling 100%!

</details>

### Challenge 2: `helm template` vs `helm install --dry-run`
When can `helm template` succeed cleanly while `helm install --dry-run` fails?

<details>
<summary>Show solution</summary>

`helm template` runs **100% locally** (checking only Go template syntax and YAML validity) without contacting a cluster! **`helm install --dry-run`** submits rendered manifests to the **Kubernetes API Server**, catching deprecated `apiVersion` errors on newer clusters (v1.30+), missing CRDs, or RBAC permission denials.

</details>

---

**Previous part:** [Part 4 - Mastering Go Templates, Sprig, & `_helpers.tpl`](/en/blog/helm-k8s-04-go-template-sprig-flow-control-named-templates) | **Next part:** [Part 6 - Subcharts, Dependencies (`Chart.lock`), Umbrella Charts, & Library Charts](/en/blog/helm-k8s-06-subcharts-dependencies-library-charts-umbrella)
