---
title: "Introduction to Java 21 from Scratch: JVM/JDK/JRE, Your First Program, Variables, & Data Types"
---

# Introduction to Java 21 from Scratch: JVM/JDK/JRE, Your First Program, Variables, & Data Types

Before jumping into a major framework like **Spring Boot 3**, building solid fundamentals in **Java 21 (LTS)** ensures you truly understand how your backend works instead of copy-pasting annotations blindly. This **8-part step-by-step series** is designed as a direct **bridge into our Spring Boot 3 series**.

## 1. Understanding JVM, JRE, and JDK (Classic Java Interview Question!)

Java's famous motto is *"Write Once, Run Anywhere"* (Windows, macOS, Linux). Three layers make that possible:

```mermaid
flowchart LR
    SRC["Hello.java (Source Code)"] -->|"javac (Compiler in JDK)"| BYTE["Hello.class (Bytecode)"]
    BYTE -->|"java (Executed on JVM)"| OS["Windows / Linux / macOS"]
```

| Component | Full Name | Role |
|---|---|---|
| **JVM** | Java Virtual Machine | Executes compiled **bytecode (`.class`)** on any OS and manages memory automatically (*Garbage Collector*). |
| **JRE** | Java Runtime Environment | **JVM + Java standard libraries** (enough to *run* Java apps in production Docker containers, no compiler). |
| **JDK** | Java Development Kit | **JRE + Compiler (`javac`) + Debugger + Dev Tools** (required on your dev machine to *write & compile* Java!). |

## 2. Step 1: Install JDK 21 LTS & Run Your First Program

1. Download **Eclipse Temurin JDK 21 (LTS)** free at [adoptium.net](https://adoptium.net/).
2. Verify installation in your terminal:

```bash
java -version
javac -version
```

3. Create a folder `learn-java` and a file named **`Main.java`** (note: the **filename MUST match the `public class` name**, case-sensitive!):

```java
public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, Java 21!");
        System.out.println("Ready for Spring Boot 3!");
    }
}
```

Run it directly in one command (Java 11+ compiles and runs single source files automatically!):

```bash
java Main.java
```

Or compile explicitly first, then run:

```bash
javac Main.java
java Main
```

## 3. Variables & 8 Primitive Types vs Reference Types (`String`)

Java is **statically typed**: every variable has a known type at compile time, catching whole categories of bugs before code runs.

### A. The 8 Primitive Types (Stored Directly on the Stack, Fast & Compact)

| Type | Example | Common Use |
|---|---|---|
| `int` | `42`, `-10` | Standard 32-bit integers (up to ~2.1 billion) |
| `long` | `150_000_000_000L` | Database IDs (`BIGSERIAL`), large balances, timestamps (note the `L` suffix!) |
| `double` | `3.14` | General 64-bit floating-point numbers |
| `boolean` | `true`, `false` | Flags (`isCompleted`, `isActive`) |
| `char` | `'A'` | Single character (single quotes `'...'`) |
| `byte`, `short`, `float` | `127`, `300`, `1.5f` | Binary I/O, compact buffers, graphics |

> **Banking & Fintech Warning:** Never store decimal money values in `double` or `float` because binary floating-point rounding breaks (`0.1 + 0.2 == 0.30000000000000004`)! Always use **`BigDecimal`** (or `long` minor units like cents/Rupiah).

### B. Reference Types: `String`, Wrapper Classes (`Long`, `Integer`), & `var`

Reference types (capitalized) point to objects on the **Heap** and may be `null`.

```java
import java.math.BigDecimal;

public class DataTypesDemo {
    public static void main(String[] args) {
        // Primitives
        long userId = 1001L;
        int age = 25;
        boolean verified = true;

        // Reference: String is IMMUTABLE
        String fullName = "Alya Pratama";
        String upper = fullName.toUpperCase();

        // Text Block (Java 15+): clean multi-line strings for JSON / SQL!
        String jsonSample = """
                {
                  "userId": 1001,
                  "name": "Alya Pratama"
                }
                """;

        // BigDecimal for exact money math (always pass a String to the constructor!)
        BigDecimal price = new BigDecimal("19999.50");

        // Local Variable Type Inference (var): still 100% strongly typed!
        var city = "Jakarta"; // Compiler infers String

        System.out.println("User #" + userId + ": " + upper + " (" + age + "), city=" + city);
        System.out.println("Verified: " + verified + ", Price: " + price);
        System.out.println(jsonSample);
    }
}
```

> **Classic Beginner Trap (`==` vs `.equals()` on `String`):**
> In Java, `==` on `String` compares **memory references**, NOT text content! Always compare string contents using **`.equals()`** (e.g., `"ADMIN".equals(role)`).

## 4. Reading Console Input with `Scanner`

```java
import java.util.Scanner;

public class InputDemo {
    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);

        System.out.print("Enter your name: ");
        String name = scanner.nextLine();

        System.out.print("Enter your age: ");
        int age = scanner.nextInt();

        System.out.println("Hello " + name + ", you are " + age + " years old.");
        scanner.close();
    }
}
```

## 5. Official References

- [Adoptium (Eclipse Temurin) - OpenJDK 21 Download](https://adoptium.net/)
- [Oracle Dev.java - Getting Started with Java](https://dev.java/learn/getting-started/)
- [Oracle Dev.java - Variables and Primitive Data Types](https://dev.java/learn/language-basics/variables/)

---

## Mini Challenges

### Challenge 1: The `String` Equality Trap
Predict the output of both lines and explain why they differ:
```java
String a = new String("java");
String b = new String("java");
System.out.println(a == b);
System.out.println(a.equals(b));
```

<details>
<summary>Show solution</summary>

The output is **`false`** then **`true`**.
`new String("java")` allocates two distinct objects on the Heap, so `a == b` compares their memory addresses (`false`), whereas `a.equals(b)` compares the actual characters (`true`). Always use `.equals()` (or null-safe `Objects.equals(a, b)`) in production!

</details>

### Challenge 2: Exact Monetary Math with `BigDecimal`
Write a short Java snippet computing the total cost of 3 items priced at `"12500.50"` each using `BigDecimal` (not `double`).

<details>
<summary>Show solution</summary>

```java
import java.math.BigDecimal;

BigDecimal unitPrice = new BigDecimal("12500.50");
BigDecimal qty = new BigDecimal("3");
BigDecimal total = unitPrice.multiply(qty);
System.out.println("Total: " + total); // 37501.50
```

</details>

---

**Next part:** [Part 2 - Operators, Control Flow (`if`, Modern `switch`, Loops), Arrays, & Clean Methods](/en/blog/java-dasar-02-operator-control-flow-method)
