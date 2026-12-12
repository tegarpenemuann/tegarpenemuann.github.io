---
title: "Spring Boot 3 Setup (Maven), IoC & Constructor Dependency Injection, & Validated REST APIs"
---

# Spring Boot 3 Setup (Maven), IoC & Constructor Dependency Injection, & Validated REST APIs

Let's build our first real **Spring Boot 3** project with **Java 21** and **Maven**, master the core concept behind all of Spring (**IoC Container & Constructor Dependency Injection**), and implement a clean **REST API with Jakarta Validation and RFC 7807 `ProblemDetail` Global Error Handling**!

## 1. Step 1: Bootstrap via Spring Initializr

Every Spring Boot developer starts at [start.spring.io](https://start.spring.io/):

- **Project:** Maven
- **Language:** Java
- **Spring Boot:** `3.4.x` (latest stable 3.x)
- **Java:** `21`
- **Packaging:** Jar
- **Group:** `com.tegarpenemuan`
- **Artifact:** `taskapi`
- **Dependencies:**
  1. `Spring Web` (embedded Tomcat + `@RestController`)
  2. `Validation` (`jakarta.validation` annotations)
  3. `Spring Boot Actuator` (health endpoints for Kubernetes & Helm later)

Click **Generate**, extract the zip, and launch it:

```bash
cd taskapi
./mvnw spring-boot:run
```

On Windows PowerShell:

```powershell
.\mvnw.cmd spring-boot:run
```

Your server starts on `http://localhost:8080` in ~2 seconds!

## 2. Understanding the IoC Container & Constructor Dependency Injection

In plain Java, you wire dependencies manually:
`new TaskController(new TaskService(new TaskRepository()))`.

In **Spring Boot**, the **IoC (Inversion of Control) Container** discovers classes annotated as **Spring Beans**, manages their lifecycle, and automatically injects them where needed!

```mermaid
flowchart LR
    C["HTTP Request"] --> CTRL["@RestController (Controller Layer)"]
    CTRL --> SVC["@Service (Business Logic Layer)"]
    SVC --> REPO["@Repository (Data Access Layer)"]
    REPO --> DB[("PostgreSQL / In-Memory")]
```

| Annotation | Responsibility |
|---|---|
| `@RestController` | Handles HTTP requests, validates DTOs, returns JSON |
| `@Service` | Business logic & transaction boundaries (`@Transactional`) |
| `@Repository` | Database / persistence access |
| `@Configuration` + `@Bean` | Registers third-party objects (e.g., `PasswordEncoder`) as Beans |

### Always Use Constructor Injection (Never Field `@Autowired`!)

Legacy tutorials often show `@Autowired private TaskService service;` on fields. **In modern Spring Boot 3, prefer Constructor Injection with `private final`:**

```java
@RestController
@RequestMapping("/api/v1/tasks")
public class TaskController {

    private final TaskService taskService;

    // With a single constructor, Spring injects automatically without @Autowired!
    public TaskController(TaskService taskService) {
        this.taskService = taskService;
    }
}
```

**Why interviewers love Constructor Injection:**
1. Fields stay `final` (immutable & thread-safe).
2. Dependencies are explicit and circular dependencies fail fast at startup.
3. Trivial to unit test with **JUnit 5 + Mockito** without booting Spring!

## 3. Step 2: Feature Package Layout & Validated `record` DTOs

```text
src/main/java/com/tegarpenemuan/taskapi/
├── TaskapiApplication.java
├── common/
│   ├── ResourceNotFoundException.java
│   └── GlobalExceptionHandler.java
└── task/
    ├── CreateTaskRequest.java
    ├── TaskResponse.java
    ├── TaskService.java
    └── TaskController.java
```

Create `task/CreateTaskRequest.java`:

```java
package com.tegarpenemuan.taskapi.task;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateTaskRequest(
    @NotBlank(message = "Task title must not be blank")
    @Size(max = 120, message = "Title must be at most 120 characters")
    String title,

    @Size(max = 500, message = "Notes must be at most 500 characters")
    String notes
) {}
```

Create `task/TaskResponse.java`:

```java
package com.tegarpenemuan.taskapi.task;

import java.time.Instant;

public record TaskResponse(
    Long id,
    String title,
    String notes,
    boolean completed,
    Instant createdAt
) {}
```

## 4. Step 3: Service & Controller CRUD

Create `task/TaskService.java` (in-memory for now; we wire PostgreSQL + Spring Data JPA in Part 3!):

```java
package com.tegarpenemuan.taskapi.task;

import com.tegarpenemuan.taskapi.common.ResourceNotFoundException;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

@Service
public class TaskService {

    private final Map<Long, TaskResponse> store = new ConcurrentHashMap<>();
    private final AtomicLong seq = new AtomicLong(1);

    public List<TaskResponse> findAll() {
        return store.values().stream().toList();
    }

    public TaskResponse findById(Long id) {
        TaskResponse task = store.get(id);
        if (task == null) {
            throw new ResourceNotFoundException("Task with id " + id + " not found");
        }
        return task;
    }

    public TaskResponse create(CreateTaskRequest req) {
        Long id = seq.getAndIncrement();
        TaskResponse task = new TaskResponse(id, req.title().trim(), req.notes(), false, Instant.now());
        store.put(id, task);
        return task;
    }
}
```

Create `task/TaskController.java`:

```java
package com.tegarpenemuan.taskapi.task;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/tasks")
public class TaskController {

    private final TaskService taskService;

    public TaskController(TaskService taskService) {
        this.taskService = taskService;
    }

    @GetMapping
    public List<TaskResponse> list() {
        return taskService.findAll();
    }

    @GetMapping("/{id}")
    public TaskResponse getById(@PathVariable Long id) {
        return taskService.findById(id);
    }

    @PostMapping
    public ResponseEntity<TaskResponse> create(@Valid @RequestBody CreateTaskRequest req) {
        TaskResponse created = taskService.create(req);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }
}
```

## 5. Step 4: Global Exception Handler with RFC 7807 `ProblemDetail`

Spring Boot 3 natively supports **RFC 7807 `ProblemDetail`** so every error (400 validation, 404 not found) returns a consistent JSON structure without scattered `try-catch` blocks!

Create `common/ResourceNotFoundException.java`:

```java
package com.tegarpenemuan.taskapi.common;

public class ResourceNotFoundException extends RuntimeException {
    public ResourceNotFoundException(String message) {
        super(message);
    }
}
```

Create `common/GlobalExceptionHandler.java`:

```java
package com.tegarpenemuan.taskapi.common;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.HashMap;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(ResourceNotFoundException.class)
    public ProblemDetail handleNotFound(ResourceNotFoundException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
        pd.setTitle("Resource Not Found");
        return pd;
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ProblemDetail handleValidation(MethodArgumentNotValidException ex) {
        Map<String, String> fieldErrors = new HashMap<>();
        ex.getBindingResult().getFieldErrors()
            .forEach(err -> fieldErrors.put(err.getField(), err.getDefaultMessage()));

        ProblemDetail pd = ProblemDetail.forStatusAndDetail(
            HttpStatus.BAD_REQUEST, "Input validation failed"
        );
        pd.setTitle("Validation Error");
        pd.setProperty("errors", fieldErrors);
        return pd;
    }
}
```

## 6. Test the REST API with `curl`

```bash
# 1. Create a valid task -> 201 Created
curl -s -i -X POST http://localhost:8080/api/v1/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Learn Spring Boot 3","notes":"Focus on IoC & DI"}'

# 2. Send blank title -> 400 Bad Request ProblemDetail
curl -s -i -X POST http://localhost:8080/api/v1/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":""}'

# 3. Fetch missing ID -> 404 Not Found
curl -s -i http://localhost:8080/api/v1/tasks/999
```

## 7. Official References

- [Spring Initializr](https://start.spring.io/)
- [Spring Framework - Core IoC Container & Dependency Injection](https://docs.spring.io/spring-framework/reference/core/beans.html)
- [Spring Boot - Developing Web Applications & ProblemDetail](https://docs.spring.io/spring-boot/reference/web/servlet.html)

---

## Mini Challenges

### Challenge 1: `@Controller` vs `@RestController`
What is the difference between `@Controller` and `@RestController`, and what breaks if you accidentally use `@Controller` on a JSON API class?

<details>
<summary>Show solution</summary>

`@RestController` combines `@Controller` + `@ResponseBody`, telling Spring to serialize return values directly to JSON via Jackson. If you use `@Controller` without `@ResponseBody`, Spring treats the return value as a view template name (e.g., Thymeleaf HTML) and fails with a `404` or circular view path error.

</details>

### Challenge 2: Add `PATCH /api/v1/tasks/{id}/complete`
Add a `complete(Long id)` method in `TaskService` and a `@PatchMapping("/{id}/complete")` endpoint in `TaskController` to mark a task as `completed = true` (remember `TaskResponse` is an immutable `record`!).

<details>
<summary>Show solution</summary>

```java
// In TaskService:
public TaskResponse complete(Long id) {
    TaskResponse existing = findById(id);
    TaskResponse updated = new TaskResponse(
        existing.id(), existing.title(), existing.notes(), true, existing.createdAt()
    );
    store.put(id, updated);
    return updated;
}

// In TaskController:
@PatchMapping("/{id}/complete")
public TaskResponse complete(@PathVariable Long id) {
    return taskService.complete(id);
}
```

</details>

---

**Previous part:** [Part 1 - Java Spring Boot Job Market & Modern Java 21](/en/blog/springboot-dasar-01-peta-loker-java21-fondasi) | **Next part:** [Part 3 - Production Databases: Spring Data JPA (Hibernate), PostgreSQL Docker, Flyway Migrations, `@Transactional`, & Solving N+1 Queries](/en/blog/springboot-dasar-03-spring-data-jpa-postgresql-flyway)
