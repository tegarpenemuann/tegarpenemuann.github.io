---
title: "Direct Bridge to Spring Boot 3: Annotations & Reflection, Maven (pom.xml), & Virtual Threads (Java 21)"
---

# Direct Bridge to Spring Boot 3: Annotations & Reflection, Maven (`pom.xml`), & Virtual Threads (Java 21)

In the finale of our **Learning Java 21 from Scratch** series, we demystify the 3 mechanisms that feel like "magic" when beginners first open a **Spring Boot 3** project:
1. **Annotations (`@Service`, `@GetMapping`) & Reflection:** how Spring reads annotations at runtime and wires beans without you calling `new`!
2. **Maven (`pom.xml`):** Java's dependency & build manager (equivalent to `package.json` / `go.mod`).
3. **Multithreading & Virtual Threads (Java 21):** JVM concurrency foundations that power high-throughput Spring Boot APIs!

## 1. Demystifying Spring Boot "Magic": Annotations & Reflection

Whenever you see `@RestController`, `@Service`, or `@Transactional`, remember one simple truth: **an Annotation is just metadata attached to a class, method, or field!**

Annotations do nothing by themselves until a framework (like Spring) inspects them at runtime using the **Java Reflection API** (`clazz.isAnnotationPresent(...)`).

Let's prove it by writing a **30-line mini-framework in pure Java** that mimics Spring's `@Scheduled` / `@AutoRun`:

```java
import java.lang.annotation.*;
import java.lang.reflect.Method;

// 1. Define a Custom Annotation kept available at RUNTIME
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.METHOD)
@interface AutoRun {
    String label() default "task";
}

// 2. Annotate a regular business class
class StartupJobs {
    @AutoRun(label = "check-database")
    public void checkDb() {
        System.out.println("PostgreSQL DB connected!");
    }

    public void regularHelper() {
        System.out.println("Not invoked automatically.");
    }
}

// 3. Mini "Spring Runner": scans annotated methods via Reflection!
public class MiniFrameworkDemo {
    public static void main(String[] args) throws Exception {
        StartupJobs bean = new StartupJobs();

        for (Method m : bean.getClass().getDeclaredMethods()) {
            if (m.isAnnotationPresent(AutoRun.class)) {
                AutoRun meta = m.getAnnotation(AutoRun.class);
                System.out.println("Running job [" + meta.label() + "]...");
                m.invoke(bean); // Dynamically invokes the annotated method!
            }
        }
    }
}
```

Run `java MiniFrameworkDemo.java` and only `checkDb()` executes! Now you understand exactly how `@RestController`, `@Service`, `@KafkaListener`, and `@Test` work under the hood!

## 2. Understanding Maven (`pom.xml`) & Maven Wrapper (`./mvnw`)

Real Java teams never download `.jar` libraries manually. They use **Maven** (`pom.xml`) or **Gradle** (`build.gradle`).

Standard Maven layout used by every Spring Boot project:

```text
my-app/
├── pom.xml              # Dependencies, Java version, and build plugins
├── mvnw / mvnw.cmd      # Maven Wrapper: teammates don't even need Maven pre-installed!
└── src/
    ├── main/
    │   ├── java/        # Application source code (.java)
    │   └── resources/   # Config (application.yml) & SQL migrations (db/migration/)
    └── test/
        └── java/        # JUnit 5 Unit & Integration Tests
```

Every Maven dependency uses **3 coordinates (GAV)**:
- **`groupId`**: organization (e.g., `org.springframework.boot`)
- **`artifactId`**: library name (e.g., `spring-boot-starter-web`)
- **`version`**: library version (in Spring Boot, `spring-boot-starter-parent` manages compatible versions automatically!)

**4 Essential Maven Commands:**
- `./mvnw clean compile`: clean `target/` and compile source code
- `./mvnw test`: run all JUnit 5 tests
- `./mvnw package`: package an executable `.jar` inside `target/`
- `./mvnw spring-boot:run`: launch your Spring Boot app locally

## 3. Multithreading & Virtual Threads (Java 21)

Backend servers handle hundreds or thousands of concurrent HTTP requests. In Java 21, **`Executors.newVirtualThreadPerTaskExecutor()`** lets you run massive concurrent I/O tasks with lightweight Virtual Threads:

```java
import java.util.concurrent.*;

public class VirtualThreadDemo {
    public static void main(String[] args) throws Exception {
        // Java 21: spawn ultra-lightweight Virtual Threads cleanly with try-with-resources!
        try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
            Future<String> profileFuture = executor.submit(() -> {
                Thread.sleep(200); // Simulated DB query
                return "Alya's Profile";
            });

            Future<Integer> notifFuture = executor.submit(() -> {
                Thread.sleep(200); // Simulated notification API call
                return 5;
            });

            // Runs in parallel (~200ms total instead of 400ms!)
            System.out.println(profileFuture.get() + " | Unread notifications: " + notifFuture.get());
        }
    }
}
```

Two fundamental **Thread Safety** habits:
- When multiple threads update shared counters or maps, use **`AtomicLong` / `AtomicInteger`** or **`ConcurrentHashMap`** (never plain `int++` or `HashMap`, which suffer from race conditions!).
- Even better: keep DTOs and events **immutable with `record`**, which are thread-safe by design!

## 4. Bridge Map: From Java 21 Basics to Spring Boot 3

Everything you mastered in Parts 1 through 8 plugs straight into **Spring Boot 3**:

| Java 21 Fundamental You Learned | Directly Powers in Spring Boot 3 |
|---|---|
| `private final` + Constructors + `interface` | **IoC Container & Constructor Dependency Injection** |
| Java `record` + `enum` | **JSON Request/Response DTOs & Kafka Events** |
| `List`, `Map`, `ConcurrentHashMap`, Generics `<T>` | **`JpaRepository<Entity, Long>`, `ResponseEntity<T>`** |
| `RuntimeException` + `Optional<T>` | **`@Transactional` Rollback, `findById().orElseThrow()`, `@RestControllerAdvice`** |
| Lambdas, Stream API, `java.time.Instant` | **Spring Security 6 Lambda DSL, Entity->DTO Mapping, `TIMESTAMPTZ`** |
| Annotations + Reflection + Maven + Virtual Threads | **`@RestController`, `@Service`, `pom.xml`, & `spring.threads.virtual.enabled=true`** |

## 5. Official References

- [Oracle Dev.java - Annotations & Reflection](https://dev.java/learn/annotations/)
- [Apache Maven - Maven in 5 Minutes](https://maven.apache.org/guides/getting-started/maven-in-five-minutes.html)
- [Oracle Java 21 - Virtual Threads Official Guide](https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html)

---

## Mini Challenges

### Challenge 1: Why `@Retention(RetentionPolicy.RUNTIME)` Is Mandatory for Spring Annotations
Java supports 3 retention policies: `SOURCE` (like `@Override`, discarded at compile time), `CLASS`, and `RUNTIME`. What happens if you omit `@Retention(RetentionPolicy.RUNTIME)` on `@AutoRun` above?

<details>
<summary>Show solution</summary>

Java defaults to `RetentionPolicy.CLASS`, meaning the annotation is stored in the `.class` file but **NOT retained by the JVM at runtime**. As a result, `m.isAnnotationPresent(AutoRun.class)` via Reflection always returns **`false`** and the method is never invoked!

</details>

### Challenge 2: Why `counter++` Is Not Thread-Safe
If 100 Virtual Threads each execute `counter++` 1,000 times on a shared `int counter = 0`, why is the final result often less than `100,000`, and how do you fix it?

<details>
<summary>Show solution</summary>

`counter++` is actually 3 non-atomic CPU steps (read value -> add 1 -> write back). Concurrent threads can read the same value and overwrite each other's increments (*lost updates / race condition*). Fix it cleanly with **`AtomicInteger`** or **`AtomicLong`** and `counter.incrementAndGet()`.

</details>

---

**Previous part:** [Part 7 - Lambdas, Stream API, & Modern Date/Time (`java.time`)](/en/blog/java-dasar-07-lambda-stream-api-date-time)

**Your Java 21 foundation is ready!** Jump straight into the next series: **[Learning Java 21 & Spring Boot 3 from Scratch to Job-Ready (+ Helm & Kubernetes) - Part 1](/en/blog/springboot-dasar-01-peta-loker-java21-fondasi)**!
