---
title: "Peta Loker Java Spring Boot di Indonesia & Fondasi Java 21 Modern (record, Optional, Stream API, Virtual Threads)"
---

# Peta Loker Java Spring Boot di Indonesia & Fondasi Java 21 Modern (`record`, `Optional`, Stream API, Virtual Threads)

Kalau kamu membuka LinkedIn, JobStreet, atau Glints untuk posisi **Backend Engineer** di Indonesia, khususnya di **perbankan (bank konvensional & bank digital), fintech, payment gateway, multifinance, telco, dan IT consultant**, satu nama hampir selalu muncul di daftar persyaratan utama: **Java & Spring Boot** (sering dipasangkan dengan **Docker, Kubernetes, Helm, Kafka, dan PostgreSQL**).

Kenapa? Karena ekosistem **JVM + Spring Boot** sudah terbukti puluhan tahun menangani transaksi finansial bervolume tinggi, punya ekosistem standar enterprise yang sangat matang, serta dukungan keamanan dan maintainability jangka panjang.

Seri **8 bagian step-by-step** ini disusun khusus sebagai **catatan belajar dari nol sampai siap melamar loker Java Spring Boot modern (Java 21 + Spring Boot 3 + Helm)**.

::: tip Baru Pertama Kali Belajar Bahasa Java?
Jika kamu belum pernah menulis Java sebelumnya (OOP, `interface`, Collections/Generics, Exception, Stream API, dan Maven), mulai dulu dari seri prasyaratnya: **[Belajar Java 21 dari Dasar (8 Bagian)](/blog/java-dasar-01-pengenalan-jdk21-variabel-tipe-data)**!
:::

## 1. Peta Skill yang Paling Sering Dicari di Loker Java Spring Boot (Indonesia)

Berdasarkan pola kualifikasi loker **Java Backend / Spring Boot Engineer** di JobStreet, Glints, dan LinkedIn untuk level Junior hingga Mid/Senior:

| Pilar Skill | Teknologi Utama di Loker | Peran di Proyek Nyata |
|---|---|---|
| **1. Core Language** | **Java 17 / Java 21 LTS** | OOP, `record`, `Optional`, Stream API, Virtual Threads |
| **2. Web Framework** | **Spring Boot 3.x** (Maven / Gradle) | REST API, IoC/DI, Validasi, Global Exception Handler |
| **3. Database & ORM** | **Spring Data JPA (Hibernate)**, PostgreSQL/MySQL/Oracle, **Flyway** | Entity, Repository, `@Transactional`, anti N+1 Query, migrasi skema |
| **4. Security** | **Spring Security 6**, JWT, OAuth2 / OIDC | `SecurityFilterChain`, RBAC `@PreAuthorize`, `HttpOnly` Cookie / Bearer |
| **5. Event & Cache** | **Redis** & **Apache Kafka** / RabbitMQ | Caching berkecepatan tinggi & arsitektur *event-driven* transaksi |
| **6. Testing** | **JUnit 5, Mockito, MockMvc, Testcontainers** | Unit test business logic & integration test DB sungguhan |
| **7. Production & Docker** | **Spring Boot Actuator**, Prometheus, Docker Multi-Stage | Health probes (`/actuator/health`), metrik, tuning JVM container |
| **8. Orchestration** | **Kubernetes (K8s) & Helm Charts** | Packaging manifest (`values.yaml` dev/staging/prod), CI/CD, rollback |

> **Kabar baik buat kamu yang sudah pernah belajar Go, Node.js, atau TypeScript:** konsep REST API, SQL, Redis, Kafka, Docker, Kubernetes, dan JWT semuanya **100% terpakai ulang!** Kamu tinggal menguasai sintaks **Java 21 modern**, pola pikir **Spring Boot 3**, dan cara deploy dengan **Helm**.

## 2. Step 1: Install JDK 21 (LTS) & Verifikasi di Terminal

Saat ini standar proyek baru di industri adalah **Java 17 LTS** atau **Java 21 LTS** (hindari belajar dari tutorial lawas Java 8!).

1. Unduh **Eclipse Temurin JDK 21 (LTS)** gratis dari [adoptium.net](https://adoptium.net/) (tersedia untuk Windows, macOS, dan Linux), atau pakai SDKMAN di macOS/Linux (`sdk install java 21.0.5-tem`).
2. Cek instalasi dari terminal:

```bash
java -version
# Output: openjdk version "21.0.x" ...
```

3. Untuk IDE, mayoritas developer Java memakai **IntelliJ IDEA Community Edition** (gratis) atau **VS Code** dengan *Extension Pack for Java* + *Spring Boot Extension Pack*.

## 3. Fondasi Java 21 Modern yang Wajib Dikuasai Sebelum Spring Boot

Java modern jauh lebih ringkas daripada reputasi Java zaman dulu yang terkenal bertele-tele. Berikut **5 fitur Java 21** yang akan muncul di hampir setiap file Spring Boot 3:

### A. `record`: DTO Immutable Hanya 1 Baris!
Dulu di Java 8, membuat class DTO butuh 50 baris (constructor, getter, `equals`, `hashCode`, `toString`). Di Java 17/21, cukup **1 baris dengan `record`**:

```java
public record UserDto(Long id, String name, String email, boolean active) {}
```

Otomatis punya constructor, accessor (`user.name()`, `user.email()`), `equals()`, `hashCode()`, `toString()`, dan bersifat **immutable** (aman untuk concurrency!).

### B. `Optional<T>`: Pengganti `null` yang Aman dari `NullPointerException`
Spring Data JPA selalu mengembalikan `Optional<User>` saat mencari data berdasarkan ID agar developer dipaksa menangani kasus "data tidak ditemukan":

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

        // Pola paling umum di Spring Service:
        // User user = userRepo.findById(id).orElseThrow(() -> new NotFoundException("User not found"));
    }
}
```

### C. Stream API & Lambda: Filter, Map, & Aggregate Koleksi dengan Bersih
Sangat sering dipakai untuk mengubah list Entity DB menjadi list DTO atau menghitung total transaksi:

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

        // Ambil semua transaksi DEBIT, lalu jumlahkan nominalnya
        long totalDebit = txs.stream()
            .filter(t -> "DEBIT".equals(t.type()))
            .mapToLong(Tx::amount)
            .sum();

        List<String> debitIds = txs.stream()
            .filter(t -> "DEBIT".equals(t.type()))
            .map(Tx::id)
            .toList(); // Java 16+: langsung immutable List!

        System.out.println("Total Debit: " + totalDebit); // 125000
        System.out.println("Debit IDs  : " + debitIds);   // [TX-1, TX-3]
    }
}
```

### D. Switch Expression & Pattern Matching (Java 21)
```java
String statusLabel = switch (statusCode) {
    case 200, 201 -> "SUCCESS";
    case 400 -> "BAD_REQUEST";
    case 401, 403 -> "AUTH_ERROR";
    default -> "SERVER_ERROR";
};
```

### E. Virtual Threads (Java 21 / Project Loom)
Di Java lama, 1 request HTTP = 1 OS Thread (mahal memorinya, biasanya mentok ratusan thread). Di **Java 21**, hadir **Virtual Threads** yang super ringan seperti Goroutine di Golang! Di Spring Boot 3.2+, mengaktifkannya cukup **1 baris konfigurasi** di `application.yml`:

```yaml
spring:
  threads:
    virtual:
      enabled: true
```

## 4. Perbandingan Cepat untuk Developer Go / Node.js yang Pindah ke Java

| Konsep | Golang | Node.js / TypeScript | Java 21 + Spring Boot 3 |
|---|---|---|---|
| Package Manager | `go.mod` | `package.json` (`npm`) | `pom.xml` (**Maven**) / `build.gradle` (**Gradle**) |
| Struct / DTO | `type User struct` | `interface User` | `public record User(...)` |
| Error Handling | `val, err := fn()` | `try / catch` | `RuntimeException` + `@RestControllerAdvice` |
| Concurrency | Goroutines | Event Loop (`async/await`) | **Virtual Threads** (Java 21) |
| Format Build | Single binary | JS bundle | Executable **Fat JAR** (`app.jar`) |

## 5. Referensi Dokumentasi Resmi

- [Adoptium (Eclipse Temurin) - OpenJDK 21 LTS Download](https://adoptium.net/)
- [Oracle Dev.java - Official Modern Java Tutorials](https://dev.java/learn/)
- [Spring Boot Official Documentation](https://docs.spring.io/spring-boot/index.html)

---

## Tantangan Mini

### Tantangan 1: Refactor Class Lawas ke Java `record` + Stream API
Diberikan list produk `List<Product>` dengan `record Product(String name, long price, boolean inStock) {}`. Tulis 1 ekspresi Stream API untuk mengambil daftar **nama produk** (`List<String>`) yang sedang `inStock == true` dan harganya di bawah `100_000`.

<details>
<summary>Lihat solusi</summary>

```java
List<String> affordableNames = products.stream()
    .filter(Product::inStock)
    .filter(p -> p.price() < 100_000)
    .map(Product::name)
    .toList();
```

</details>

### Tantangan 2: Kapan Memakai `orElse()` vs `orElseGet()` di `Optional`?
Perhatikan dua baris berikut:
1. `userRepo.findById(id).orElse(createDefaultUser())`
2. `userRepo.findById(id).orElseGet(() -> createDefaultUser())`

Apa bedanya jika `findById(id)` **berhasil menemukan user**? (Pertanyaan interview favorit loker Java!)

<details>
<summary>Lihat solusi</summary>

Pada `orElse(createDefaultUser())`, method `createDefaultUser()` **TETAP dieksekusi** bahkan saat `Optional` ada isinya (eager evaluation), yang berbahaya jika method itu melakukan query DB atau operasi berat! Sedangkan pada `orElseGet(() -> createDefaultUser())`, lambda hanya dijalankan secara **lazy** ketika `Optional` benar-benar kosong.

</details>

---

**Lanjut ke bagian berikutnya:** [Bagian 2 - Setup Spring Boot 3 (Maven), Konsep IoC & Constructor Dependency Injection, & REST API + Validasi](/blog/springboot-dasar-02-setup-ioc-di-rest-api)
