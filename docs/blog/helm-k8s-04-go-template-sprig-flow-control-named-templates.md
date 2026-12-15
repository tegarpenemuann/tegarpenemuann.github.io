---
title: "Menguasai Go Template di Helm: Built-in Objects, Sprig Pipelines, Control Flow, & Named Templates (_helpers.tpl)"
---

# Menguasai Go Template di Helm: Built-in Objects, Sprig Pipelines, Control Flow, & Named Templates (`_helpers.tpl`)

Banyak developer mundur saat melihat sintaks kurung kurawal di dalam folder `templates/` Helm. Padahal setelah kamu memahami **4 pilar utama Go Template + Sprig** di bagian ini, membaca dan menulis Helm Chart apa pun (termasuk Chart open-source raksasa!) akan terasa sangat mudah!

## 1. Empat Built-in Objects Paling Sering Dipakai

Saat Helm merender file di `templates/`, ia menyediakan objek akar `.` (*root scope*) dengan 4 properti utama:

| Objek Helm | Isi Data | Contoh Nilai |
|---|---|---|
| **`.Values`** | Semua data dari `values.yaml` + override `-f` / `--set` | `.Values.replicaCount`, `.Values.image.repository` |
| **`.Release`** | Informasi Release yang sedang di-deploy | `.Release.Name`, `.Release.Namespace`, `.Release.Revision` |
| **`.Chart`** | Metadata dari `Chart.yaml` | `.Chart.Name`, `.Chart.Version`, `.Chart.AppVersion` |
| **`.Files`** | Membaca file non-template di dalam Chart (misal SQL/config) | `.Files.Get "config/app.conf"` |

## 2. Pipelines (`|`), Fungsi Sprig, & Whitespace Trimming

Helm menyertakan lebih dari 70 fungsi utilitas dari library **Sprig** (`quote`, `default`, `upper`, `b64enc`, `toYaml`, `nindent`, `sha256sum`, `required`) yang dirangkai dengan tanda pipa `|` persis seperti terminal Unix!

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  # Menggunakan nilai dari Release Name
  name: {{ .Release.Name }}-config
data:
  # 1. quote: selalu bungkus string dengan tanda kutip aman
  APP_ENV: {{ .Values.env.appEnv | default "production" | quote }}

  # 2. upper & default: jika kosong otomatis pakai "INFO"
  LOG_LEVEL: {{ .Values.env.logLevel | default "info" | upper | quote }}

  # 3. required: gagalkan helm install jika nilai wajib lupa diisi!
  DB_HOST: {{ required "values.database.host wajib diisi!" .Values.database.host | quote }}
```

### Trik Wajib: Whitespace Trimming (`-` di kiri/kanan tag)

Tanpa tanda minus (`-`), blok `if` atau `range` akan meninggalkan **baris kosong berlebih** di YAML hasil render. Tanda `-` di sisi kiri memakan spasi/baris baru di sebelah kiri, dan `-` di sisi kanan memakan baris baru di sebelah kanan:

```yaml
spec:
  {{- if not .Values.autoscaling.enabled }}
  replicas: {{ .Values.replicaCount }}
  {{- end }}
  template:
    spec:
      containers:
        - name: {{ .Chart.Name }}
          # toYaml + nindent 10: ubah map resources jadi YAML rapi menjorok 10 spasi!
          resources:
            {{- toYaml .Values.resources | nindent 12 }}
```

> **Trik Emas `toYaml | nindent N`:** Gunakan `nindent` (*newline + indent*) bukan `indent`! `nindent 12` otomatis membuat baris baru dan menjorokkan **setiap baris** sebanyak 12 spasi sehingga tidak pernah terjadi error indentasi YAML!

## 3. Control Flow: `if/else`, `with`, & `range` (Looping Map & Slice)

### A. `range` untuk Mencetak Semua Env Vars Dinamis!

Di `values.yaml`:
```yaml
env:
  APP_PORT: "8080"
  APP_ENV: "production"
  OTEL_SERVICE_NAME: "order-api"
```

Di `templates/configmap.yaml`:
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

### B. Jebakan Scope `.` di Dalam `with` dan `range` (Gunakan `$`!)

Di dalam blok `with` atau `range`, titik `.` **berubah** menunjuk ke elemen yang sedang di-loop, bukan lagi ke root! Untuk mengakses `.Release.Name` atau `.Values` dari dalam `range`, selalu gunakan **`$`** (root scope global):

```yaml
{{- range .Values.extraVolumes }}
- name: {{ $.Release.Name }}-{{ .name }}
  mountPath: {{ .mountPath }}
{{- end }}
```

## 4. Named Templates di `templates/_helpers.tpl` (`define` + `include`)

Jangan pernah menulis ulang label Kubernetes (`app.kubernetes.io/name`, `app.kubernetes.io/instance`) di 6 file berbeda! Definisikan sekali di `templates/_helpers.tpl`:

```gotemplate
{{/*
Menghasilkan nama resource unik & aman maks 63 karakter (batas DNS Kubernetes).
*/}}
{{- define "order-api.fullname" -}}
{{- if .Values.fullnameOverride -}}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name .Chart.Name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{/*
Label standar Kubernetes yang dipakai bersama oleh Deployment, Service, Ingress, & HPA.
*/}}
{{- define "order-api.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" }}
app.kubernetes.io/name: {{ .Chart.Name }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{/*
Selector labels (IMMUTABLE setelah Deployment dibuat!).
*/}}
{{- define "order-api.selectorLabels" -}}
app.kubernetes.io/name: {{ .Chart.Name }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}
```

Cara memanggilnya di `deployment.yaml` memakai **`include`** (bukan `template`!) agar bisa di-pipe ke `nindent`:

```yaml
metadata:
  name: {{ include "order-api.fullname" . }}
  labels:
    {{- include "order-api.labels" . | nindent 4 }}
```

## 5. Referensi Dokumentasi Resmi

- [Helm Chart Template Developer's Guide](https://helm.sh/docs/chart_template_guide/)
- [Sprig Template Function Library Reference](https://masterminds.github.io/sprig/)

---

## Tantangan Mini

### Tantangan 1: Kenapa Harus Pakai `include` dan Bukan `template` Saat Memanggil `_helpers.tpl`?
Apa keterbatasan perintah bawaan Go `template "order-api.labels" .` dibanding fungsi Helm `include "order-api.labels" .`?

<details>
<summary>Lihat solusi</summary>

`template` adalah *action* bawaan Go yang langsung mencetak teks ke output dan **tidak bisa dikirim ke pipeline** (tidak bisa ditulis `| nindent 4`)! Sedangkan **`include`** adalah fungsi khusus Helm yang mengembalikan **string**, sehingga bisa langsung digabungkan dengan `| nindent 4`, `| trim`, atau `| sha256sum`!

</details>

### Tantangan 2: Kenapa `selectorLabels` Tidak Boleh Menyertakan `app.kubernetes.io/version`?
Di `_helpers.tpl` di atas, `order-api.labels` memuat `app.kubernetes.io/version`, sedangkan `order-api.selectorLabels` **sengaja tidak** memuat versi. Apa yang rusak saat `helm upgrade` ke versi baru jika versi ikut masuk ke `spec.selector.matchLabels`?

<details>
<summary>Lihat solusi</summary>

Field **`spec.selector.matchLabels`** pada Kubernetes `Deployment` bersifat **immutable (tidak boleh diubah setelah dibuat)**! Jika `app.kubernetes.io/version` dimasukkan ke `selectorLabels`, setiap kali kamu menaikkan `appVersion` dari `1.0.0` ke `1.1.0`, perintah `helm upgrade` akan **gagal total** dengan error `Deployment.apps is invalid: spec.selector: field is immutable`!

</details>

---

**Bagian sebelumnya:** [Bagian 3 - Struktur Helm Chart & Multi-Environment Values](/blog/helm-k8s-03-struktur-chart-helm-create-values-multi-env) | **Bagian berikutnya:** [Bagian 5 - Studi Kasus Step-by-Step: Membangun Chart Produksi API (Deployment, Probes, ConfigMap Checksum, Ingress, & HPA)](/blog/helm-k8s-05-studi-kasus-step-by-step-chart-api-go-postgres-ingress)
