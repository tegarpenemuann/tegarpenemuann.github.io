---
title: "Database Produksi: Spring Data JPA (Hibernate), PostgreSQL Docker, Flyway Migration, @Transactional, & Solusi N+1 Query"
---

# Database Produksi: Spring Data JPA (Hibernate), PostgreSQL Docker, Flyway Migration, `@Transactional`, & Solusi N+1 Query

Di dunia kerja Java Spring Boot (terutama bank dan fintech), hampir 100% proyek memakai **Spring Data JPA (Hibernate)** bersama **PostgreSQL / MySQL / Oracle** dan **Flyway (atau Liquibase)** untuk migrasi skema database. Di bagian ini, kita akan menghubungkan aplikasi Spring Boot 3 kita ke **PostgreSQL di Docker**, memasang **Flyway**, membuat Entity & Repository dengan Pagination, memahami jebakan `@Transactional`, serta mengatasi **N+1 Query Problem** (topik favorit technical interview Java!).

## 1. Step 1: Tambah Dependensi & Jalankan PostgreSQL dengan Docker Compose

Tambahkan dependensi berikut di `pom.xml`:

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

Jalankan PostgreSQL 16 lokal dengan `docker-compose.yml`:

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

## 2. Step 2: Konfigurasi `application.yml` & Aturan Emas Flyway

**Aturan Emas Produksi:** Di tutorial pemula sering ditulis `ddl-auto: update` (Hibernate mengubah tabel otomatis). **Di produksi itu dilarang keras** karena berisiko merusak data tanpa riwayat versi! Gunakan **`ddl-auto: validate`** + **Flyway** agar setiap perubahan tabel tercatat di Git sebagai file SQL berurutan.

Buat `src/main/resources/application.yml`:

```yaml
spring:
  datasource:
    url: ${DB_URL:jdbc:postgresql://localhost:5432/taskdb}
    username: ${DB_USER:app}
    password: ${DB_PASS:secret}
  jpa:
    hibernate:
      ddl-auto: validate # Hibernate hanya memvalidasi skema terhadap Entity; Flyway yang mengubah tabel!
    open-in-view: false  # PENTING: matikan OSIV agar koneksi DB tidak ditahan saat serialisasi JSON!
    properties:
      hibernate:
        format_sql: true
  flyway:
    enabled: true
```

Buat file migrasi pertama `src/main/resources/db/migration/V1__create_tasks_and_categories.sql` (perhatikan **dua underscore** `__`!):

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

Saat Spring Boot start, Flyway otomatis menjalankan `V1__...sql` sekali dan mencatat checksum-nya di tabel `flyway_schema_history`.

## 3. Step 3: Membuat JPA Entity (`@Entity`) & `JpaRepository`

Perhatikan dua best practice penting di Entity Hibernate:
1. Gunakan `FetchType.LAZY` pada relasi `@ManyToOne` (default JPA sebenarnya `EAGER` yang sering memicu query tidak perlu!).
2. **Jangan pernah langsung me-return `@Entity` dari `@RestController`!** Selalu konversi ke DTO (`record`) agar terhindar dari *LazyInitializationException* dan bocornya kolom sensitif.

Buat `task/CategoryEntity.java`:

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

    protected CategoryEntity() {} // Wajib ada no-arg constructor untuk JPA

    public CategoryEntity(String name) { this.name = name; }
    public Long getId() { return id; }
    public String getName() { return name; }
}
```

Buat `task/TaskEntity.java`:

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

## 4. Memecahkan Masalah N+1 Query dengan `@EntityGraph` & Pagination (`Pageable`)

Bayangkan kamu mengambil **50 Task** dengan `taskRepo.findAll()`, lalu di loop kamu memanggil `task.getCategory().getName()`. Karena `category` bersifat `LAZY`, Hibernate akan menembak **1 query untuk 50 task + 50 query terpisah untuk setiap kategori = 51 query (N+1 Problem)!**

**Solusi bersih di Spring Data JPA:** gunakan **`@EntityGraph(attributePaths = "category")`** (atau JPQL `LEFT JOIN FETCH`) agar Hibernate mengambil Task + Category dalam **1 query SQL `LEFT OUTER JOIN` saja**!

Buat `task/TaskRepository.java`:

```java
package com.tegarpenemuan.taskapi.task;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TaskRepository extends JpaRepository<TaskEntity, Long> {

    // 1 query SQL JOIN, sekaligus mendukung Pagination & Sorting bawaan Spring!
    @EntityGraph(attributePaths = "category")
    Page<TaskEntity> findByCompleted(boolean completed, Pageable pageable);
}
```

## 5. Menggunakan `@Transactional` dengan Benar di Service Layer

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

    // readOnly = true mengoptimalkan performa Hibernate (skip dirty checking!)
    @Transactional(readOnly = true)
    public Page<TaskResponse> listByStatus(boolean completed, Pageable pageable) {
        return taskRepo.findByCompleted(completed, pageable)
            .map(t -> new TaskResponse(
                t.getId(), t.getTitle(), t.getNotes(), t.isCompleted(), t.getCreatedAt()
            ));
    }

    // Semua perubahan entity di dalam @Transactional otomatis commit jika sukses,
    // dan otomatis ROLLBACK jika terjadi RuntimeException!
    @Transactional
    public TaskResponse completeTask(Long id) {
        TaskEntity entity = taskRepo.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Task tidak ditemukan: " + id));
        entity.markCompleted(); // Hibernate dirty-checking otomatis menjalankan UPDATE!
        return new TaskResponse(
            entity.getId(), entity.getTitle(), entity.getNotes(), entity.isCompleted(), entity.getCreatedAt()
        );
    }
}
```

> **Jebakan Interview `@Transactional`:**
> 1. Secara default, `@Transactional` hanya rollback pada **`RuntimeException`** (unchecked), TIDAK rollback pada checked `Exception` (kecuali ditulis `@Transactional(rollbackFor = Exception.class)`).
> 2. **Self-invocation bug:** Jika method `A()` di kelas yang sama memanggil `this.B()` yang beranotasi `@Transactional`, anotasi pada `B()` **tidak akan berjalan** karena bypass Spring AOP Proxy!

## 6. Referensi Dokumentasi Resmi

- [Spring Data JPA Reference Documentation](https://docs.spring.io/spring-data/jpa/reference/)
- [Flyway Migrations with Spring Boot](https://docs.spring.io/spring-boot/how-to/data-initialization.html#howto.data-initialization.migration-tool.flyway)
- [Spring Framework - Declarative Transaction Management (`@Transactional`)](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative.html)

---

## Tantangan Mini

### Tantangan 1: Kenapa `spring.jpa.open-in-view: false` Wajib di Produksi?
Secara default Spring Boot mengaktifkan `open-in-view: true` (OSIV) bahkan memunculkan warning saat startup. Apa bahaya OSIV di traffic tinggi?

<details>
<summary>Lihat solusi</summary>

Dengan OSIV menyala, Hibernate menahan **Database Connection dari HikariCP** terbuka sepanjang seluruh siklus HTTP request (termasuk saat serialisasi JSON dan pengiriman data ke client yang lambat). Di traffic tinggi, connection pool DB (misal 20 koneksi) akan cepat habis (*connection pool exhaustion*) sehingga API macet total! Mematikan `open-in-view: false` memaksa semua query selesai cepat di dalam `@Transactional` Service layer.

</details>

### Tantangan 2: Aturan Mengubah File Migrasi Flyway
File `V1__create_tasks_and_categories.sql` sudah ter-deploy ke Staging dan Production. Besok ada permintaan menambah kolom `due_date TIMESTAMPTZ` ke tabel `tasks`. Apakah kamu boleh mengedit file `V1__...sql` langsung?

<details>
<summary>Lihat solusi</summary>

**TIDAK BOLEH!** Flyway menyimpan checksum setiap file migrasi yang sudah dijalankan di `flyway_schema_history`. Jika kamu mengedit `V1__...sql`, aplikasi akan **gagal startup** dengan `FlywayValidateException: Migration checksum mismatch`. Cara yang benar: buat file migrasi baru **`V2__add_due_date_to_tasks.sql`** berisi `ALTER TABLE tasks ADD COLUMN due_date TIMESTAMPTZ;`.

</details>

---

**Bagian sebelumnya:** [Bagian 2 - Setup Spring Boot 3, IoC & DI, & REST API](/blog/springboot-dasar-02-setup-ioc-di-rest-api) | **Bagian berikutnya:** [Bagian 4 - Spring Security 6 (`SecurityFilterChain`), Password `BCrypt`, JWT (`HttpOnly` Cookie & Bearer), & `@PreAuthorize` RBAC](/blog/springboot-dasar-04-spring-security-jwt-httponly-cookie)
