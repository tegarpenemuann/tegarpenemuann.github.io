---
title: "Testing Standar Industri: Unit Test (JUnit 5 + Mockito), Slice Test (@WebMvcTest), & Integration Test dengan Testcontainers"
---

# Testing Standar Industri: Unit Test (JUnit 5 + Mockito), Slice Test (`@WebMvcTest`), & Integration Test dengan Testcontainers

Di banyak perusahaan teknologi & perbankan, hasil **technical test / take-home assignment Java Spring Boot** sering dinilai langsung dari kualitas **automated test**-nya! Kalau kode CRUD-mu jalan tapi tidak ada unit test JUnit 5 + Mockito, kandidat lain yang menyertakan testing rapi biasanya langsung menang telak.

Di bagian ini kita praktekkan **3 lapisan piramida testing Spring Boot 3**:
1. **Unit Test murni (JUnit 5 + Mockito):** super cepat (milidetik), tanpa menyalakan Spring Context!
2. **Web Slice Test (`@WebMvcTest` + `MockMvc`):** menguji routing, validasi `@Valid`, status HTTP 400/404/201, dan `GlobalExceptionHandler`.
3. **Integration Test nyata (`@SpringBootTest` + Testcontainers):** menjalankan **PostgreSQL Docker sungguhan + Flyway** otomatis saat `./mvnw test` (bukan H2 palsu yang sering beda dialek SQL!).

## 1. Tambah Dependensi Testcontainers

`spring-boot-starter-test` sudah otomatis membawa **JUnit 5**, **Mockito**, **AssertJ**, dan **MockMvc**. Untuk integration test PostgreSQL nyata, tambahkan Testcontainers di `pom.xml`:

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

## 2. Lapisan 1: Unit Test Cepat dengan JUnit 5 + Mockito

Karena di Part 2 kita konsisten memakai **Constructor Injection**, mengetes `TaskJpaService` dengan Mockito tidak perlu menyalakan Spring sama sekali!

Buat `src/test/java/com/tegarpenemuan/taskapi/task/TaskJpaServiceTest.java`:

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
        TaskEntity entity = new TaskEntity("Belajar Mockito", "Unit test cepat", null);
        when(taskRepo.findById(1L)).thenReturn(Optional.of(entity));

        // Act
        TaskResponse result = service.completeTask(1L);

        // Assert
        assertThat(result.completed()).isTrue();
        assertThat(result.title()).isEqualTo("Belajar Mockito");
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

## 3. Lapisan 2: Web Slice Test (`@WebMvcTest` + `MockMvc`)

`@WebMvcTest(TaskController.class)` hanya memuat layer Web (Controller, Jackson, Validation, `@RestControllerAdvice`), **tanpa memuat JPA/Database**, jadi tetap cepat!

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
@AutoConfigureMockMvc(addFilters = false) // Fokus uji validasi controller tanpa security filter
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
                    {"title": "", "notes": "kosong"}
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.title").value("Validation Error"))
            .andExpect(jsonPath("$.errors.title").exists());
    }
}
```

## 4. Lapisan 3: Integration Test Nyata dengan Testcontainers (`@ServiceConnection`)

Di Spring Boot 3.1+, anotasi **`@ServiceConnection`** adalah sihir paling keren untuk integration testing: Testcontainers otomatis menyalakan container **PostgreSQL 16**, menyuntikkan URL/username/password-nya ke Spring DataSource, menjalankan migrasi **Flyway** (`V1__...sql`), lalu mematikan container secara otomatis setelah test selesai!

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

Jalankan seluruh rangkaian test dengan satu perintah:

```bash
./mvnw test
```

## 5. Referensi Dokumentasi Resmi

- [Spring Boot Testing Reference](https://docs.spring.io/spring-boot/reference/testing/index.html)
- [Spring Boot + Testcontainers `@ServiceConnection`](https://docs.spring.io/spring-boot/reference/testing/testcontainers.html)
- [JUnit 5 User Guide](https://junit.org/junit5/docs/current/user-guide/)

---

## Tantangan Mini

### Tantangan 1: Kenapa Jangan Andalkan H2 In-Memory Database untuk Integration Test?
Banyak tutorial lama memakai H2 database untuk test repository Spring Data JPA. Apa risiko terbesarnya ketika produksi memakai PostgreSQL?

<details>
<summary>Lihat solusi</summary>

Dialek SQL, fungsi spesifik PostgreSQL (seperti `JSONB`, `TIMESTAMPTZ`, `ON CONFLICT`, `ILIKE`, index parsial), serta perilaku migrasi **Flyway** sering berbeda jauh dengan H2. Akibatnya, test bisa "hijau" di H2 tetapi langsung **error saat deploy ke PostgreSQL produksi**! Menggunakan **Testcontainers PostgreSQL** menjamin test berjalan di engine database yang 100% identik dengan produksi.

</details>

### Tantangan 2: Kapan Memakai `@ExtendWith(MockitoExtension.class)` vs `@SpringBootTest`?
Mengapa proyek yang sehat biasanya memiliki 80% unit test (`MockitoExtension`) dan 20% integration test (`@SpringBootTest` + Testcontainers), bukan 100% `@SpringBootTest`?

<details>
<summary>Lihat solusi</summary>

Menyalakan penuh `@SpringBootTest` + container Docker membutuhkan beberapa detik hingga puluhan detik, sedangkan unit test murni dengan `MockitoExtension` berjalan dalam **beberapa milidetik** karena tidak memuat Spring Context. Kombinasi 80/20 menjaga feedback loop developer & CI/CD tetap super cepat, sambil tetap memverifikasi query SQL, Flyway, dan wiring Spring secara nyata di 20% integration test.

</details>

---

**Bagian sebelumnya:** [Bagian 5 - Caching Redis & Event-Driven Kafka](/blog/springboot-dasar-05-redis-cache-kafka-event-driven) | **Bagian berikutnya:** [Bagian 7 - Production Readiness: Spring Boot Actuator, Prometheus Metrics, Multi-Stage Layered Docker, & JVM Container Tuning](/blog/springboot-dasar-07-actuator-observability-docker-jvm)
