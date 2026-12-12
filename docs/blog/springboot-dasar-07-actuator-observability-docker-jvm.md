---
title: "Production Readiness: Spring Boot Actuator, Prometheus Metrics, Multi-Stage Layered Docker, & JVM Container Tuning"
---

# Production Readiness: Spring Boot Actuator, Prometheus Metrics, Multi-Stage Layered Docker, & JVM Container Tuning

Sebelum kita men-deploy aplikasi Spring Boot ke **Kubernetes dengan Helm** di Part 8, kita harus memastikan aplikasi Java kita **siap hidup di dalam Container Linux**! Banyak pemula kaget ketika aplikasi Spring Boot mereka tiba-tiba di-kill Kubernetes dengan status **`OOMKilled` (Exit Code 137)** atau memutus transaksi user saat *rolling update*.

Di bagian ini kita akan menyiapkan 4 pilar wajib produksi:
1. **Spring Boot Actuator** (`/actuator/health/liveness` & `/actuator/health/readiness`) + **Graceful Shutdown**.
2. **Observability:** Metrik **Micrometer / Prometheus** & **Structured JSON Logging** (siap dibaca ELK / Grafana Loki).
3. **Multi-Stage Layered Dockerfile** (build cepat, image kecil, non-root user aman!).
4. **JVM Container Memory Tuning** (`-XX:MaxRAMPercentage=75.0`).

## 1. Step 1: Konfigurasi Actuator Probes, Prometheus, & Graceful Shutdown

Tambahkan `micrometer-registry-prometheus` di `pom.xml` (di samping `spring-boot-starter-actuator`):

```xml
<dependency>
    <groupId>io.micrometer</groupId>
    <artifactId>micrometer-registry-prometheus</artifactId>
</dependency>
```

Lalu aktifkan **Kubernetes Health Probes**, **Graceful Shutdown**, **Virtual Threads (Java 21)**, dan **Structured JSON Logs** (fitur bawaan Spring Boot 3.4+!) di `application.yml`:

```yaml
server:
  port: 8080
  shutdown: graceful # Selesaikan request yang sedang berjalan sebelum pod mati!

spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
  threads:
    virtual:
      enabled: true # Aktifkan Java 21 Virtual Threads!

logging:
  structured:
    format:
      console: ecs # Spring Boot 3.4+: langsung output JSON (ECS/Logstash/GELF) siap masuk ELK!

management:
  endpoint:
    health:
      probes:
        enabled: true # Membuat /actuator/health/liveness & /actuator/health/readiness
      show-details: when_authorized
  endpoints:
    web:
      exposure:
        include: health,info,prometheus # JANGAN pernah expose "*" di produksi!
```

### Bedanya Liveness Probe vs Readiness Probe (Pertanyaan Wajib Interview K8s + Spring!)

| Probe Endpoint | Arti Bagi Kubernetes | Aksi Kubernetes Jika Gagal |
|---|---|---|
| `/actuator/health/liveness` | *"Apakah proses JVM masih sehat atau deadlock?"* | Kubernetes **me-restart Pod** tersebut |
| `/actuator/health/readiness` | *"Apakah app siap menerima traffic (DB/Redis sudah konek)?"* | Kubernetes **sementara mengeluarkan Pod dari Service LoadBalancer** (tanpa me-restart!) |

## 2. Step 2: Multi-Stage Layered `Dockerfile` (Aman, Cepat, & Non-Root!)

Mengapa **Layered JAR** jauh lebih baik daripada sekadar `COPY target/*.jar app.jar`?
Karena 95% ukuran Fat JAR Spring Boot adalah **dependencies (`BOOT-INF/lib`)** yang jarang berubah, sedangkan kode aplikasimu (`application`) cuma beberapa ratus KB! Dengan memecah layer memakai `layertools`, Docker meng-cache dependencies sehingga rebuild & push image ke registry hanya butuh **2 detik**!

Buat `Dockerfile` di root proyek:

```dockerfile
# --- Stage 1: Build JAR & Ekstrak Layer ---
FROM eclipse-temurin:21-jdk-alpine AS builder
WORKDIR /workspace

COPY mvnw pom.xml ./
COPY .mvn .mvn
# Download dependencies dulu agar ter-cache di Docker layer
RUN ./mvnw -B dependency:go-offline

COPY src src
RUN ./mvnw -B package -DskipTests
RUN java -Djarmode=tools -jar target/*.jar extract --layers --launcher --destination extracted

# --- Stage 2: Runtime JRE Ringan + Non-Root User ---
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

# Keamanan: JANGAN jalankan container Java sebagai root!
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=builder /workspace/extracted/dependencies/ ./
COPY --from=builder /workspace/extracted/spring-boot-loader/ ./
COPY --from=builder /workspace/extracted/snapshot-dependencies/ ./
COPY --from=builder /workspace/extracted/application/ ./

USER appuser
EXPOSE 8080

# JVM tuning aman di container Linux: maksimal 75% dari memory limit container untuk Heap!
ENV JAVA_OPTS="-XX:MaxRAMPercentage=75.0 -XX:+UseG1GC -XX:+ExitOnOutOfMemoryError"

ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS org.springframework.boot.loader.launch.JarLauncher"]
```

## 3. Kenapa `-XX:MaxRAMPercentage=75.0` Mencegah `OOMKilled`?

Di dalam container Kubernetes (misal `limits.memory: 512Mi`), memori JVM **BUKAN hanya Heap!** Total memori yang dipakai proses Java adalah:

```text
Total RAM Container = Heap (~75%) + Metaspace + Thread Stacks + Code Cache + Direct Buffers (~25%)
```

- Jika kamu membiarkan Heap memakai 95% atau menulis `-Xmx512m` di container `512Mi`, begitu Metaspace dan Native Memory menambah 100 MB, totalnya jadi **612 MB > 512 MiB** -> Linux kernel langsung membunuh Pod dengan **`OOMKilled` (Exit Code 137)**!
- Dengan **`-XX:MaxRAMPercentage=75.0`**, JVM otomatis menyesuaikan Heap secara dinamis terhadap `limits.memory` Kubernetes (75% untuk Heap, 25% cadangan aman untuk Metaspace & OS overhead) dan otomatis mengikuti jika kamu mengubah ukuran RAM di Helm `values.yaml`!

## 4. Uji Container Lokal

```bash
docker build -t taskapi:1.0.0 .
docker run --rm -p 8080:8080 --memory=512m \
  -e DB_URL=jdbc:postgresql://host.docker.internal:5432/taskdb \
  -e APP_JWT_SECRET="super-long-production-secret-minimum-32-chars" \
  taskapi:1.0.0

# Cek Kubernetes probes & Prometheus metrics!
curl -s http://localhost:8080/actuator/health/liveness
curl -s http://localhost:8080/actuator/health/readiness
curl -s http://localhost:8080/actuator/prometheus | head -n 15
```

## 5. Referensi Dokumentasi Resmi

- [Spring Boot Actuator - Production-Ready Features](https://docs.spring.io/spring-boot/reference/actuator/index.html)
- [Spring Boot - Efficient Container Images (Layered JARs)](https://docs.spring.io/spring-boot/reference/packaging/container-images/efficient-images.html)
- [Spring Boot 3.4 - Structured Logging](https://docs.spring.io/spring-boot/reference/features/logging.html#features.logging.structured)

---

## Tantangan Mini

### Tantangan 1: Kenapa Pakai `jre-alpine` di Stage 2, Bukan `jdk-alpine`?
Di `Dockerfile` di atas, Stage 1 memakai `eclipse-temurin:21-jdk-alpine`, sedangkan Stage 2 memakai `eclipse-temurin:21-jre-alpine`. Apa dua keuntungan besar pemisahan ini?

<details>
<summary>Lihat solusi</summary>

1. **Ukuran image jauh lebih kecil:** Image JRE tidak menyertakan compiler `javac`, Maven, atau source code, sehingga image produksi jauh lebih ringan dan cepat di-pull saat Pod Kubernetes melakukan autoscaling.
2. **Permukaan serangan (attack surface) lebih kecil:** Jika terjadi celah keamanan di aplikasi, penyerang tidak menemukan tool compiler atau source code mentah di dalam container produksi (terlebih lagi kita berjalan sebagai `USER appuser` non-root).

</details>

### Tantangan 2: Apa Fungsi `server.shutdown: graceful` Saat Rolling Update?
Apa yang terjadi pada transaksi transfer bank yang sedang berjalan 2 detik ketika Kubernetes mematikan Pod lama saat deploy versi baru, jika `server.shutdown` diset `immediate` vs `graceful`?

<details>
<summary>Lihat solusi</summary>

Dengan `immediate` (default lama), JVM langsung memutus koneksi HTTP di tengah jalan sehingga user mendapat error `502 Bad Gateway` dan transaksi berisiko terpotong. Dengan `graceful`, begitu Kubernetes mengirim sinyal `SIGTERM`, Spring Boot langsung berhenti menerima request baru tetapi **menunggu request yang sedang aktif selesai hingga maksimal 30 detik (`timeout-per-shutdown-phase`)** sebelum menutup koneksi database dan mematikan JVM dengan bersih (*zero-downtime deployment*).

</details>

---

**Bagian sebelumnya:** [Bagian 6 - Testing JUnit 5, Mockito, & Testcontainers](/blog/springboot-dasar-06-testing-junit5-mockito-testcontainers) | **Bagian berikutnya:** [Bagian 8 - Deploy Spring Boot ke Kubernetes dengan Helm Chart (`values.yaml`, Probes, Rollback) & Cheat Sheet Interview Loker Java](/blog/springboot-dasar-08-helm-chart-kubernetes-deploy-interview)
