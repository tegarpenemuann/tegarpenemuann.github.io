---
title: "Exception Handling, Checked vs Unchecked RuntimeException, Optional<T>, & try-with-resources"
---

# Exception Handling, Checked vs Unchecked `RuntimeException`, `Optional<T>`, & `try-with-resources`

If you come from Go (`val, err := fn()`), Java's **Exception** model feels different at first. Understanding **Checked vs Unchecked Exceptions** and **`Optional<T>`** is essential before Spring Boot 3, because `@Transactional` rollback rules and `@RestControllerAdvice` global handlers depend directly on them!

## 1. Java's Exception Hierarchy (Classic Interview Topic!)

```mermaid
flowchart TD
    T["Throwable"] --> ERR["Error (OutOfMemoryError, StackOverflowError - NEVER catch!)"]
    T --> EXC["Exception"]
    EXC --> CHK["Checked Exception (IOException, SQLException - Compiler enforces handling)"]
    EXC --> RT["Unchecked / RuntimeException (NullPointerException, IllegalArgumentException, Custom App Errors)"]
```

| Category | Examples | Compiler Requires `try-catch` / `throws`? | Default `@Transactional` Rollback in Spring? |
|---|---|---|---|
| **Checked Exception** | `IOException`, `SQLException` | **YES** (checked at compile time) | **NO** (unless `rollbackFor` is set) |
| **Unchecked (`RuntimeException`)** | `IllegalArgumentException`, `ResourceNotFoundException` | **No** (handled centrally in global handler!) | **YES (Automatic Rollback!)** |

> **Spring Boot 3 Best Practice:** Always make custom domain exceptions (`ResourceNotFoundException`, `InsufficientBalanceException`, `DuplicateEmailException`) **`extends RuntimeException`**! Then catch them centrally in `@RestControllerAdvice` so your Service layer stays clean.

## 2. Custom Exceptions & `try-catch-finally`

```java
public class InsufficientBalanceException extends RuntimeException {
    private final long currentBalance;

    public InsufficientBalanceException(long currentBalance, long requested) {
        super("Insufficient balance: have " + currentBalance + ", need " + requested);
        this.currentBalance = currentBalance;
    }

    public long getCurrentBalance() {
        return currentBalance;
    }
}
```

Example `try-catch-finally`:

```java
public class ExceptionDemo {
    static void withdraw(long balance, long amount) {
        if (amount > balance) {
            throw new InsufficientBalanceException(balance, amount);
        }
        System.out.println("Withdrawal succeeded!");
    }

    public static void main(String[] args) {
        try {
            withdraw(50_000, 100_000);
        } catch (InsufficientBalanceException ex) {
            System.out.println("Failed: " + ex.getMessage());
        } finally {
            // `finally` ALWAYS executes whether try succeeded or threw!
            System.out.println("Finished processing request.");
        }
    }
}
```

> **Anti-Pattern to Avoid:** Never write an empty `catch (Exception e) {}` (*swallowing exceptions*)! Always log it or wrap and rethrow (`throw new AppException("...", e)`).

## 3. `try-with-resources`: Automatic Cleanup (Zero Resource Leaks!)

Any object implementing `AutoCloseable` (`BufferedReader`, `InputStream`, JDBC `Connection`, `Scanner`) **must be closed**. Always use **`try-with-resources`** so Java calls `.close()` automatically even when an exception occurs!

```java
import java.io.BufferedReader;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

public class FileReadDemo {
    public static void main(String[] args) {
        Path path = Path.of("notes.txt");

        // `reader` is automatically closed when exiting the try block!
        try (BufferedReader reader = Files.newBufferedReader(path)) {
            String line;
            while ((line = reader.readLine()) != null) {
                System.out.println(line);
            }
        } catch (IOException ex) {
            System.err.println("Failed to read file: " + ex.getMessage());
        }
    }
}
```

## 4. Using `Optional<T>` Cleanly (Preventing `NullPointerException`)

In modern Java & Spring Data JPA, return **`Optional<T>`** from lookup methods instead of `null`, and chain `.map()`, `.orElse()`, `.orElseGet()`, or `.orElseThrow()` (avoid calling `.get()` blindly!):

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
        // 1. Safe transformation with map + fallback
        String email = findById("u1")
            .map(User::email)
            .map(String::toUpperCase)
            .orElse("NO-EMAIL");
        System.out.println(email); // ALYA@EXAMPLE.COM

        // 2. Most popular Spring Service Layer pattern:
        User user = findById("u99")
            .orElseThrow(() -> new IllegalArgumentException("User u99 not found"));
    }
}
```

## 5. Official References

- [Oracle Dev.java - Exceptions](https://dev.java/learn/exceptions/)
- [Oracle Dev.java - Handling Null with Optional](https://dev.java/learn/api/streams/optionals/)

---

## Mini Challenges

### Challenge 1: Refactor Null Checks to `Optional<T>`
Rewrite this null-check chain cleanly with `Optional`:
```java
User user = findUserOrNull(id);
if (user != null && user.name() != null) {
    return user.name().trim();
}
return "Anonymous";
```

<details>
<summary>Show solution</summary>

```java
return Optional.ofNullable(findUserOrNull(id))
    .map(User::name)
    .map(String::trim)
    .orElse("Anonymous");
```

</details>

### Challenge 2: `extends RuntimeException` vs `extends Exception` in Spring Boot
You are building a Spring Boot REST API and need a `DuplicateEmailException` thrown by `UserService.register()` and mapped to HTTP `409 Conflict` by `@RestControllerAdvice`. Should it extend `RuntimeException` or `Exception`? Give 2 reasons.

<details>
<summary>Show solution</summary>

Extend **`RuntimeException` (Unchecked)**:
1. **`@Transactional` automatically rolls back** on `RuntimeException`, preventing partial database commits.
2. You do not pollute every Service and Controller method signature with `throws DuplicateEmailException`; the exception bubbles straight up to `@RestControllerAdvice`.

</details>

---

**Previous part:** [Part 5 - Collections Framework & Generics (`<T>`)](/en/blog/java-dasar-05-collections-generics-list-set-map) | **Next part:** [Part 7 - Functional Java: Lambdas, Stream API (`filter`, `map`, `groupingBy`), & Modern Date/Time (`java.time`)](/en/blog/java-dasar-07-lambda-stream-api-date-time)
