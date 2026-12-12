---
title: "Production Readiness: Spring Boot Actuator, Prometheus Metrics, Multi-Stage Layered Docker, & JVM Container Tuning"
---

# Production Readiness: Spring Boot Actuator, Prometheus Metrics, Multi-Stage Layered Docker, & JVM Container Tuning

Before deploying Spring Boot to **Kubernetes with Helm** in Part 8, your JVM app must be **container-native**! Many beginners get surprised in production when Kubernetes kills their Java Pod with **`OOMKilled` (Exit Code 137)** or drops active user transactions during rolling updates.

In this part, we configure the 4 production pillars:
1. **Spring Boot Actuator** (`/actuator/health/liveness` & `/actuator/health/readiness`) + **Graceful Shutdown**.
2. **Observability:** **Micrometer / Prometheus** metrics & **Structured JSON Logging** (ready for ELK / Grafana Loki).
3. **Multi-Stage Layered Dockerfile** (fast cached builds, small JRE image, non-root user).
4. **JVM Container Memory Tuning** (`-XX:MaxRAMPercentage=75.0`).

## 1. Step 1: Configure Actuator Probes, Prometheus, & Graceful Shutdown

Add `micrometer-registry-prometheus` to `pom.xml` (alongside `spring-boot-starter-actuator`):

```xml
<dependency>
    <groupId>io.micrometer</groupId>
    <artifactId>micrometer-registry-prometheus</artifactId>
</dependency>
```

Enable **Kubernetes Probes**, **Graceful Shutdown**, **Java 21 Virtual Threads**, and **Structured JSON Logs** (built-in since Spring Boot 3.4!) in `application.yml`:

```yaml
server:
  port: 8080
  shutdown: graceful # Finish in-flight HTTP requests before stopping the Pod!

spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
  threads:
    virtual:
      enabled: true # Enable Java 21 Virtual Threads!

logging:
  structured:
    format:
      console: ecs # Spring Boot 3.4+: structured JSON (ECS/Logstash/GELF) ready for ELK!

management:
  endpoint:
    health:
      probes:
        enabled: true # Exposes /actuator/health/liveness & /actuator/health/readiness
      show-details: when_authorized
  endpoints:
    web:
      exposure:
        include: health,info,prometheus # NEVER expose "*" in production!
```

### Liveness Probe vs Readiness Probe (Favorite K8s + Spring Interview Question!)

| Probe Endpoint | Question Kubernetes Asks | Kubernetes Action on Failure |
|---|---|---|
| `/actuator/health/liveness` | *"Is the JVM process healthy or deadlocked?"* | Kubernetes **restarts the Pod** |
| `/actuator/health/readiness` | *"Is this app ready for traffic (DB/Redis reachable)?"* | Kubernetes **removes the Pod from Service load balancing** (without restarting!) |

## 2. Step 2: Multi-Stage Layered `Dockerfile` (Fast, Lean, Non-Root!)

Why use a **Layered JAR** instead of a plain `COPY target/*.jar app.jar`?
Roughly 95% of a Spring Boot Fat JAR is **dependencies (`BOOT-INF/lib`)** that rarely change, while your app code is just a few hundred KB. Splitting layers via `layertools` lets Docker cache dependencies so rebuilds and image pushes take **~2 seconds**!

Create `Dockerfile` in your project root:

```dockerfile
# --- Stage 1: Build JAR & Extract Layers ---
FROM eclipse-temurin:21-jdk-alpine AS builder
WORKDIR /workspace

COPY mvnw pom.xml ./
COPY .mvn .mvn
# Cache Maven dependencies in their own Docker layer
RUN ./mvnw -B dependency:go-offline

COPY src src
RUN ./mvnw -B package -DskipTests
RUN java -Djarmode=tools -jar target/*.jar extract --layers --launcher --destination extracted

# --- Stage 2: Lean JRE Runtime + Non-Root User ---
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

# Security: NEVER run Java containers as root!
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=builder /workspace/extracted/dependencies/ ./
COPY --from=builder /workspace/extracted/spring-boot-loader/ ./
COPY --from=builder /workspace/extracted/snapshot-dependencies/ ./
COPY --from=builder /workspace/extracted/application/ ./

USER appuser
EXPOSE 8080

# Safe container JVM tuning: cap Heap at 75% of container memory limit!
ENV JAVA_OPTS="-XX:MaxRAMPercentage=75.0 -XX:+UseG1GC -XX:+ExitOnOutOfMemoryError"

ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS org.springframework.boot.loader.launch.JarLauncher"]
```

## 3. Why `-XX:MaxRAMPercentage=75.0` Prevents `OOMKilled`

Inside a Kubernetes container (e.g., `limits.memory: 512Mi`), JVM memory is **NOT just the Heap**! Total container RSS equals:

```text
Total Container RAM = Heap (~75%) + Metaspace + Thread Stacks + Code Cache + Direct Buffers (~25%)
```

- If you hardcode `-Xmx512m` inside a `512Mi` container, once Metaspace and native memory add ~100 MB, total RSS hits **612 MB > 512 MiB**, and the Linux kernel immediately kills the Pod with **`OOMKilled` (Exit Code 137)**!
- With **`-XX:MaxRAMPercentage=75.0`**, the JVM automatically scales Heap to 75% of Kubernetes `limits.memory`, reserving 25% headroom for non-heap memory and automatically adapting whenever you resize RAM in Helm `values.yaml`!

## 4. Test the Container Locally

```bash
docker build -t taskapi:1.0.0 .
docker run --rm -p 8080:8080 --memory=512m \
  -e DB_URL=jdbc:postgresql://host.docker.internal:5432/taskdb \
  -e APP_JWT_SECRET="super-long-production-secret-minimum-32-chars" \
  taskapi:1.0.0

# Verify Kubernetes probes & Prometheus metrics!
curl -s http://localhost:8080/actuator/health/liveness
curl -s http://localhost:8080/actuator/health/readiness
curl -s http://localhost:8080/actuator/prometheus | head -n 15
```

## 5. Official References

- [Spring Boot Actuator - Production-Ready Features](https://docs.spring.io/spring-boot/reference/actuator/index.html)
- [Spring Boot - Efficient Container Images (Layered JARs)](https://docs.spring.io/spring-boot/reference/packaging/container-images/efficient-images.html)
- [Spring Boot 3.4 - Structured Logging](https://docs.spring.io/spring-boot/reference/features/logging.html#features.logging.structured)

---

## Mini Challenges

### Challenge 1: Why Use `jre-alpine` in Stage 2 Instead of `jdk-alpine`?
In our `Dockerfile`, Stage 1 uses `eclipse-temurin:21-jdk-alpine` while Stage 2 uses `eclipse-temurin:21-jre-alpine`. Name two key production benefits of this split.

<details>
<summary>Show solution</summary>

1. **Smaller image size:** The JRE runtime excludes `javac`, Maven, and source files, resulting in much smaller images and faster Pod pull/autoscaling times in Kubernetes.
2. **Reduced attack surface:** Production containers hold no build tools or raw source code, and running as non-root `USER appuser` limits blast radius if the app is ever compromised.

</details>

### Challenge 2: Why `server.shutdown: graceful` Matters During Rolling Updates
What happens to an active 2-second bank transfer request when Kubernetes terminates an old Pod during a deployment if `server.shutdown` is `immediate` vs `graceful`?

<details>
<summary>Show solution</summary>

With `immediate`, the JVM cuts active HTTP sockets abruptly, returning `502 Bad Gateway` errors and risking half-finished workflows. With `graceful`, once Kubernetes sends `SIGTERM`, Spring Boot stops accepting new requests and **waits up to 30 seconds (`timeout-per-shutdown-phase`) for active requests to finish** before cleanly closing DB pools and exiting (*zero-downtime rolling updates*).

</details>

---

**Previous part:** [Part 6 - Testing with JUnit 5, Mockito, & Testcontainers](/en/blog/springboot-dasar-06-testing-junit5-mockito-testcontainers) | **Next part:** [Part 8 - Deploying Spring Boot to Kubernetes with Helm Charts (`values.yaml`, Probes, Rollback) & Java Interview Cheat Sheet](/en/blog/springboot-dasar-08-helm-chart-kubernetes-deploy-interview)
