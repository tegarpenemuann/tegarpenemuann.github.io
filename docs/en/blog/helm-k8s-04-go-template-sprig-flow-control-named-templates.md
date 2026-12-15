---
title: "Mastering Go Templates in Helm: Built-in Objects, Sprig Pipelines, Control Flow, & Named Templates (_helpers.tpl)"
---

# Mastering Go Templates in Helm: Built-in Objects, Sprig Pipelines, Control Flow, & Named Templates (`_helpers.tpl`)

Many engineers hesitate the first time they open a Helm `templates/` directory full of curly-brace expressions. Once you grasp the **4 core pillars of Go Templates + Sprig** in this part, reading and writing even massive open-source Helm Charts becomes second nature!

## 1. The Four Essential Built-in Objects

When Helm renders templates, it injects a root context object `.` exposing 4 everyday namespaces:

| Helm Object | Contents | Examples |
|---|---|---|
| **`.Values`** | Merged values from `values.yaml` + `-f` / `--set` overrides | `.Values.replicaCount`, `.Values.image.repository` |
| **`.Release`** | Metadata about the current Release | `.Release.Name`, `.Release.Namespace`, `.Release.Revision` |
| **`.Chart`** | Metadata from `Chart.yaml` | `.Chart.Name`, `.Chart.Version`, `.Chart.AppVersion` |
| **`.Files`** | Access to non-template files bundled inside the Chart | `.Files.Get "config/app.conf"` |

## 2. Pipelines (`|`), Sprig Functions, & Whitespace Trimming

Helm ships with 70+ utility functions from the **Sprig** library (`quote`, `default`, `upper`, `b64enc`, `toYaml`, `nindent`, `sha256sum`, `required`) chained via Unix-style pipes `|`!

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  # Using the active Release Name
  name: {{ .Release.Name }}-config
data:
  # 1. quote: always wrap strings safely in double quotes
  APP_ENV: {{ .Values.env.appEnv | default "production" | quote }}

  # 2. upper & default: falls back to "INFO" if unset
  LOG_LEVEL: {{ .Values.env.logLevel | default "info" | upper | quote }}

  # 3. required: fail helm install immediately if a mandatory field is missing!
  DB_HOST: {{ required "values.database.host is required!" .Values.database.host | quote }}
```

### Must-Know Trick: Whitespace Trimming (`-` inside template tags)

Without hyphens (`-`), `if` and `range` blocks leave **extra blank lines** in rendered YAML. Placing `-` on the left trims leading whitespace/newlines, while `-` on the right trims trailing whitespace/newlines:

```yaml
spec:
  {{- if not .Values.autoscaling.enabled }}
  replicas: {{ .Values.replicaCount }}
  {{- end }}
  template:
    spec:
      containers:
        - name: {{ .Chart.Name }}
          # toYaml + nindent 12: renders the resources map indented cleanly by 12 spaces!
          resources:
            {{- toYaml .Values.resources | nindent 12 }}
```

> **Golden `toYaml | nindent N` Rule:** Always prefer `nindent` (*newline + indent*) over `indent`! `nindent 12` inserts a fresh newline and indents **every single line** by 12 spaces so YAML indentation errors never happen!

## 3. Control Flow: `if/else`, `with`, & `range` (Looping Maps & Lists)

### A. `range` to Emit Dynamic Environment Variables!

In `values.yaml`:
```yaml
env:
  APP_PORT: "8080"
  APP_ENV: "production"
  OTEL_SERVICE_NAME: "order-api"
```

In `templates/configmap.yaml`:
```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ include "order-api.fullname" . }}-env
data:
  {{- range $key, $val := .Values.env }}
  {{ $key }}: {{ $val | quote }}
  {{- end }}
```

### B. The `.` Scope Trap Inside `with` and `range` (Always Use `$`!)

Inside a `with` or `range` block, `.` **changes** to point at the current item instead of the root context! To access `.Release.Name` or `.Values` from inside a loop, always reference **`$`** (global root scope):

```yaml
{{- range .Values.extraVolumes }}
- name: {{ $.Release.Name }}-{{ .name }}
  mountPath: {{ .mountPath }}
{{- end }}
```

## 4. Named Templates in `templates/_helpers.tpl` (`define` + `include`)

Never copy-paste standard Kubernetes labels (`app.kubernetes.io/name`, `app.kubernetes.io/instance`) across 6 files! Define them once inside `templates/_helpers.tpl`:

```gotemplate
{{/*
Generates a unique resource name capped at 63 chars (Kubernetes DNS label limit).
*/}}
{{- define "order-api.fullname" -}}
{{- if .Values.fullnameOverride -}}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name .Chart.Name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{/*
Standard Kubernetes labels shared across Deployment, Service, Ingress, & HPA.
*/}}
{{- define "order-api.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" }}
app.kubernetes.io/name: {{ .Chart.Name }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{/*
Selector labels (IMMUTABLE once a Deployment is created!).
*/}}
{{- define "order-api.selectorLabels" -}}
app.kubernetes.io/name: {{ .Chart.Name }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}
```

Invoke them inside `deployment.yaml` via **`include`** (never `template`!) so you can pipe into `nindent`:

```yaml
metadata:
  name: {{ include "order-api.fullname" . }}
  labels:
    {{- include "order-api.labels" . | nindent 4 }}
```

## 5. Official References

- [Helm Chart Template Developer's Guide](https://helm.sh/docs/chart_template_guide/)
- [Sprig Template Function Library Reference](https://masterminds.github.io/sprig/)

---

## Mini Challenges

### Challenge 1: Why Use `include` Instead of `template` When Calling `_helpers.tpl`?
What limitation does Go's built-in `template "order-api.labels" .` action have compared to Helm's `include "order-api.labels" .` function?

<details>
<summary>Show solution</summary>

`template` is a built-in Go action that writes directly to output and **cannot be piped** (you cannot append `| nindent 4`)! **`include`** is a Helm function that returns a **string**, letting you pipe directly into `| nindent 4`, `| trim`, or `| sha256sum`!

</details>

### Challenge 2: Why Must `selectorLabels` Exclude `app.kubernetes.io/version`?
Notice in `_helpers.tpl` above that `order-api.labels` includes `app.kubernetes.io/version`, while `order-api.selectorLabels` **intentionally omits** the version. What breaks during `helm upgrade` if version is placed inside `spec.selector.matchLabels`?

<details>
<summary>Show solution</summary>

A Kubernetes Deployment's **`spec.selector.matchLabels`** field is **immutable after creation**! Including `app.kubernetes.io/version` inside `selectorLabels` causes every `helm upgrade` that bumps `appVersion` (`1.0.0` -> `1.1.0`) to **fail immediately** with `Deployment.apps is invalid: spec.selector: field is immutable`!

</details>

---

**Previous part:** [Part 3 - Helm Chart Structure & Multi-Environment Values](/en/blog/helm-k8s-03-struktur-chart-helm-create-values-multi-env) | **Next part:** [Part 5 - Step-by-Step Case Study: Building a Production REST API Helm Chart (Deployment, Probes, ConfigMap Checksum, Ingress, & HPA)](/en/blog/helm-k8s-05-studi-kasus-step-by-step-chart-api-go-postgres-ingress)
