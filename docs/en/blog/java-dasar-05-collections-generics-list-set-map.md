---
title: "Java Collections Framework & Generics (<T>): List, Set, Map, equals(), & hashCode()"
---

# Java Collections Framework & Generics (`<T>`): `List`, `Set`, `Map`, `equals()`, & `hashCode()`

In Part 2, we saw that Java **Arrays** (`int[]`) have a fixed size once created. In real backends and Spring Boot, 99% of collections use the **Java Collections Framework** (`List`, `Set`, `Map`) powered by **Generics (`<T>`)**!

## 1. Quick Map of the 3 Core Collections

| Interface | Core Properties | Popular Implementations | Common Uses |
|---|---|---|---|
| **`List<E>`** | Ordered (by index), **allows duplicates** | `ArrayList`, `List.of(...)` | Task lists, DB query results, JSON arrays |
| **`Set<E>`** | **Unique elements only**, fast `O(1)` `.contains()` | `HashSet`, `LinkedHashSet` | User roles (`ADMIN`, `MEMBER`), unique tags |
| **`Map<K, V>`** | **Key -> Value** pairs, `O(1)` lookup | `HashMap`, `ConcurrentHashMap` | Local caches, JSON payloads, ID indexes |

## 2. Hands-On Modern `List`, `Set`, & `Map`

```java
import java.util.*;

public class CollectionsDemo {
    public static void main(String[] args) {
        // 1. List: dynamically resizable
        List<String> tasks = new ArrayList<>();
        tasks.add("Learn Generics");
        tasks.add("Learn Spring Boot");
        tasks.add("Learn Generics"); // duplicates allowed in List
        System.out.println("List size: " + tasks.size()); // 3

        // Modern immutable List (Java 9+): cannot .add() / .remove()
        List<String> fixedRoles = List.of("USER", "ADMIN");

        // 2. Set: automatically deduplicates!
        Set<String> uniqueTags = new HashSet<>(tasks);
        System.out.println("Unique Set: " + uniqueTags); // only 2 unique items

        // 3. Map: key -> value
        Map<String, Integer> stock = new HashMap<>();
        stock.put("Keyboard", 12);
        stock.put("Mouse", 30);

        // Safe lookup with default fallback (avoid null!)
        int headsetQty = stock.getOrDefault("Headset", 0);
        System.out.println("Headset stock: " + headsetQty); // 0

        // Most efficient Map iteration via entrySet()
        for (Map.Entry<String, Integer> entry : stock.entrySet()) {
            System.out.println(entry.getKey() + " -> " + entry.getValue());
        }
    }
}
```

> **Concurrency Warning (`HashMap` vs `ConcurrentHashMap`):**
> `HashMap` is **NOT thread-safe**! Whenever multiple HTTP requests in Spring Boot read/write a shared map concurrently (such as an in-memory cache or rate limiter), **always use `ConcurrentHashMap`**!

## 3. Understanding Generics (`<T>`)

Ever seen `JpaRepository<TaskEntity, Long>` or `ResponseEntity<TaskResponse>` in Spring Boot? That is **Generics**!

Generics let you write **one reusable class or method for any type with compile-time type safety** (no unsafe manual casts or `ClassCastException`).

Real-world example: a uniform Spring Boot API response wrapper:

```java
public record ApiResponse<T>(boolean success, String message, T data) {
    public static <T> ApiResponse<T> ok(T data) {
        return new ApiResponse<>(true, "OK", data);
    }
}

// 100% compile-time type-safe usage:
ApiResponse<String> r1 = ApiResponse.ok("Hello");
ApiResponse<List<Integer>> r2 = ApiResponse.ok(List.of(1, 2, 3));
```

> **Generics Rule:** Java Generics accept **Reference types (Wrapper Classes)** only, NOT primitives! Write `List<Long>` and `List<Integer>`, not `List<long>` or `List<int>`. Java converts automatically between `int` and `Integer` (*autoboxing*).

## 4. The `equals()` & `hashCode()` Contract (Classic Interview Question!)

How do `HashMap` and `HashSet` achieve `O(1)` lookup?
1. Java calls **`hashCode()`** on the key to locate its internal bucket in the hash table.
2. Inside that bucket, Java calls **`equals()`** to confirm an exact match.

**Golden Contract:**
> Whenever `a.equals(b) == true`, **`a.hashCode()` MUST equal `b.hashCode()`**!

If you override `equals()` without overriding `hashCode()`, logically equal keys will land in different buckets and **vanish inside `HashSet` or `HashMap`**!

```java
import java.util.Objects;

public class UserKey {
    private final String tenantId;
    private final String email;

    public UserKey(String tenantId, String email) {
        this.tenantId = tenantId;
        this.email = email;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof UserKey other)) return false;
        return Objects.equals(tenantId, other.tenantId)
            && Objects.equals(email, other.email);
    }

    @Override
    public int hashCode() {
        return Objects.hash(tenantId, email);
    }
}
```

*(Bonus: Java **`record`** types auto-generate a rock-solid `equals()` and `hashCode()` for you!)*

## 5. Official References

- [Oracle Dev.java - The Collections Framework](https://dev.java/learn/api/collections-framework/)
- [Oracle Dev.java - Generics](https://dev.java/learn/generics/)

---

## Mini Challenges

### Challenge 1: Word Frequency Counter with `HashMap`
Given `List<String> words = List.of("go", "java", "spring", "java", "helm", "java");`, write Java code using `HashMap<String, Integer>` (with `merge` or `getOrDefault`) to count how many times each word appears.

<details>
<summary>Show solution</summary>

```java
Map<String, Integer> freq = new HashMap<>();
for (String w : words) {
    freq.merge(w, 1, Integer::sum);
    // Or: freq.put(w, freq.getOrDefault(w, 0) + 1);
}
System.out.println(freq); // {spring=1, java=3, go=1, helm=1}
```

</details>

### Challenge 2: `List.of(...)` vs `new ArrayList<>(...)`
What happens when you run this snippet?
```java
List<String> items = List.of("A", "B");
items.add("C");
```

<details>
<summary>Show solution</summary>

Java throws **`UnsupportedOperationException`** at runtime! `List.of(...)` (as well as `Set.of(...)` and `Map.of(...)`) creates an **unmodifiable / immutable** collection. If you need a mutable list, wrap it with `new ArrayList<>(List.of("A", "B"))`.

</details>

---

**Previous part:** [Part 4 - Advanced OOP: Inheritance, Polymorphism, `interface`, `enum`, & `record`](/en/blog/java-dasar-04-inheritance-polymorphism-interface-record) | **Next part:** [Part 6 - Exception Handling, Checked vs Unchecked `RuntimeException`, `Optional<T>`, & `try-with-resources`](/en/blog/java-dasar-06-exception-handling-optional-file-io)
