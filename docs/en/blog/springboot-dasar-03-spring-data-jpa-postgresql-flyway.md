---
title: "Production Databases: Spring Data JPA (Hibernate), PostgreSQL Docker, Flyway Migrations, @Transactional, & Solving N+1 Queries"
---

# Production Databases: Spring Data JPA (Hibernate), PostgreSQL Docker, Flyway Migrations, `@Transactional`, & Solving N+1 Queries

In real-world Java Spring Boot jobs (especially banking and fintech), almost every backend uses **Spring Data JPA (Hibernate)** with **PostgreSQL / MySQL / Oracle** and **Flyway (or Liquibase)** for database schema versioning. In this part, we connect Spring Boot 3 to **PostgreSQL in Docker**, add **Flyway**, build Entities & paginated Repositories, unpack `@Transactional` traps, and solve the **N+1 Query Problem** (a favorite Java technical interview topic!).

## 1. Step 1: Add Dependencies & Run PostgreSQL with Docker Compose

Add these dependencies to `pom.xml`:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-data-jpa</artifactId>
</dependency>
<dependency>
    <groupId>org.postgresql</groupId>
    <artifactId>postgresql</artifactId>
    <scope>runtime</scope>
</dependency>
<dependency>
    <groupId>org.flywaydb</groupId>
    <artifactId>flyway-core</artifactId>
</dependency>
<dependency>
    <groupId>org.flywaydb</groupId>
    <artifactId>flyway-database-postgresql</artifactId>
</dependency>
```

Spin up local PostgreSQL 16 via `docker-compose.yml`:

```yaml
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: taskdb
      POSTGRES_USER: app
      POSTGRES_PASSWORD: secret
    ports:
      - "5432:5432"
```

```bash
docker compose up -d
```

## 2. Step 2: Production `application.yml` & Flyway Golden Rule

**Production Golden Rule:** Never use `ddl-auto: update` in production! Letting Hibernate auto-alter live tables risks unversioned schema drift and data loss. Always use **`ddl-auto: validate`** + **Flyway** so every schema change is version-controlled in Git as an ordered SQL migration.

Create `src/main/resources/application.yml`:

```yaml
spring:
  datasource:
    url: ${DB_URL:jdbc:postgresql://localhost:5432/taskdb}
    username: ${DB_USER:app}
    password: ${DB_PASS:secret}
  jpa:
    hibernate:
      ddl-auto: validate # Hibernate validates entities against DB; Flyway owns all DDL changes!
    open-in-view: false  # IMPORTANT: disable OSIV so DB connections aren't held during JSON rendering!
    properties:
      hibernate:
        format_sql: true
  flyway:
    enabled: true
```

Create your first migration `src/main/resources/db/migration/V1__create_tasks_and_categories.sql` (note the **double underscore** `__`!):

```sql
CREATE TABLE categories (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE tasks (
    id BIGSERIAL PRIMARY KEY,
    title VARCHAR(120) NOT NULL,
    notes VARCHAR(500),
    completed BOOLEAN NOT NULL DEFAULT FALSE,
    category_id BIGINT REFERENCES categories(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tasks_completed ON tasks (completed);
CREATE INDEX idx_tasks_category_id ON tasks (category_id);
```

On startup, Flyway executes `V1__...sql` once and tracks its checksum inside `flyway_schema_history`.

## 3. Step 3: Writing Clean JPA Entities (`@Entity`) & Repositories

Two production Entity rules to follow from day one:
1. Always set `FetchType.LAZY` on `@ManyToOne` associations (JPA defaults to `EAGER`, which secretly triggers extra queries!).
2. **Never return `@Entity` classes directly from `@RestController`!** Map them to immutable DTOs (`record`) to avoid `LazyInitializationException` and accidental data leaks.

Create `task/CategoryEntity.java`:

```java
package com.tegarpenemuan.taskapi.task;

import jakarta.persistence.*;

@Entity
@Table(name = "categories")
public class CategoryEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 80)
    private String name;

    protected CategoryEntity() {} // Required no-arg constructor for JPA

    public CategoryEntity(String name) { this.name = name; }
    public Long getId() { return id; }
    public String getName() { return name; }
}
```

Create `task/TaskEntity.java`:

```java
package com.tegarpenemuan.taskapi.task;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "tasks")
public class TaskEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(length = 500)
    private String notes;

    @Column(nullable = false)
    private boolean completed = false;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id")
    private CategoryEntity category;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    protected TaskEntity() {}

    public TaskEntity(String title, String notes, CategoryEntity category) {
        this.title = title;
        this.notes = notes;
        this.category = category;
    }

    public void markCompleted() { this.completed = true; }

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public String getNotes() { return notes; }
    public boolean isCompleted() { return completed; }
    public CategoryEntity getCategory() { return category; }
    public Instant getCreatedAt() { return createdAt; }
}
```

## 4. Solving the N+1 Query Problem with `@EntityGraph` & `Pageable`

Suppose you fetch **50 Tasks** with `taskRepo.findAll()` and then access `task.getCategory().getName()` in a loop. Because `category` is `LAZY`, Hibernate fires **1 query for 50 tasks + 50 separate queries for each category = 51 queries (the N+1 Problem)!**

**Clean Spring Data JPA fix:** annotate the repository query with **`@EntityGraph(attributePaths = "category")`** (or JPQL `LEFT JOIN FETCH`) so Hibernate loads Tasks + Categories in **a single SQL `LEFT OUTER JOIN`**!

Create `task/TaskRepository.java`:

```java
package com.tegarpenemuan.taskapi.task;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TaskRepository extends JpaRepository<TaskEntity, Long> {

    // Single SQL JOIN query + built-in pagination & sorting!
    @EntityGraph(attributePaths = "category")
    Page<TaskEntity> findByCompleted(boolean completed, Pageable pageable);
}
```

## 5. Proper `@Transactional` Usage in the Service Layer

```java
package com.tegarpenemuan.taskapi.task;

import com.tegarpenemuan.taskapi.common.ResourceNotFoundException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TaskJpaService {

    private final TaskRepository taskRepo;

    public TaskJpaService(TaskRepository taskRepo) {
        this.taskRepo = taskRepo;
    }

    // readOnly = true lets Hibernate skip dirty checking for faster reads!
    @Transactional(readOnly = true)
    public Page<TaskResponse> listByStatus(boolean completed, Pageable pageable) {
        return taskRepo.findByCompleted(completed, pageable)
            .map(t -> new TaskResponse(
                t.getId(), t.getTitle(), t.getNotes(), t.isCompleted(), t.getCreatedAt()
            ));
    }

    // Commits automatically on success; rolls back automatically on RuntimeException!
    @Transactional
    public TaskResponse completeTask(Long id) {
        TaskEntity entity = taskRepo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Task not found: " + id));
        entity.markCompleted(); // Hibernate dirty-checking issues UPDATE automatically!
        return new TaskResponse(
            entity.getId(), entity.getTitle(), entity.getNotes(), entity.isCompleted(), entity.getCreatedAt()
        );
    }
}
```

> **`@Transactional` Interview Gotchas:**
> 1. By default, `@Transactional` rolls back on **unchecked `RuntimeException`**, NOT checked `Exception` (unless you add `@Transactional(rollbackFor = Exception.class)`).
> 2. **Self-invocation bug:** If method `A()` inside the same class calls `this.B()` annotated with `@Transactional`, Spring's AOP proxy is bypassed and the transaction on `B()` does NOT start!

## 6. Official References

- [Spring Data JPA Reference Documentation](https://docs.spring.io/spring-data/jpa/reference/)
- [Flyway Migrations with Spring Boot](https://docs.spring.io/spring-boot/how-to/data-initialization.html#howto.data-initialization.migration-tool.flyway)
- [Spring Framework - Declarative Transaction Management](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative.html)

---

## Mini Challenges

### Challenge 1: Why Disable `spring.jpa.open-in-view: false` in Production?
Spring Boot enables Open Session in View (`open-in-view: true`) by default with a startup warning. Why is OSIV dangerous under high traffic?

<details>
<summary>Show solution</summary>

With OSIV enabled, Hibernate keeps a **HikariCP database connection** checked out for the entire HTTP request lifecycle (including JSON serialization and slow client network writes). Under high concurrency, your connection pool (e.g., 20 connections) exhausts quickly and stalls the whole service! Setting `open-in-view: false` ensures DB connections are acquired and released strictly inside your `@Transactional` service methods.

</details>

### Challenge 2: Never Editing Applied Flyway Migrations
`V1__create_tasks_and_categories.sql` is already deployed to Staging and Production. Tomorrow you need to add a `due_date TIMESTAMPTZ` column to `tasks`. Can you edit `V1__...sql` directly?

<details>
<summary>Show solution</summary>

**NO!** Flyway records a checksum of every applied migration in `flyway_schema_history`. Editing `V1__...sql` causes startup to crash with `FlywayValidateException: Migration checksum mismatch`. Always create a new migration file, **`V2__add_due_date_to_tasks.sql`**, containing `ALTER TABLE tasks ADD COLUMN due_date TIMESTAMPTZ;`.

</details>

---

**Previous part:** [Part 2 - Spring Boot 3 Setup, IoC & DI, & REST APIs](/en/blog/springboot-dasar-02-setup-ioc-di-rest-api) | **Next part:** [Part 4 - Spring Security 6 (`SecurityFilterChain`), `BCrypt`, JWT (`HttpOnly` Cookies & Bearer), & `@PreAuthorize` RBAC](/en/blog/springboot-dasar-04-spring-security-jwt-httponly-cookie)
