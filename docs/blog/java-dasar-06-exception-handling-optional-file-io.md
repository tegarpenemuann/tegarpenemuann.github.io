---
title: "Exception Handling, Checked vs Unchecked RuntimeException, Optional<T>, & try-with-resources"
---

# Exception Handling, Checked vs Unchecked `RuntimeException`, `Optional<T>`, & `try-with-resources`

Kalau kamu sebelumnya terbiasa dengan Go (`val, err := fn()`), cara Java menangani error akan terasa berbeda karena Java memakai mekanisme **Exception**. Memahami bedanya **Checked vs Unchecked Exception** dan penggunaan **`Optional<T>`** sangat krusial, karena di Spring Boot 3 aturan rollback `@Transactional` dan `@RestControllerAdvice` bergantung penuh pada konsep ini!

## 1. Hierarki Exception di Java (Wajib Tahu di Interview!)

```mermaid
flowchart TD
    T["Throwable"] --> ERR["Error (OutOfMemoryError, StackOverflowError - JANGAN di-catch!)"]
    T --> EXC["Exception"]
    EXC --> CHK["Checked Exception (IOException, SQLException - WAJIB ditangani saat compile)"]
    EXC --> RT["Unchecked / RuntimeException (NullPointerException, IllegalArgumentException, Custom App Error)"]
```

| Jenis | Contoh | Wajib `try-catch` / `throws`? | Rollback default `@Transactional` di Spring? |
|---|---|---|---|
| **Checked Exception** | `IOException`, `SQLException` | **YA** (dicek compiler) | **TIDAK** (kecuali set `rollbackFor`) |
| **Unchecked (`RuntimeException`)** | `IllegalArgumentException`, `ResourceNotFoundException` | **Tidak wajib** (ditangani terpusat di global handler!) | **YA (Otomatis Rollback!)** |

> **Best Practice Spring Boot 3:** Semua custom exception bisnis (seperti `ResourceNotFoundException`, `InsufficientBalanceException`, `DuplicateEmailException`) **selalu `extends RuntimeException`**! Lalu tangkap semuanya di satu tempat (`@RestControllerAdvice`) agar kode Service tetap bersih tanpa `try-catch` bertumpuk.

## 2. Membuat Custom Exception & Menangkapnya dengan `try-catch-finally`

```java
public class InsufficientBalanceException extends RuntimeException {
    private final long currentBalance;

    public InsufficientBalanceException(long currentBalance, long requested) {
        super("Saldo tidak cukup: punya " + currentBalance + ", butuh " + requested);
        this.currentBalance = currentBalance;
    }

    public long getCurrentBalance() {
        return currentBalance;
    }
}
```

Contoh `try-catch-finally`:

```java
public class ExceptionDemo {
    static void withdraw(long balance, long amount) {
        if (amount > balance) {
            throw new InsufficientBalanceException(balance, amount);
        }
        System.out.println("Penarikan sukses!");
    }

    public static void main(String[] args) {
        try {
            withdraw(50_000, 100_000);
        } catch (InsufficientBalanceException ex) {
            System.out.println("Gagal: " + ex.getMessage());
        } finally {
            // Blok finally SELALU dieksekusi baik sukses maupun error!
            System.out.println("Selesai memproses permintaan.");
        }
    }
}
```

> **Anti-Pattern yang WAJIB Dihindari:** Jangan pernah menulis `catch (Exception e) {}` kosong (*swallowing exception*)! Minimal log error-nya atau bungkus lalu lempar ulang (`throw new AppException("...", e)`).

## 3. `try-with-resources`: Tutup File & Koneksi DB Otomatis (Anti Resource Leak!)

Setiap objek yang mengimplementasikan `AutoCloseable` (seperti `BufferedReader`, `InputStream`, JDBC `Connection`, `Scanner`) **WAJIB ditutup** agar tidak terjadi memory/file-descriptor leak. Gunakan **`try-with-resources`** agar Java otomatis memanggil `.close()` bahkan saat terjadi exception!

```java
import java.io.BufferedReader;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

public class FileReadDemo {
    public static void main(String[] args) {
        Path path = Path.of("catatan.txt");

        // `reader` otomatis ditutup begitu keluar dari blok try!
        try (BufferedReader reader = Files.newBufferedReader(path)) {
            String line;
            while ((line = reader.readLine()) != null) {
                System.out.println(line);
            }
        } catch (IOException ex) {
            System.err.println("Gagal membaca file: " + ex.getMessage());
        }
    }
}
```

## 4. Menggunakan `Optional<T>` dengan Elegan (Anti `NullPointerException`)

Di Java modern & Spring Data JPA, hindari mengembalikan `null` dari method pencarian. Kembalikan **`Optional<T>`** dan gunakan pipeline `.map()`, `.orElse()`, `.orElseGet()`, atau `.orElseThrow()` (hindari memanggil `.get()` langsung tanpa cek!):

```java
import java.util.Map;
import java.util.Optional;

public class OptionalPractice {
    record User(String id, String name, String email) {}

    static final Map<String, User> USERS = Map.of(
        "u1", new User("u1", "Alya", "alya@example.com")
    );

    static Optional<User> findById(String id) {
        return Optional.ofNullable(USERS.get(id));
    }

    public static void main(String[] args) {
        // 1. Transformasi aman dengan map + fallback orElse
        String email = findById("u1")
            .map(User::email)
            .map(String::toUpperCase)
            .orElse("NO-EMAIL");
        System.out.println(email); // ALYA@EXAMPLE.COM

        // 2. Pola paling populer di Spring Service Layer:
        User user = findById("u99")
            .orElseThrow(() -> new IllegalArgumentException("User u99 tidak ditemukan"));
    }
}
```

## 5. Referensi Dokumentasi Resmi

- [Oracle Dev.java - Exceptions](https://dev.java/learn/exceptions/)
- [Oracle Dev.java - Handling Null with Optional](https://dev.java/learn/api/streams/optionals/)

---

## Tantangan Mini

### Tantangan 1: Refactor `null` Check ke `Optional<T>`
Ubah kode berisiko `NullPointerException` berikut agar memakai `Optional`:
```java
User user = findUserOrNull(id);
if (user != null && user.name() != null) {
    return user.name().trim();
}
return "Anonymous";
```

<details>
<summary>Lihat solusi</summary>

```java
return Optional.ofNullable(findUserOrNull(id))
    .map(User::name)
    .map(String::trim)
    .orElse("Anonymous");
```

</details>

### Tantangan 2: Kapan Harus `extends RuntimeException` vs `extends Exception`?
Saat membangun REST API Spring Boot, kamu ingin membuat `DuplicateEmailException` yang dilempar dari `UserService.register()` lalu ditangani oleh `@RestControllerAdvice` untuk membalas HTTP `409 Conflict`. Pilih `extends RuntimeException` atau `extends Exception`? Jelaskan 2 alasannya!

<details>
<summary>Lihat solusi</summary>

Pilih **`extends RuntimeException` (Unchecked)**:
1. **`@Transactional` otomatis melakukan rollback** ketika `RuntimeException` dilempar, sehingga perubahan DB parsial tidak ikut ter-commit.
2. Kamu tidak perlu mencemari setiap signature method di Service dan Controller dengan `throws DuplicateEmailException`, karena exception tersebut akan langsung naik dan ditangkap rapi oleh `@RestControllerAdvice`.

</details>

---

**Bagian sebelumnya:** [Bagian 5 - Collections Framework & Generics (`<T>`)](/blog/java-dasar-05-collections-generics-list-set-map) | **Bagian berikutnya:** [Bagian 7 - Functional Java: Lambda, Stream API (`filter`, `map`, `groupingBy`), & Modern Date/Time (`java.time`)](/blog/java-dasar-07-lambda-stream-api-date-time)
