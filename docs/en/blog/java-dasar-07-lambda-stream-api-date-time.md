---
title: "Functional Java: Lambdas, Stream API (filter, map, groupingBy), & Modern Date/Time (java.time)"
---

# Functional Java: Lambdas, Stream API (`filter`, `map`, `groupingBy`), & Modern Date/Time (`java.time`)

Open any modern **Spring Boot 3** project and you will see arrow syntax `->` everywhere: **Spring Security 6 Lambda DSL** (`http.cors(cors -> ...)`), mapping `List<Entity>` into `List<Dto>`, aggregating reports with the **Stream API**, and handling UTC timestamps cleanly with **`java.time`**.

## 1. Lambda Expressions & Functional Interfaces

A **Functional Interface** is an `interface` with exactly **1 abstract method** (usually marked `@FunctionalInterface`). Any Functional Interface can be implemented concisely using a **Lambda Expression (`(param) -> body`)**!

The 4 built-in `java.util.function` interfaces you will see every day:

| Interface | Signature | Short Mental Model | Example Lambda |
|---|---|---|---|
| **`Predicate<T>`** | `boolean test(T t)` | Filter condition (`filter`) | `t -> t.amount() > 10_000` |
| **`Function<T, R>`** | `R apply(T t)` | Transform (`map`) | `u -> u.getEmail()` or `User::getEmail` |
| **`Consumer<T>`** | `void accept(T t)` | Side effect (`forEach`) | `s -> System.out.println(s)` |
| **`Supplier<T>`** | `T get()` | Lazy value creator (`orElseGet`) | `() -> new NotFoundException(...)` |

## 2. Mastering the Stream API Step-by-Step

A **Stream** does not mutate the original `List`; it is a **declarative data pipeline** with 3 stages:
1. **Source:** `list.stream()`
2. **Intermediate Operations (Lazy):** `.filter(...)`, `.map(...)`, `.sorted(...)`, `.distinct()`, `.limit(...)`
3. **Terminal Operation (Triggers Execution):** `.toList()`, `.sum()`, `.count()`, `.findFirst()`, `.collect(...)`

```java
import java.util.*;
import java.util.stream.Collectors;

public class StreamMastery {
    record Order(String id, String customer, String status, long total) {}

    public static void main(String[] args) {
        List<Order> orders = List.of(
            new Order("ORD-1", "Alya", "PAID", 150_000),
            new Order("ORD-2", "Budi", "CANCELLED", 80_000),
            new Order("ORD-3", "Alya", "PAID", 250_000),
            new Order("ORD-4", "Citra", "PAID", 120_000)
        );

        // 1. Filter + Sort (highest first) + Map to IDs
        List<String> topPaidIds = orders.stream()
            .filter(o -> "PAID".equals(o.status()))
            .sorted(Comparator.comparingLong(Order::total).reversed())
            .map(Order::id)
            .toList();
        System.out.println("Top Paid IDs: " + topPaidIds); // [ORD-3, ORD-1, ORD-4]

        // 2. Sum total PAID revenue
        long revenue = orders.stream()
            .filter(o -> "PAID".equals(o.status()))
            .mapToLong(Order::total)
            .sum();
        System.out.println("Total Revenue: " + revenue); // 520000

        // 3. Grouping: total PAID spend per customer (classic live-coding question!)
        Map<String, Long> totalByCustomer = orders.stream()
            .filter(o -> "PAID".equals(o.status()))
            .collect(Collectors.groupingBy(
                Order::customer,
                Collectors.summingLong(Order::total)
            ));
        System.out.println("Per Customer : " + totalByCustomer); // {Alya=400000, Citra=120000}

        // 4. Fast checks with anyMatch / allMatch
        boolean hasBigOrder = orders.stream().anyMatch(o -> o.total() >= 200_000);
        System.out.println("Any order >= 200k? " + hasBigOrder); // true
    }
}
```

## 3. Modern Date & Time API (`java.time`): Leave `java.util.Date` Behind!

Legacy `java.util.Date` and `SimpleDateFormat` are mutable and **NOT thread-safe**. Always use **`java.time`**, which is 100% immutable and thread-safe:

| `java.time` Type | Best Used For | PostgreSQL / JSON Equivalent |
|---|---|---|
| **`Instant`** | Global UTC timestamps (`createdAt`, `updatedAt`, JWT `exp`) | `2026-12-12T03:00:00Z` (`TIMESTAMPTZ`) |
| **`LocalDate`** | Calendar dates with no time/timezone (birthdays, due dates) | `2026-12-12` (`DATE`) |
| **`ZonedDateTime`** | Full date-time + timezone (displaying WIB `Asia/Jakarta`) | `2026-12-12T10:00:00+07:00[Asia/Jakarta]` |
| **`Duration`** | Time intervals (Redis TTL, Cookie `MaxAge`, HTTP timeouts) | `Duration.ofMinutes(15)` |

```java
import java.time.*;
import java.time.format.DateTimeFormatter;

public class DateTimeDemo {
    public static void main(String[] args) {
        // Always store backend timestamps in UTC Instant!
        Instant nowUtc = Instant.now();

        // Convert to a local timezone only for user-facing formatting
        ZonedDateTime wib = nowUtc.atZone(ZoneId.of("Asia/Jakarta"));
        String formatted = wib.format(DateTimeFormatter.ofPattern("dd MMM yyyy HH:mm z"));

        // Safe immutable date arithmetic (returns a new LocalDate)
        LocalDate dueDate = LocalDate.now().plusDays(7);

        System.out.println("UTC      : " + nowUtc);
        System.out.println("WIB      : " + formatted);
        System.out.println("Due Date : " + dueDate);
    }
}
```

## 4. Official References

- [Oracle Dev.java - Lambda Expressions](https://dev.java/learn/lambdas/)
- [Oracle Dev.java - The Stream API](https://dev.java/learn/api/streams/)
- [Oracle Java 21 `java.time` Package Javadoc](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/time/package-summary.html)

---

## Mini Challenges

### Challenge 1: Flattening Nested Lists with `flatMap`
Given `List<List<String>> squads = List.of(List.of("Alya", "Budi"), List.of("Citra", "Alya"));`, use `flatMap` + `distinct` + `sorted` to produce a sorted unique `List<String>` (`[Alya, Budi, Citra]`).

<details>
<summary>Show solution</summary>

```java
List<String> uniqueMembers = squads.stream()
    .flatMap(List::stream)
    .distinct()
    .sorted()
    .toList();
```

</details>

### Challenge 2: Why Store `Instant` (UTC) Instead of `LocalDateTime`?
A banking app runs servers in both Singapore (UTC+8) and Jakarta (UTC+7). What breaks if transaction `createdAt` uses `LocalDateTime.now()` instead of `Instant.now()`?

<details>
<summary>Show solution</summary>

`LocalDateTime` **carries no timezone offset**. Servers running in different timezones record different clock numbers for the exact same moment in time, corrupting chronological sorting and financial audit trails! Storing **`Instant.now()`** (UTC) in PostgreSQL `TIMESTAMPTZ` columns guarantees one universal timeline across every server and region.

</details>

---

**Previous part:** [Part 6 - Exception Handling, `Optional<T>`, & `try-with-resources`](/en/blog/java-dasar-06-exception-handling-optional-file-io) | **Next part:** [Part 8 - Direct Bridge to Spring Boot 3: Annotations & Reflection, Maven (`pom.xml`), & Virtual Threads (Java 21)](/en/blog/java-dasar-08-annotations-maven-concurrency-menuju-spring)
