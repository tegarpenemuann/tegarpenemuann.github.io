---
title: "Enterprise Banking & Fintech Scale: Redis Caching (@Cacheable) & Event-Driven Microservices with Apache Kafka (@KafkaListener + DLT)"
---

# Enterprise Banking & Fintech Scale: Redis Caching (`@Cacheable`) & Event-Driven Microservices with Apache Kafka (`@KafkaListener` + DLT)

Across Java Spring Boot listings in banking, e-wallets, and e-commerce, two supporting systems show up right beside PostgreSQL: **Redis** (slashing read latency and database load) and **Apache Kafka** (decoupling microservices asynchronously so slow downstream tasks never block user transactions).

Spring Boot makes both cleanly declarative via `spring-boot-starter-data-redis` and `spring-kafka`.

## 1. Add Dependencies & Local Docker Compose (Redis + Kafka)

Add to `pom.xml`:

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

Run Redis 7 + Apache Kafka (KRaft mode, no Zookeeper) via `docker-compose.yml`:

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

## 2. Fast Caching with Redis (`@Cacheable` & `@CacheEvict`)

Enable `@EnableCaching` with an explicit default TTL and JSON serialization (avoid Java binary serialization, which breaks on refactoring and is unreadable in Redis CLI!):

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
            .entryTtl(Duration.ofMinutes(10)) // ALWAYS set TTL so Redis memory never grows unbounded!
            .disableCachingNullValues()
            .serializeValuesWith(
                RedisSerializationContext.SerializationPair.fromSerializer(
                    new GenericJackson2JsonRedisSerializer()
                )
            );
    }
}
```

Now watch how clean caching becomes in your Service layer:

```java
@Service
public class CategoryService {

    private final CategoryRepository repo;

    public CategoryService(CategoryRepository repo) {
        this.repo = repo;
    }

    // Request 1: queries PostgreSQL and stores result in Redis key "categories::1"
    // Requests 2..1000: served directly from Redis (<1ms) with zero DB hits!
    @Cacheable(value = "categories", key = "#id")
    public CategoryDto findById(Long id) {
        return repo.findById(id)
            .map(c -> new CategoryDto(c.getId(), c.getName()))
            .orElseThrow(() -> new ResourceNotFoundException("Category not found"));
    }

    // ALWAYS evict cache on update/delete to prevent stale data!
    @CacheEvict(value = "categories", key = "#id")
    public void rename(Long id, String newName) {
        repo.updateName(id, newName);
    }
}
```

## 3. Event-Driven Microservices with Apache Kafka (`KafkaTemplate` + `@KafkaListener` + DLT)

When an important **Payment or Task completes**, we want to send emails, update analytics, and write audit logs **without slowing down the user's HTTP response**.

```mermaid
flowchart LR
    API["Order / Task Service"] -->|"KafkaTemplate.send()"| TOPIC["Kafka Topic: task.events"]
    TOPIC -->|"@KafkaListener"| NOTIF["Notification Service"]
    NOTIF -->|"Fails 3x?"| DLT["Dead Letter Topic: task.events-dlt"]
```

### A. `application.yml` Configuration

```yaml
spring:
  kafka:
    bootstrap-servers: ${KAFKA_SERVERS:localhost:9092}
    producer:
      key-serializer: org.apache.kafka.common.serialization.StringSerializer
      value-serializer: org.springframework.kafka.support.serializer.JsonSerializer
      acks: all # Wait for in-sync replicas so critical events are never lost!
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
        // Use userId as Kafka Key so events for the same user stay ordered in the same partition!
        kafkaTemplate.send("task.events", event.userId(), event);
    }
}
```

### C. Consumer with Non-Blocking Retries & Dead Letter Topic (`@RetryableTopic`)

A standout `spring-kafka` feature frequently discussed in banking/fintech interviews is **`@RetryableTopic`** + **`@DltHandler`**: transient failures retry asynchronously with exponential backoff, and poison messages automatically route to a **Dead Letter Topic (DLT)** without stalling the consumer group!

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
        log.info("Processing notification for taskId={} user={}", event.taskId(), event.userId());
        // Keep consumers IDEMPOTENT (track processed event IDs in DB/Redis!)
    }

    @DltHandler
    public void handleDlt(TaskCompletedEvent event) {
        log.error("Event exhausted retries and landed in DLT: taskId={}", event.taskId());
        // Persist to failed_events table or alert Slack/PagerDuty
    }
}
```

## 4. Official References

- [Spring Boot - Caching with Redis](https://docs.spring.io/spring-boot/reference/io/caching.html#io.caching.provider.redis)
- [Spring for Apache Kafka Official Reference](https://docs.spring.io/spring-kafka/reference/)
- [Spring Kafka - Non-Blocking Retries & `@RetryableTopic`](https://docs.spring.io/spring-kafka/reference/retrytopic.html)

---

## Mini Challenges

### Challenge 1: The `Dual Write` Trap (Database Commit vs Kafka Publish)
In a bank transfer service, a developer writes:
```java
@Transactional
public void transfer(...) {
    accountRepo.save(sender);
    kafkaTemplate.send("transfer.events", event);
    // An exception fires right before DB commit!
}
```
What happens if Kafka publishes the event while PostgreSQL rolls back? How do production banking teams solve this?

<details>
<summary>Show solution</summary>

You get a **Phantom Event / data inconsistency**: downstream Notification or Ledger services process a transfer that actually rolled back in PostgreSQL! The industry-standard solution is the **Transactional Outbox Pattern**: insert the event into an `outbox_events` table inside the **exact same PostgreSQL transaction** as `accountRepo.save(...)`, then let an outbox worker or Debezium CDC relay committed rows to Kafka.

</details>

### Challenge 2: Why Pass `userId` as the Kafka Message Key?
In `TaskEventProducer`, we called `kafkaTemplate.send("task.events", event.userId(), event)`. What changes if the key is `null` vs `event.userId()`?

<details>
<summary>Show solution</summary>

With a `null` key, Kafka distributes messages across partitions in round-robin/sticky batches, so two events for the same user (`CREATED` then `COMPLETED`) can land in different partitions and be **processed out of order**! Passing `event.userId()` as the key hashes all events for that user to the **same partition**, preserving strict FIFO ordering per user.

</details>

---

**Previous part:** [Part 4 - Spring Security 6, BCrypt, JWT `HttpOnly` Cookies, & RBAC](/en/blog/springboot-dasar-04-spring-security-jwt-httponly-cookie) | **Next part:** [Part 6 - Industry-Standard Testing: Unit Tests (JUnit 5 + Mockito), Web Slices (`@WebMvcTest`), & Real PostgreSQL Integration Tests with Testcontainers](/en/blog/springboot-dasar-06-testing-junit5-mockito-testcontainers)
