---
title: "Java Spring Boot Job Market Roadmap & Modern Java 21 Foundations (record, Optional, Stream API, Virtual Threads)"
---

# Java Spring Boot Job Market Roadmap & Modern Java 21 Foundations (`record`, `Optional`, Stream API, Virtual Threads)

Browse LinkedIn, JobStreet, or Glints for **Backend Engineer** openings across **banking (conventional & digital banks), fintech, payment gateways, telcos, and enterprise consulting**, and one stack dominates job descriptions: **Java & Spring Boot**, almost always paired with **PostgreSQL, Redis, Kafka, Docker, Kubernetes, and Helm**.

Why? The **JVM + Spring Boot** ecosystem has decades of proven reliability under heavy financial transaction loads, strict security tooling, and standardized enterprise patterns that large engineering teams can maintain for years.

This **8-part step-by-step series** is structured as a practical **from-scratch to job-ready study guide** covering modern **Java 21 + Spring Boot 3 + Helm**.

::: tip Brand New to the Java Language?
If you have never written Java before (OOP, `interface`, Collections/Generics, Exceptions, Stream API, and Maven), start with the prerequisite series first: **[Learning Java 21 from Scratch (8 Parts)](/en/blog/java-dasar-01-pengenalan-jdk21-variabel-tipe-data)**!
:::

## 1. Real-World Job Requirements Map (Java Spring Boot Roles)

Across Junior to Mid/Senior **Java Spring Boot Backend Engineer** listings, employers consistently ask for these 8 pillars:

| Skill Pillar | Most Requested Technologies | Real-World Role |
|---|---|---|
| **1. Core Language** | **Java 17 / Java 21 LTS** | OOP, `record`, `Optional`, Stream API, Virtual Threads |
| **2. Web Framework** | **Spring Boot 3.x** (Maven / Gradle) | REST API, IoC/DI, Validation, Global Exception Handling |
| **3. Database & ORM** | **Spring Data JPA (Hibernate)**, PostgreSQL/MySQL/Oracle, **Flyway** | Entities, Repositories, `@Transactional`, N+1 prevention, migrations |
| **4. Security** | **Spring Security 6**, JWT, OAuth2 / OIDC | `SecurityFilterChain`, `@PreAuthorize` RBAC, `HttpOnly` Cookie / Bearer |
| **5. Event & Cache** | **Redis** & **Apache Kafka** / RabbitMQ | Low-latency caching & event-driven financial workflows |
| **6. Testing** | **JUnit 5, Mockito, MockMvc, Testcontainers** | Fast unit tests & real PostgreSQL integration tests |
| **7. Production & Docker** | **Spring Boot Actuator**, Prometheus, Multi-Stage Docker | K8s health probes (`/actuator/health`), metrics, JVM container tuning |
| **8. Orchestration** | **Kubernetes (K8s) & Helm Charts** | Multi-env packaging (`values.yaml`), CI/CD, instant rollback |

> **Good news if you already know Go, Node.js, or TypeScript:** everything you know about REST APIs, SQL, Redis, Kafka, Docker, Kubernetes, and JWT carries straight over! You only need to master **modern Java 21**, **Spring Boot 3 conventions**, and **Helm deployments**.

## 2. Step 1: Install JDK 21 (LTS) & Verify

Modern enterprise projects standardize on **Java 17 LTS** or **Java 21 LTS** (skip outdated Java 8 tutorials!).

1. Download **Eclipse Temurin JDK 21 (LTS)** free from [adoptium.net](https://adoptium.net/) (Windows, macOS, Linux), or install via SDKMAN (`sdk install java 21.0.5-tem`).
2. Verify in your terminal:

```bash
java -version
# Output: openjdk version "21.0.x" ...
```

3. For your IDE, most Java developers use **IntelliJ IDEA Community Edition** (free) or **VS Code** with *Extension Pack for Java* + *Spring Boot Extension Pack*.

## 3. Modern Java 21 Essentials You Will Use Daily in Spring Boot 3

Modern Java is far cleaner than its old boilerplate reputation. Master these **5 Java 21 features** first:

### A. `record`: One-Line Immutable DTOs
Instead of writing 50 lines of getters, constructors, `equals`, and `hashCode`, a Java 17/21 `record` takes **1 line**:

```java
public record UserDto(Long id, String name, String email, boolean active) {}
```

You automatically get a constructor, accessors (`user.name()`, `user.email()`), `equals()`, `hashCode()`, `toString()`, and immutability.

### B. `Optional<T>`: Safe Missing-Value Handling
Spring Data JPA returns `Optional<User>` from lookups like `findById()` so callers handle missing rows explicitly instead of crashing with `NullPointerException`:

```java
import java.util.Optional;

public class OptionalDemo {
    static Optional<String> findRoleByEmail(String email) {
        if ("alya@bank.id".equals(email)) {
            return Optional.of("ADMIN");
        }
        return Optional.empty();
    }

    public static void main(String[] args) {
        String role = findRoleByEmail("unknown@bank.id")
                .orElse("GUEST");
        System.out.println("Role: " + role); // Role: GUEST

        // Most common Spring Service pattern:
        // User user = userRepo.findById(id).orElseThrow(() -> new NotFoundException("User not found"));
    }
}
```

### C. Stream API & Lambdas: Declarative Collection Processing
Used constantly to map DB Entities to DTOs or aggregate transaction amounts:

```java
import java.util.List;

public class StreamDemo {
    record Tx(String id, String type, long amount) {}

    public static void main(String[] args) {
        List<Tx> txs = List.of(
            new Tx("TX-1", "DEBIT", 50_000),
            new Tx("TX-2", "CREDIT", 120_000),
            new Tx("TX-3", "DEBIT", 75_000)
        );

        long totalDebit = txs.stream()
            .filter(t -> "DEBIT".equals(t.type()))
            .mapToLong(Tx::amount)
            .sum();

        List<String> debitIds = txs.stream()
            .filter(t -> "DEBIT".equals(t.type()))
            .map(Tx::id)
            .toList();

        System.out.println("Total Debit: " + totalDebit); // 125000
        System.out.println("Debit IDs  : " + debitIds);   // [TX-1, TX-3]
    }
}
```

### D. Switch Expressions & Pattern Matching (Java 21)
```java
String statusLabel = switch (statusCode) {
    case 200, 201 -> "SUCCESS";
    case 400 -> "BAD_REQUEST";
    case 401, 403 -> "AUTH_ERROR";
    default -> "SERVER_ERROR";
};
```

### E. Virtual Threads (Java 21 / Project Loom)
Traditional Java tied 1 HTTP request to 1 heavy OS thread. **Java 21 Virtual Threads** bring lightweight Go-like concurrency to the JVM! In Spring Boot 3.2+, enabling them takes **one line** in `application.yml`:

```yaml
spring:
  threads:
    virtual:
      enabled: true
```

## 4. Quick Mental Map for Go / Node.js Developers

| Concept | Golang | Node.js / TypeScript | Java 21 + Spring Boot 3 |
|---|---|---|---|
| Package Manager | `go.mod` | `package.json` (`npm`) | `pom.xml` (**Maven**) / `build.gradle` (**Gradle**) |
| Struct / DTO | `type User struct` | `interface User` | `public record User(...)` |
| Error Handling | `val, err := fn()` | `try / catch` | `RuntimeException` + `@RestControllerAdvice` |
| Concurrency | Goroutines | Event Loop (`async/await`) | **Virtual Threads** (Java 21) |
| Build Output | Single binary | JS bundle | Executable **Fat JAR** (`app.jar`) |

## 5. Official References

- [Adoptium (Eclipse Temurin) - OpenJDK 21 LTS Download](https://adoptium.net/)
- [Oracle Dev.java - Official Modern Java Tutorials](https://dev.java/learn/)
- [Spring Boot Official Documentation](https://docs.spring.io/spring-boot/index.html)

---

## Mini Challenges

### Challenge 1: Stream API Filtering with `record`
Given `List<Product>` where `record Product(String name, long price, boolean inStock) {}`, write a single Stream pipeline returning the `List<String>` of product names that are `inStock == true` and priced under `100_000`.

<details>
<summary>Show solution</summary>

```java
List<String> affordableNames = products.stream()
    .filter(Product::inStock)
    .filter(p -> p.price() < 100_000)
    .map(Product::name)
    .toList();
```

</details>

### Challenge 2: `Optional.orElse()` vs `Optional.orElseGet()` (Classic Java Interview Question!)
Compare:
1. `userRepo.findById(id).orElse(createDefaultUser())`
2. `userRepo.findById(id).orElseGet(() -> createDefaultUser())`

What happens in both lines when `findById(id)` **already finds a user**?

<details>
<summary>Show solution</summary>

With `orElse(createDefaultUser())`, Java evaluates the argument **eagerly**, so `createDefaultUser()` **STILL runs** even when the `Optional` is present (a nasty bug if it writes to the DB or does expensive work!). With `orElseGet(() -> createDefaultUser())`, the lambda runs **lazily** only when the `Optional` is empty.

</details>

---

**Next part:** [Part 2 - Spring Boot 3 Setup (Maven), IoC & Constructor Dependency Injection, & Validated REST APIs](/en/blog/springboot-dasar-02-setup-ioc-di-rest-api)
