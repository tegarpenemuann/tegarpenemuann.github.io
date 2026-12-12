---
title: "Skala Enterprise Bank & Fintech: Caching Redis (@Cacheable) & Event-Driven Microservice dengan Apache Kafka (@KafkaListener + DLT)"
---

# Skala Enterprise Bank & Fintech: Caching Redis (`@Cacheable`) & Event-Driven Microservice dengan Apache Kafka (`@KafkaListener` + DLT)

Di lowongan kerja **Java Spring Boot** perbankan, e-wallet, dan e-commerce, dua teknologi pendukung yang paling sering diminta bersama PostgreSQL adalah **Redis** (untuk memangkas latency baca & beban DB) dan **Apache Kafka** (untuk komunikasi *asynchronous event-driven* antar-microservice agar transaksi tidak saling memblokir).

Kabar baiknya: Spring Boot membuat integrasi Redis dan Kafka sangat deklaratif dan rapi lewat `spring-boot-starter-data-redis` dan `spring-kafka`!

## 1. Tambah Dependensi & Docker Compose (Redis + Kafka)

Tambahkan di `pom.xml`:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-cache</artifactId>
</dependency>
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-data-redis</artifactId>
</dependency>
<dependency>
    <groupId>org.springframework.kafka</groupId>
    <artifactId>spring-kafka</artifactId>
</dependency>
```

Jalankan Redis 7 + Apache Kafka (KRaft mode tanpa Zookeeper) di `docker-compose.yml`:

```yaml
services:
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

  kafka:
    image: apache/kafka:3.8.0
    ports:
      - "9092:9092"
    environment:
      KAFKA_NODE_ID: 1
      KAFKA_PROCESS_ROLES: broker,controller
      KAFKA_LISTENERS: PLAINTEXT://:9092,CONTROLLER://:9093
      KAFKA_ADVERTISED_LISTENERS: PLAINTEXT://localhost:9092
      KAFKA_CONTROLLER_LISTENER_NAMES: CONTROLLER
      KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT
      KAFKA_CONTROLLER_QUORUM_VOTERS: 1@localhost:9093
      KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: 1
```

## 2. Caching Super Cepat dengan Redis (`@Cacheable` & `@CacheEvict`)

Aktifkan `@EnableCaching` dan atur TTL default serta serializer JSON (bukan Java binary serialization yang susah di-debug!):

```java
package com.tegarpenemuan.taskapi.config;

import org.springframework.cache.annotation.EnableCaching;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.cache.RedisCacheConfiguration;
import org.springframework.data.redis.serializer.GenericJackson2JsonRedisSerializer;
import org.springframework.data.redis.serializer.RedisSerializationContext;

import java.time.Duration;

@Configuration
@EnableCaching
public class RedisCacheConfig {

    @Bean
    public RedisCacheConfiguration cacheConfiguration() {
        return RedisCacheConfiguration.defaultCacheConfig()
            .entryTtl(Duration.ofMinutes(10)) // WAJIB set TTL agar memori Redis tidak penuh!
            .disableCachingNullValues()
            .serializeValuesWith(
                RedisSerializationContext.SerializationPair.fromSerializer(
                    new GenericJackson2JsonRedisSerializer()
                )
            );
    }
}
```

Sekarang lihat betapa bersihnya caching di Service layer:

```java
@Service
public class CategoryService {

    private final CategoryRepository repo;

    public CategoryService(CategoryRepository repo) {
        this.repo = repo;
    }

    // Request ke-1: query PostgreSQL lalu simpan ke Redis key "categories::1"
    // Request ke-2..1000: langsung ambil dari Redis (<1ms) tanpa menyentuh DB!
    @Cacheable(value = "categories", key = "#id")
    public CategoryDto findById(Long id) {
        return repo.findById(id)
            .map(c -> new CategoryDto(c.getId(), c.getName()))
            .orElseThrow(() -> new ResourceNotFoundException("Category tidak ditemukan"));
    }

    // WAJIB hapus cache saat data di-update/hapus agar tidak stale!
    @CacheEvict(value = "categories", key = "#id")
    public void rename(Long id, String newName) {
        repo.updateName(id, newName);
    }
}
```

## 3. Event-Driven Microservice dengan Apache Kafka (`KafkaTemplate` + `@KafkaListener` + DLT)

Bayangkan saat sebuah **Pembayaran / Tugas Penting selesai**, kita ingin mengirim email notifikasi, memperbarui analitik, dan mencatat audit log **tanpa memperlambat respon HTTP ke user**.

```mermaid
flowchart LR
    API["Order / Task Service"] -->|"KafkaTemplate.send()"| TOPIC["Kafka Topic: task.events"]
    TOPIC -->|"@KafkaListener"| NOTIF["Notification Service"]
    NOTIF -->|"Gagal 3x?"| DLT["Dead Letter Topic: task.events-dlt"]
```

### A. Konfigurasi `application.yml`

```yaml
spring:
  kafka:
    bootstrap-servers: ${KAFKA_SERVERS:localhost:9092}
    producer:
      key-serializer: org.apache.kafka.common.serialization.StringSerializer
      value-serializer: org.springframework.kafka.support.serializer.JsonSerializer
      acks: all # Tunggu replika sinkron agar event tidak hilang!
    consumer:
      group-id: notification-service
      auto-offset-reset: earliest
      key-deserializer: org.apache.kafka.common.serialization.StringDeserializer
      value-deserializer: org.springframework.kafka.support.serializer.JsonDeserializer
      properties:
        spring.json.trusted.packages: "com.tegarpenemuan.taskapi.*"
```

### B. Producer (`KafkaTemplate`)

```java
package com.tegarpenemuan.taskapi.events;

import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import java.time.Instant;

public record TaskCompletedEvent(Long taskId, String userId, String title, Instant completedAt) {}

@Component
public class TaskEventProducer {

    private final KafkaTemplate<String, TaskCompletedEvent> kafkaTemplate;

    public TaskEventProducer(KafkaTemplate<String, TaskCompletedEvent> kafkaTemplate) {
        this.kafkaTemplate = kafkaTemplate;
    }

    public void publishCompleted(TaskCompletedEvent event) {
        // Gunakan userId sebagai Kafka Key agar urutan event per user selalu terjaga di partisi yang sama!
        kafkaTemplate.send("task.events", event.userId(), event);
    }
}
```

### C. Consumer dengan Non-Blocking Retry & Dead Letter Topic (`@RetryableTopic`)

Fitur emas `spring-kafka` yang sering ditanyakan di interview bank/fintech adalah **`@RetryableTopic`** + **`@DltHandler`**: jika SMTP/API eksternal sedang down, pesan akan dicoba ulang dengan backoff otomatis, dan jika masih gagal setelah 3 kali, langsung dipindahkan ke **Dead Letter Topic (DLT)** agar tidak memblokir antrean consumer!

```java
package com.tegarpenemuan.taskapi.events;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.DltHandler;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.annotation.RetryableTopic;
import org.springframework.kafka.retrytopic.TopicSuffixingStrategy;
import org.springframework.retry.annotation.Backoff;
import org.springframework.stereotype.Component;

@Component
public class NotificationConsumer {

    private static final Logger log = LoggerFactory.getLogger(NotificationConsumer.class);

    @RetryableTopic(
        attempts = "3",
        backoff = @Backoff(delay = 2000, multiplier = 2.0),
        topicSuffixingStrategy = TopicSuffixingStrategy.SUFFIX_WITH_INDEX_VALUE
    )
    @KafkaListener(topics = "task.events", groupId = "notification-service")
    public void onTaskCompleted(TaskCompletedEvent event) {
        log.info("Memproses notifikasi untuk taskId={} user={}", event.taskId(), event.userId());
        // Pastikan handler ini IDEMPOTENT (cek DB/Redis apakah event sudah pernah diproses!)
    }

    @DltHandler
    public void handleDlt(TaskCompletedEvent event) {
        log.error("Event gagal diproses setelah 3x retry, masuk DLT: taskId={}", event.taskId());
        // Simpan ke tabel failed_events atau kirim alert Slack/PagerDuty
    }
}
```

## 4. Referensi Dokumentasi Resmi

- [Spring Boot - Caching with Redis](https://docs.spring.io/spring-boot/reference/io/caching.html#io.caching.provider.redis)
- [Spring for Apache Kafka Official Reference](https://docs.spring.io/spring-kafka/reference/)
- [Spring Kafka - Non-Blocking Retries & `@RetryableTopic`](https://docs.spring.io/spring-kafka/reference/retrytopic.html)

---

## Tantangan Mini

### Tantangan 1: Jebakan `Dual Write` (Database Commit vs Kafka Publish)
Di sebuah service transaksi bank, developer menulis:
```java
@Transactional
public void transfer(...) {
    accountRepo.save(sender);
    kafkaTemplate.send("transfer.events", event);
    // Tiba-tiba terjadi exception sebelum DB commit!
}
```
Apa masalah yang terjadi jika Kafka sukses mengirim event, tetapi transaksi PostgreSQL gagal/rollback? Bagaimana solusinya?

<details>
<summary>Lihat solusi</summary>

Terjadi **inkonsistensi data (Phantom Event)**: Notification/Ledger Service menerima event transfer sukses padahal saldo di PostgreSQL sudah di-rollback! Solusi standar industri di fintech/bank adalah **Transactional Outbox Pattern**: simpan event ke tabel `outbox_events` di dalam **transaksi PostgreSQL yang sama** dengan `accountRepo.save(...)`, lalu biarkan worker/Debezium membaca `outbox_events` dan mengirimnya ke Kafka setelah commit benar-benar sukses.

</details>

### Tantangan 2: Mengapa Memakai `userId` Sebagai Kafka Message Key?
Di `TaskEventProducer`, kita memanggil `kafkaTemplate.send("task.events", event.userId(), event)`. Apa efeknya jika key diisi `null` vs diisi `event.userId()`?

<details>
<summary>Lihat solusi</summary>

Jika key `null`, Kafka menyebar pesan ke partisi secara acak/round-robin, sehingga dua event dari user yang sama (misal `CREATED` lalu `COMPLETED`) bisa masuk ke partisi berbeda dan **diproses terbalik** oleh consumer! Dengan memakai `event.userId()` sebagai key, Kafka men-hash key tersebut sehingga semua event milik user yang sama selalu masuk ke **partisi yang sama** dan terjamin urutannya (FIFO).

</details>

---

**Bagian sebelumnya:** [Bagian 4 - Spring Security 6, BCrypt, JWT `HttpOnly` Cookie, & RBAC](/blog/springboot-dasar-04-spring-security-jwt-httponly-cookie) | **Bagian berikutnya:** [Bagian 6 - Testing Standar Industri: Unit Test (JUnit 5 + Mockito), Slice Test (`@WebMvcTest`), & Integration Test dengan Testcontainers](/blog/springboot-dasar-06-testing-junit5-mockito-testcontainers)
