---
title: "Setup Spring Boot 3 (Maven), Konsep IoC & Constructor Dependency Injection, & REST API + Validasi"
---

# Setup Spring Boot 3 (Maven), Konsep IoC & Constructor Dependency Injection, & REST API + Validasi

Sekarang kita langsung praktek membuat proyek **Spring Boot 3** pertama dengan **Java 21** dan **Maven**, memahami konsep paling penting di seluruh ekosistem Spring (**IoC Container & Constructor Dependency Injection**), lalu membangun **REST API CRUD + Jakarta Validation + Global Error Handling (`ProblemDetail`)** yang bersih sesuai standar perusahaan!

## 1. Step 1: Generate Proyek via Spring Initializr

Semua developer Spring memulai proyek dari [start.spring.io](https://start.spring.io/):

- **Project:** Maven
- **Language:** Java
- **Spring Boot:** `3.4.x` (atau 3.x stabil terbaru)
- **Java:** `21`
- **Packaging:** Jar
- **Group:** `com.tegarpenemuan`
- **Artifact:** `taskapi`
- **Dependencies:**
  1. `Spring Web` (Tomcat embedded + `@RestController`)
  2. `Validation` (`jakarta.validation` untuk `@NotBlank`, `@Email`, `@Size`)
  3. `Spring Boot Actuator` (health check endpoint untuk Kubernetes/Helm nanti)

Klik **Generate**, ekstrak file `.zip`, lalu jalankan dari terminal:

```bash
cd taskapi
./mvnw spring-boot:run
```

Di Windows PowerShell:

```powershell
.\mvnw.cmd spring-boot:run
```

Dalam 2 detik, server berjalan di `http://localhost:8080`!

## 2. Memahami IoC Container & Constructor Dependency Injection (Pertanyaan Wajib Interview!)

Di Java murni tanpa Spring, kamu harus merakit semua objek manual:
`new TaskController(new TaskService(new TaskRepository()))`.

Di **Spring Boot**, ada **IoC (Inversion of Control) Container** yang otomatis membuat, menyimpan, dan menyuntikkan objek (disebut **Spring Bean**) ke kelas lain yang membutuhkannya!

### Stereotype Annotations Utama (Layered Architecture)

```mermaid
flowchart LR
    C["HTTP Request"] --> CTRL["@RestController (Controller Layer)"]
    CTRL --> SVC["@Service (Business Logic Layer)"]
    SVC --> REPO["@Repository (Data Access Layer)"]
    REPO --> DB[("PostgreSQL / In-Memory")]
```

| Anotasi | Tugas Utama |
|---|---|
| `@RestController` | Menerima HTTP request, validasi input DTO, mengembalikan JSON |
| `@Service` | Menyimpan logika bisnis dan batas transaksi (`@Transactional`) |
| `@Repository` | Berinteraksi dengan database / penyimpanan data |
| `@Configuration` + `@Bean` | Mendaftarkan bean dari library eksternal (misal `PasswordEncoder`, `ObjectMapper`) |

### WAJIB Constructor Injection (Hindari `@Autowired` di Field!)

Di kode Spring lawas, orang sering menulis `@Autowired private TaskService service;` langsung di field. **Di Spring Boot 3 modern, itu adalah anti-pattern!** Selalu gunakan **Constructor Injection** dengan `private final`:

```java
@RestController
@RequestMapping("/api/v1/tasks")
public class TaskController {

    private final TaskService taskService;

    // Jika hanya ada 1 constructor, @Autowired tidak perlu ditulis!
    public TaskController(TaskService taskService) {
        this.taskService = taskService;
    }
}
```

**Kenapa interviewer sangat menyukai Constructor Injection?**
1. Field bisa `final` (immutable & thread-safe).
2. Dependensi langsung terlihat jelas di constructor (gampang mendeteksi circular dependency).
3. Super mudah membuat unit test dengan **JUnit 5 + Mockito** tanpa harus menyalakan Spring Context!

## 3. Step 2: Struktur Folder & DTO `record` + Jakarta Validation

Struktur paket yang rapi (*package-by-feature* sangat populer di microservice Spring Boot modern):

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

Buat DTO input dengan validasi `jakarta.validation` (`task/CreateTaskRequest.java`):

```java
package com.tegarpenemuan.taskapi.task;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateTaskRequest(
    @NotBlank(message = "Judul tugas tidak boleh kosong")
    @Size(max = 120, message = "Judul maksimal 120 karakter")
    String title,

    @Size(max = 500, message = "Catatan maksimal 500 karakter")
    String notes
) {}
```

Buat DTO response (`task/TaskResponse.java`):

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

Buat `task/TaskService.java` (sementara in-memory dulu; di Part 3 kita ganti dengan PostgreSQL + Spring Data JPA!):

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
            throw new ResourceNotFoundException("Task dengan id " + id + " tidak ditemukan");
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

Buat `task/TaskController.java`:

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

## 5. Step 4: Global Exception Handler dengan RFC 7807 `ProblemDetail`

Spring Boot 3 sudah memiliki dukungan bawaan **`ProblemDetail` (RFC 7807)** agar semua error API (404, 400 validation error) punya format JSON yang rapi dan konsisten tanpa `try-catch` berulang di controller!

Buat `common/ResourceNotFoundException.java`:

```java
package com.tegarpenemuan.taskapi.common;

public class ResourceNotFoundException extends RuntimeException {
    public ResourceNotFoundException(String message) {
        super(message);
    }
}
```

Buat `common/GlobalExceptionHandler.java`:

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
            HttpStatus.BAD_REQUEST, "Validasi input gagal"
        );
        pd.setTitle("Validation Error");
        pd.setProperty("errors", fieldErrors);
        return pd;
    }
}
```

## 6. Uji REST API dengan `curl`

```bash
# 1. Buat task valid -> 201 Created
curl -s -i -X POST http://localhost:8080/api/v1/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Belajar Spring Boot 3","notes":"Fokus IoC & DI"}'

# 2. Kirim input kosong -> 400 Bad Request dengan ProblemDetail!
curl -s -i -X POST http://localhost:8080/api/v1/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":""}'

# 3. Ambil ID yang tidak ada -> 404 Not Found
curl -s -i http://localhost:8080/api/v1/tasks/999
```

## 7. Referensi Dokumentasi Resmi

- [Spring Initializr](https://start.spring.io/)
- [Spring Framework - Core IoC Container & Dependency Injection](https://docs.spring.io/spring-framework/reference/core/beans.html)
- [Spring Boot - Developing Web Applications & ProblemDetail](https://docs.spring.io/spring-boot/reference/web/servlet.html)

---

## Tantangan Mini

### Tantangan 1: `@Controller` vs `@RestController`
Apa perbedaan `@Controller` dan `@RestController` di Spring Boot, dan apa yang terjadi jika kamu salah menaruh `@Controller` pada API JSON?

<details>
<summary>Lihat solusi</summary>

`@RestController` adalah gabungan dari `@Controller` + `@ResponseBody`. Artinya nilai return method otomatis di-serialize oleh Jackson menjadi JSON di HTTP response body. Jika kamu hanya memakai `@Controller` tanpa `@ResponseBody`, Spring akan menganggap nilai return sebagai nama *view template* (seperti Thymeleaf/HTML) dan biasanya gagal dengan error `404` / *Circular view path*.

</details>

### Tantangan 2: Menambahkan Endpoint `PATCH /api/v1/tasks/{id}/complete`
Tambahkan method `complete(Long id)` di `TaskService` dan endpoint `@PatchMapping("/{id}/complete")` di `TaskController` untuk menandai sebuah tugas menjadi `completed = true` (ingat: `TaskResponse` adalah `record` immutable!).

<details>
<summary>Lihat solusi</summary>

```java
// Di TaskService:
public TaskResponse complete(Long id) {
    TaskResponse existing = findById(id);
    TaskResponse updated = new TaskResponse(
        existing.id(), existing.title(), existing.notes(), true, existing.createdAt()
    );
    store.put(id, updated);
    return updated;
}

// Di TaskController:
@PatchMapping("/{id}/complete")
public TaskResponse complete(@PathVariable Long id) {
    return taskService.complete(id);
}
```

</details>

---

**Bagian sebelumnya:** [Bagian 1 - Peta Loker Java Spring Boot & Fondasi Java 21 Modern](/blog/springboot-dasar-01-peta-loker-java21-fondasi) | **Bagian berikutnya:** [Bagian 3 - Database Produksi: Spring Data JPA (Hibernate), PostgreSQL Docker, Flyway Migration, `@Transactional`, & Solusi N+1 Query](/blog/springboot-dasar-03-spring-data-jpa-postgresql-flyway)
