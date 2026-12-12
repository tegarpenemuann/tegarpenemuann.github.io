---
title: "Industry-Standard Testing: Unit Tests (JUnit 5 + Mockito), Web Slices (@WebMvcTest), & Real PostgreSQL Integration Tests with Testcontainers"
---

# Industry-Standard Testing: Unit Tests (JUnit 5 + Mockito), Web Slices (`@WebMvcTest`), & Real PostgreSQL Integration Tests with Testcontainers

In Java Spring Boot hiring take-home assignments and live coding rounds, automated tests are one of the fastest ways to stand out from other candidates. Shipping clean **JUnit 5 + Mockito + Testcontainers** tests immediately signals mid/senior engineering discipline!

In this part, we build all **3 layers of the Spring Boot 3 testing pyramid**:
1. **Pure Unit Tests (JUnit 5 + Mockito):** millisecond execution, zero Spring Context overhead!
2. **Web Slice Tests (`@WebMvcTest` + `MockMvc`):** verify routes, `@Valid` validation, HTTP 400/404/201 codes, and `GlobalExceptionHandler`.
3. **Real Integration Tests (`@SpringBootTest` + Testcontainers):** automatically spins up a real **PostgreSQL Docker container + Flyway** during `./mvnw test` (no fake H2 SQL dialect mismatches!).

## 1. Add Testcontainers Dependencies

`spring-boot-starter-test` already bundles **JUnit 5**, **Mockito**, **AssertJ**, and **MockMvc**. Add Testcontainers in `pom.xml`:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-test</artifactId>
    <scope>test</scope>
</dependency>
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-testcontainers</artifactId>
    <scope>test</scope>
</dependency>
<dependency>
    <groupId>org.testcontainers</groupId>
    <artifactId>junit-jupiter</artifactId>
    <scope>test</scope>
</dependency>
<dependency>
    <groupId>org.testcontainers</groupId>
    <artifactId>postgresql</artifactId>
    <scope>test</scope>
</dependency>
```

## 2. Layer 1: Fast Unit Tests with JUnit 5 + Mockito

Because we used **Constructor Injection** in Part 2, testing `TaskJpaService` requires zero Spring boot time!

Create `src/test/java/com/tegarpenemuan/taskapi/task/TaskJpaServiceTest.java`:

```java
package com.tegarpenemuan.taskapi.task;

import com.tegarpenemuan.taskapi.common.ResourceNotFoundException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TaskJpaServiceTest {

    @Mock
    private TaskRepository taskRepo;

    @InjectMocks
    private TaskJpaService service;

    @Test
    void completeTask_marksEntityCompleted_whenFound() {
        // Arrange
        TaskEntity entity = new TaskEntity("Learn Mockito", "Fast unit test", null);
        when(taskRepo.findById(1L)).thenReturn(Optional.of(entity));

        // Act
        TaskResponse result = service.completeTask(1L);

        // Assert
        assertThat(result.completed()).isTrue();
        assertThat(result.title()).isEqualTo("Learn Mockito");
        verify(taskRepo).findById(1L);
    }

    @Test
    void completeTask_throwsNotFound_whenMissing() {
        when(taskRepo.findById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.completeTask(99L))
            .isInstanceOf(ResourceNotFoundException.class)
            .hasMessageContaining("99");
    }
}
```

## 3. Layer 2: Web Slice Tests (`@WebMvcTest` + `MockMvc`)

`@WebMvcTest(TaskController.class)` boots ONLY the Web MVC layer (Controllers, Jackson, Validation, `@RestControllerAdvice`) without touching JPA or the database!

```java
package com.tegarpenemuan.taskapi.task;

import com.tegarpenemuan.taskapi.common.GlobalExceptionHandler;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(TaskController.class)
@Import(GlobalExceptionHandler.class)
@AutoConfigureMockMvc(addFilters = false) // Focus on controller validation without security filters
class TaskControllerWebTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private TaskService taskService;

    @Test
    void createTask_returns400ProblemDetail_whenTitleBlank() throws Exception {
        mockMvc.perform(post("/api/v1/tasks")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"title": "", "notes": "empty"}
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.title").value("Validation Error"))
            .andExpect(jsonPath("$.errors.title").exists());
    }
}
```

## 4. Layer 3: Real Integration Tests with Testcontainers (`@ServiceConnection`)

In Spring Boot 3.1+, **`@ServiceConnection`** automatically wires a disposable **PostgreSQL 16 Docker container** into Spring's DataSource, runs your real **Flyway** migrations (`V1__...sql`), executes the test, and tears down the container cleanly!

```java
package com.tegarpenemuan.taskapi.task;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Testcontainers
class TaskRepositoryIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    private TaskRepository taskRepo;

    @Test
    void savesAndLoadsTaskAgainstRealPostgresAndFlyway() {
        TaskEntity saved = taskRepo.save(new TaskEntity("Testcontainers OK", "Real PG 16", null));

        assertThat(saved.getId()).isNotNull();
        assertThat(taskRepo.findById(saved.getId())).isPresent();
    }
}
```

Run the entire suite with one command:

```bash
./mvnw test
```

## 5. Official References

- [Spring Boot Testing Reference](https://docs.spring.io/spring-boot/reference/testing/index.html)
- [Spring Boot + Testcontainers `@ServiceConnection`](https://docs.spring.io/spring-boot/reference/testing/testcontainers.html)
- [JUnit 5 User Guide](https://junit.org/junit5/docs/current/user-guide/)

---

## Mini Challenges

### Challenge 1: Why Avoid H2 In-Memory DB for Integration Tests?
Many older tutorials use H2 to test Spring Data JPA repositories. What is the biggest production risk if your live system runs PostgreSQL?

<details>
<summary>Show solution</summary>

PostgreSQL-specific SQL features (`JSONB`, `TIMESTAMPTZ`, `ON CONFLICT`, `ILIKE`, partial indexes) and **Flyway** migration scripts often behave differently in H2. Tests pass locally on H2 and then **crash on deployment to real PostgreSQL**! **Testcontainers PostgreSQL** guarantees your SQL queries and Flyway migrations run against the exact same database engine as production.

</details>

### Challenge 2: Balancing `@ExtendWith(MockitoExtension.class)` vs `@SpringBootTest`
Why do mature Spring teams aim for roughly 80% unit tests (`MockitoExtension`) and 20% integration tests (`@SpringBootTest` + Testcontainers) instead of making every test a `@SpringBootTest`?

<details>
<summary>Show solution</summary>

Booting `@SpringBootTest` and Docker containers takes seconds per context, whereas pure `MockitoExtension` unit tests finish in **milliseconds** without loading Spring. An 80/20 split keeps local feedback and CI pipelines fast while still proving real SQL, Flyway migrations, and Spring wiring in integration tests.

</details>

---

**Previous part:** [Part 5 - Redis Caching & Event-Driven Kafka](/en/blog/springboot-dasar-05-redis-cache-kafka-event-driven) | **Next part:** [Part 7 - Production Readiness: Spring Boot Actuator, Prometheus Metrics, Multi-Stage Layered Docker, & JVM Container Tuning](/en/blog/springboot-dasar-07-actuator-observability-docker-jvm)
