---
title: "Jembatan Langsung ke Spring Boot 3: Annotations & Reflection, Maven (pom.xml), & Virtual Threads (Java 21)"
---

# Jembatan Langsung ke Spring Boot 3: Annotations & Reflection, Maven (`pom.xml`), & Virtual Threads (Java 21)

Di bagian penutup seri **Belajar Java 21 dari Dasar** ini, kita akan membongkar 3 hal yang selama ini terasa seperti "sihir" bagi pemula saat pertama kali membuka proyek **Spring Boot 3**:
1. **Annotations (`@Service`, `@GetMapping`) & Reflection:** bagaimana Spring bisa membaca anotasi dan otomatis membuat objek tanpa kita panggil `new`!
2. **Maven (`pom.xml`):** cara kerja manajemen dependensi & build tool Java (padanan `package.json` / `go.mod`).
3. **Multithreading & Virtual Threads (Java 21):** dasar concurrency JVM yang langsung terhubung ke performa server Spring Boot!

## 1. Membongkar "Sihir" Spring Boot: Annotations & Reflection

Saat nanti kamu melihat `@RestController`, `@Service`, atau `@Transactional` di Spring Boot, ingat satu fakta sederhana: **Annotation hanyalah label metadata yang ditempel di class/method/field!**

Annotation tidak melakukan apa-apa sendiri sampai ada framework (seperti Spring) yang membacanya saat runtime menggunakan **Java Reflection API** (`clazz.isAnnotationPresent(...)`).

Mari kita buktikan sendiri dengan membuat **mini-framework 30 baris di Java murni** yang meniru cara kerja Spring `@Scheduled` / `@AutoRun`:

```java
import java.lang.annotation.*;
import java.lang.reflect.Method;

// 1. Definisikan Custom Annotation yang tetap terbaca saat RUNTIME
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.METHOD)
@interface AutoRun {
    String label() default "task";
}

// 2. Gunakan annotation di class bisnis biasa
class StartupJobs {
    @AutoRun(label = "cek-database")
    public void checkDb() {
        System.out.println("DB PostgreSQL terhubung!");
    }

    public void helperBiasa() {
        System.out.println("Ini tidak dipanggil otomatis.");
    }
}

// 3. Mini "Spring Runner": memindai method ber-annotation memakai Reflection!
public class MiniFrameworkDemo {
    public static void main(String[] args) throws Exception {
        StartupJobs bean = new StartupJobs();

        for (Method m : bean.getClass().getDeclaredMethods()) {
            if (m.isAnnotationPresent(AutoRun.class)) {
                AutoRun meta = m.getAnnotation(AutoRun.class);
                System.out.println("Menjalankan job [" + meta.label() + "]...");
                m.invoke(bean); // Memanggil method secara dinamis!
            }
        }
    }
}
```

Jalankan `java MiniFrameworkDemo.java` -> hanya `checkDb()` yang otomatis dieksekusi! Sekarang kamu paham 100% cara kerja `@RestController`, `@Service`, `@KafkaListener`, dan `@Test` di balik layar!

## 2. Mengenal Maven (`pom.xml`) & Maven Wrapper (`./mvnw`)

Di proyek Java nyata, kamu tidak mengunduh file `.jar` secara manual. Kita menggunakan **Maven** (file konfigurasi `pom.xml`, atau **Gradle** dengan `build.gradle`).

Struktur folder standar Maven yang dipakai di seluruh proyek Spring Boot:

```text
my-app/
├── pom.xml              # Daftar dependencies, versi Java, dan plugin build
├── mvnw / mvnw.cmd      # Maven Wrapper: tim tidak perlu install Maven manual!
└── src/
    ├── main/
    │   ├── java/        # Kode sumber aplikasi (.java)
    │   └── resources/   # Konfigurasi (application.yml) & migrasi SQL (db/migration/)
    └── test/
        └── java/        # Unit & Integration Tests (JUnit 5)
```

Setiap library di Maven diidentifikasi oleh **3 koordinat (GAV)**:
- **`groupId`**: organisasi pembuat (misal `org.springframework.boot`)
- **`artifactId`**: nama library (misal `spring-boot-starter-web`)
- **`version`**: versi library (di Spring Boot, mayoritas versi otomatis diatur oleh `spring-boot-starter-parent`!)

**4 Perintah Maven Wajib Hafal:**
- `./mvnw clean compile`: bersihkan `target/` lalu compile kode
- `./mvnw test`: jalankan semua unit & integration test JUnit 5
- `./mvnw package`: kemas aplikasi menjadi executable `.jar` di folder `target/`
- `./mvnw spring-boot:run`: jalankan server Spring Boot langsung dari terminal

## 3. Dasar Multithreading & Virtual Threads (Java 21)

Aplikasi backend melayani ratusan hingga ribuan HTTP request secara bersamaan (*concurrent*). Di Java 21, kamu bisa menjalankan tugas paralel dengan **`ExecutorService` + Virtual Threads (`Executors.newVirtualThreadPerTaskExecutor()`)**:

```java
import java.util.concurrent.*;

public class VirtualThreadDemo {
    public static void main(String[] args) throws Exception {
        // Java 21: membuat 1.000 tugas concurrent super ringan memakai Virtual Threads!
        try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
            Future<String> profileFuture = executor.submit(() -> {
                Thread.sleep(200); // Simulasi query DB
                return "Profil Alya";
            });

            Future<Integer> notifFuture = executor.submit(() -> {
                Thread.sleep(200); // Simulasi call API notifikasi
                return 5;
            });

            // Berjalan paralel (~200ms total, bukan 400ms!)
            System.out.println(profileFuture.get() + " | Notifikasi baru: " + notifFuture.get());
        }
    }
}
```

Ingat juga aturan dasar **Thread Safety**:
- Jika beberapa thread memodifikasi variabel bersama (seperti counter), gunakan **`AtomicLong` / `AtomicInteger`** atau **`ConcurrentHashMap`** (bukan `int++` atau `HashMap` biasa yang rentan *race condition*!).
- Lebih baik lagi: buat DTO/data **immutable dengan `record`**, karena data yang tidak bisa diubah otomatis 100% thread-safe!

## 4. Peta Jembatan: Dari Java 21 Dasar ke Spring Boot 3

Semua yang baru saja kamu kuasai dari Part 1 sampai Part 8 langsung terpakai di seri **Spring Boot 3**:

| Yang Baru Kamu Kuasai di Seri Java Ini | Langsung Dipakai di Spring Boot 3 Untuk |
|---|---|
| `private final` + Constructor + `interface` | **IoC Container & Constructor Dependency Injection** |
| Java `record` + `enum` | **DTO Request/Response JSON & Kafka Events** |
| `List`, `Map`, `ConcurrentHashMap`, Generics `<T>` | **`JpaRepository<Entity, Long>`, `ResponseEntity<T>`** |
| `RuntimeException` + `Optional<T>` | **`@Transactional` Rollback, `findById().orElseThrow()`, `@RestControllerAdvice`** |
| Lambda, Stream API, `java.time.Instant` | **Spring Security 6 Lambda DSL, Entity->DTO Mapping, `TIMESTAMPTZ`** |
| Annotations + Reflection + Maven + Virtual Threads | **`@RestController`, `@Service`, `pom.xml`, & `spring.threads.virtual.enabled=true`** |

## 5. Referensi Dokumentasi Resmi

- [Oracle Dev.java - Annotations & Reflection](https://dev.java/learn/annotations/)
- [Apache Maven - Maven in 5 Minutes](https://maven.apache.org/guides/getting-started/maven-in-five-minutes.html)
- [Oracle Java 21 - Virtual Threads Official Guide](https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html)

---

## Tantangan Mini

### Tantangan 1: Kenapa `@Retention(RetentionPolicy.RUNTIME)` Wajib untuk Annotation Spring?
Java punya 3 jenis retention policy: `SOURCE` (seperti `@Override`, dibuang saat compile), `CLASS`, dan `RUNTIME`. Apa yang terjadi jika kamu lupa menulis `@Retention(RetentionPolicy.RUNTIME)` pada custom annotation `@AutoRun` di atas?

<details>
<summary>Lihat solusi</summary>

Default retention policy di Java adalah `RetentionPolicy.CLASS`, artinya annotation dicatat di file `.class` tetapi **TIDAK dimuat oleh JVM saat runtime**. Akibatnya, `m.isAnnotationPresent(AutoRun.class)` melalui Reflection akan selalu mengembalikan **`false`** dan method-mu tidak pernah terpanggil!

</details>

### Tantangan 2: Mengapa `counter++` Tidak Thread-Safe?
Jika 100 Virtual Thread masing-masing menjalankan `counter++` sebanyak 1.000 kali pada variabel `int counter = 0`, kenapa hasil akhirnya sering kurang dari `100.000`, dan bagaimana cara memperbaikinya?

<details>
<summary>Lihat solusi</summary>

Operasi `counter++` sebenarnya terdiri dari 3 langkah terpisah (baca nilai -> tambah 1 -> tulis balik), bukan 1 operasi atomik. Dua thread bisa membaca angka yang sama bersamaan sehingga salah satu kena timpa (*lost update / race condition*). Solusi paling bersih di Java: ganti dengan **`AtomicInteger`** atau **`AtomicLong`** lalu panggil `counter.incrementAndGet()`.

</details>

---

**Bagian sebelumnya:** [Bagian 7 - Lambda, Stream API, & Modern Date/Time (`java.time`)](/blog/java-dasar-07-lambda-stream-api-date-time)

**Fondasi Java 21 kamu sudah lengkap!** Saatnya langsung tancap gas ke seri lanjutannya: **[Belajar Java 21 & Spring Boot 3 dari Dasar sampai Siap Kerja (+ Helm & Kubernetes) - Bagian 1](/blog/springboot-dasar-01-peta-loker-java21-fondasi)**!
