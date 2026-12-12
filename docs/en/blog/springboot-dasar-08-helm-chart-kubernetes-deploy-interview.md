---
title: "Deploying Spring Boot to Kubernetes with Helm Charts (values.yaml, Probes, Rollback) & Java Interview Cheat Sheet"
---

# Deploying Spring Boot to Kubernetes with Helm Charts (`values.yaml`, Probes, Rollback) & Java Interview Cheat Sheet

Almost every modern **Java Spring Boot** job description at banks, fintechs, and cloud-native companies lists: *"Experience with Docker, Kubernetes, and **Helm**"*.

Many backend developers ask: *"What exactly is Helm, and why not just run `kubectl apply -f deployment.yaml`?"*

In this final part, you will learn **Helm from scratch** by packaging our **Spring Boot 3** microservice into a production **Helm Chart** (`values-dev.yaml` vs `values-prod.yaml`, Actuator probes, `--atomic` upgrades, and 3-second rollbacks), followed by a **Java Spring Boot Interview Cheat Sheet**!

## 1. Beginner Analogy: What Is Helm?

- **Kubernetes** is your cluster operating system.
- **Helm** is the **Package Manager (`npm` / `apt` / `Maven`) + Template Engine for Kubernetes**!

Suppose one Spring Boot microservice (`taskapi`) needs 5 Kubernetes YAML manifests (`deployment.yaml`, `service.yaml`, `configmap.yaml`, `ingress.yaml`, `hpa.yaml`) across **3 environments** (`dev`, `staging`, `prod`), each with different replica counts, memory limits, and database URLs:

- **Without Helm:** you copy-paste 15 YAML files (5 files x 3 envs), risking typos, drift, and painful manual rollbacks!
- **With Helm:** you write **1 reusable set of templates** inside `templates/`, and override per-environment settings in tiny **`values-dev.yaml`** and **`values-prod.yaml`** files! Helm also versions every deployment so if a 2 PM release breaks, `helm rollback taskapi 1` restores the healthy version in seconds!

```mermaid
flowchart LR
    T["templates/ (Deployment, Service, Ingress)"] --> ENGINE["Helm Template Engine"]
    V["values-prod.yaml (image tag, replicas, RAM, env)"] --> ENGINE
    ENGINE -->|"helm upgrade --install"| K8S["Kubernetes Cluster (Pods + Service)"]
```

## 2. Step 1: Install Helm & Scaffold a Chart

Install the Helm CLI from [helm.sh](https://helm.sh/docs/intro/install/) (Windows: `winget install Helm.Helm`, macOS: `brew install helm`), then scaffold a chart inside your Spring Boot repository:

```bash
helm create charts/taskapi
```

Core directory layout inside `charts/taskapi/`:

```text
charts/taskapi/
├── Chart.yaml          # Chart metadata (name, chart version, appVersion)
├── values.yaml         # Default values (local / dev)
├── values-prod.yaml    # Production overrides (more replicas, higher RAM)
└── templates/
    ├── deployment.yaml # Spring Boot Deployment template + Actuator probes
    ├── service.yaml    # ClusterIP Service template
    └── configmap.yaml  # Non-sensitive config (DB_URL, SPRING_PROFILES_ACTIVE)
```

## 3. Step 2: Writing `Chart.yaml`, `values.yaml`, & `values-prod.yaml`

### A. `charts/taskapi/Chart.yaml`

```yaml
apiVersion: v2
name: taskapi
description: Helm chart for Spring Boot 3 Task API microservice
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

# Reference an existing Kubernetes Secret (NEVER store plaintext passwords in values.yaml!)
existingSecretName: "taskapi-secrets"
```

### C. `charts/taskapi/values-prod.yaml` (Production Overrides)

Override only what differs in production:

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

## 4. Step 3: Spring Boot 3 `templates/deployment.yaml` (With Actuator Probes!)

Watch how cleanly we wire **`/actuator/health/liveness`** and **`/actuator/health/readiness`** from Part 7 into `templates/deployment.yaml`, plus a `startupProbe` so the JVM has room to boot without premature kills!

Create `charts/taskapi/templates/deployment.yaml`:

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
      maxUnavailable: 0 # Zero-downtime: wait for new Pod to become Ready before killing old Pod!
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
      terminationGracePeriodSeconds: 40 # Greater than Spring timeout-per-shutdown-phase (30s)!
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

## 5. Step 4: Daily Helm Commands Used in Real CI/CD Pipelines

Memorize these 6 Helm commands used every day in GitLab CI and GitHub Actions:

```bash
# 1. Validate Chart syntax before deploying (run in CI!)
helm lint charts/taskapi

# 2. Preview rendered Kubernetes YAML locally without touching a cluster
helm template taskapi charts/taskapi -f charts/taskapi/values-prod.yaml

# 3. Idempotent install or upgrade (industry CI/CD standard!)
helm upgrade --install taskapi charts/taskapi \
  --namespace production --create-namespace \
  -f charts/taskapi/values-prod.yaml \
  --set image.tag=1.0.1 \
  --atomic --timeout 5m

# 4. Inspect releases and revision history
helm list -n production
helm history taskapi -n production

# 5. Instant rollback to a previous healthy revision!
helm rollback taskapi 1 -n production
```

> **Pro Tip (`--atomic`):** If the new Spring Boot Pod fails its `readinessProbe` (for example due to a bad migration or missing secret), `--atomic` automatically rolls the release back to the last healthy revision!

## 6. Java Spring Boot Technical Interview Cheat Sheet

Keep this checklist handy before technical interviews:

1. **Java 21:** `record` vs `class`, `Optional.orElse()` vs `orElseGet()`, `HashMap` vs `ConcurrentHashMap`, and why **Virtual Threads** boost blocking I/O throughput.
2. **Spring Core:** How the **IoC Container** works, **Bean Scopes** (default `singleton`), and why **Constructor Injection** beats `@Autowired` field injection.
3. **JPA / Hibernate:** Solving **N+1 Queries** (`JOIN FETCH` / `@EntityGraph`), why `open-in-view: false`, `@Transactional` **self-invocation** trap, and **Flyway** checksum immutability.
4. **Spring Security 6:** `SecurityFilterChain` Lambda DSL, stateless JWT (`HttpOnly` Cookies vs Bearer), and `401 Unauthorized` vs `403 Forbidden`.
5. **Distributed Systems:** **Redis** caching + eviction vs **Kafka** event-driven messaging, **Transactional Outbox Pattern**, idempotent consumers, and **Dead Letter Topics (DLT)**.
6. **Production & DevOps:** Layered Docker + `-XX:MaxRAMPercentage=75.0`, **Liveness vs Readiness Probes** (`/actuator/health`), and **Helm Charts** (`values.yaml`, `helm upgrade --install --atomic`, `helm rollback`).

## 7. Official References

- [Helm Official Documentation](https://helm.sh/docs/)
- [Kubernetes - Configure Liveness, Readiness, and Startup Probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
- [Spring Boot on Kubernetes Official Guide](https://spring.io/guides/topicals/spring-on-kubernetes)

---

## Mini Challenges

### Challenge 1: Why Must `DB_PASS` or `JWT_SECRET` Never Be Put in `values-prod.yaml`?
A developer writes `DB_PASS: "secret123"` directly in `values-prod.yaml` and commits it to Git. Why is this a critical mistake and how do production teams manage Helm secrets safely?

<details>
<summary>Show solution</summary>

`values-prod.yaml` is committed to Git, leaking production credentials permanently in commit history! Instead, reference a pre-provisioned `existingSecretName` via `envFrom: secretRef` (as shown in our template above), and populate that Kubernetes Secret using **External Secrets Operator (AWS Secrets Manager / HashiCorp Vault)**, **Sealed Secrets**, or **Helm Secrets (SOPS)**.

</details>

### Challenge 2: Why `terminationGracePeriodSeconds` (40s) Must Exceed `timeout-per-shutdown-phase` (30s)
Look at our `deployment.yaml` (`terminationGracePeriodSeconds: 40`) and Part 7 `application.yml` (`timeout-per-shutdown-phase: 30s`). What goes wrong if Kubernetes only allows 15 seconds while Spring expects 30 seconds?

<details>
<summary>Show solution</summary>

At the 15-second mark, Kubernetes sends **`SIGKILL` (hard kill)** before Spring Boot finishes draining in-flight requests and closing HikariCP database connections! Always give Kubernetes `terminationGracePeriodSeconds` a comfortable buffer (e.g., +10 seconds) beyond Spring Boot's graceful shutdown timeout.

</details>

---

**Previous part:** [Part 7 - Actuator, Observability, Layered Docker, & JVM Tuning](/en/blog/springboot-dasar-07-actuator-observability-docker-jvm)

**Want to go deeper into the supporting stack?** Pair this series with [Learning Docker from Scratch](/en/blog/docker-dasar-01-pengenalan), [Learning Kubernetes from Scratch](/en/blog/kubernetes-dasar-01-pengenalan), [Learning Apache Kafka](/en/blog/kafka-dasar-01-pengenalan-kraft-docker-compose), and [Learning PostgreSQL](/en/blog/postgres-dasar-01-pengenalan-docker-compose)!
