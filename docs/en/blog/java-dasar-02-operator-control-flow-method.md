---
title: "Operators, Control Flow (if, Modern switch, Loops), Arrays, & Clean Methods"
---

# Operators, Control Flow (`if`, Modern `switch`, Loops), Arrays, & Clean Methods

Now that you know Java's variables and types, let's master program flow in **Java 21**: operators, `if-else` guard clauses, **modern `switch` expressions**, loops (`for`, enhanced `for-each`, `while`), **Arrays**, and writing clean, reusable **Methods**.

## 1. Arithmetic, Comparison, & Logical Operators

Java shares familiar C-style operators:

- **Arithmetic:** `+`, `-`, `*`, `/` (integer division truncates: `5 / 2 == 2`!), `%` (modulo)
- **Comparison:** `==`, `!=`, `<`, `<=`, `>`, `>=` (for primitives; use `.equals()` on Strings/objects)
- **Logical (Short-Circuit):** `&&` (AND), `||` (OR), `!` (NOT)

> **Integer Division Gotcha:** `int a = 5, b = 2; double res = a / b;` evaluates to **`2.0`**, not `2.5`! Cast at least one operand to `double`: `(double) a / b` -> `2.5`.

## 2. Branching: `if-else` & Modern `switch` Expressions (Java 14+)

### A. Clean Guard Clauses with `if`
```java
static String evaluateScore(int score) {
    if (score < 0 || score > 100) {
        return "INVALID";
    }
    if (score >= 85) {
        return "A";
    }
    if (score >= 70) {
        return "B";
    }
    return "C";
}
```

### B. Modern `switch` Expression (No Missing `break` Bugs!)
Legacy `switch` statements suffered from accidental fall-through when you forgot `break;`. Modern Java arrow `switch` expressions return a value directly with zero fall-through:

```java
String role = "MANAGER";

int dailyLimit = switch (role) {
    case "ADMIN", "DIRECTOR" -> 500_000_000;
    case "MANAGER" -> 100_000_000;
    case "STAFF" -> 10_000_000;
    default -> 0;
};

System.out.println("Daily limit: " + dailyLimit);
```

## 3. Loops (`for`, Enhanced `for-each`, & `while`)

```java
public class LoopDemo {
    public static void main(String[] args) {
        // 1. Classic for loop (when you need the index)
        for (int i = 1; i <= 5; i++) {
            System.out.println("Step #" + i);
        }

        // 2. Enhanced for-each loop (cleanest way to iterate arrays/Lists!)
        String[] skills = {"Java 21", "Spring Boot 3", "PostgreSQL", "Helm"};
        for (String skill : skills) {
            System.out.println("- " + skill);
        }

        // 3. while loop (when iteration count is dynamic)
        int retry = 0;
        while (retry < 3) {
            retry++;
            System.out.println("Reconnect attempt #" + retry);
        }
    }
}
```

## 4. Array Fundamentals

A Java **Array** holds a **fixed-size** sequence of elements sharing the same type:

```java
int[] scores = {80, 95, 70, 88};
System.out.println("Length: " + scores.length); // 4
System.out.println("First : " + scores[0]);     // 80

scores[2] = 75; // Mutate element at index 2
```

Accessing `scores[4]` throws `ArrayIndexOutOfBoundsException` immediately. (In Part 5 we will use dynamic `ArrayList<T>`, which powers almost all real-world Spring Boot collections.)

## 5. Methods, Parameters, Return Values, & Method Overloading

Methods are functions declared inside a `class`. Java supports **Method Overloading**: multiple methods sharing the same name with different parameter lists:

```java
public class Calculator {

    public static long applyDiscount(long price, int percent) {
        if (percent <= 0) return price;
        if (percent >= 100) return 0;
        return price - (price * percent / 100);
    }

    // Overload: default 10% discount when percent is omitted
    public static long applyDiscount(long price) {
        return applyDiscount(price, 10);
    }

    public static void printReceipt(String item, long finalPrice) {
        System.out.printf("Item: %-15s | Total: %,d%n", item, finalPrice);
    }

    public static void main(String[] args) {
        long p1 = applyDiscount(200_000, 25); // 150000
        long p2 = applyDiscount(200_000);     // 180000
        printReceipt("Keyboard", p1);
        printReceipt("Mouse", p2);
    }
}
```

## 6. Official References

- [Oracle Dev.java - Operators & Control Flow Statements](https://dev.java/learn/language-basics/controlling-flow/)
- [Oracle Dev.java - Switch Expressions](https://dev.java/learn/language-basics/switch-expression/)
- [Oracle Dev.java - Arrays](https://dev.java/learn/language-basics/arrays/)

---

## Mini Challenges

### Challenge 1: Clean FizzBuzz Method
Write `static String fizzBuzz(int n)` returning `"FizzBuzz"` if divisible by 3 and 5, `"Fizz"` if divisible by 3, `"Buzz"` if divisible by 5, or `String.valueOf(n)` otherwise.

<details>
<summary>Show solution</summary>

```java
public static String fizzBuzz(int n) {
    if (n % 15 == 0) return "FizzBuzz";
    if (n % 3 == 0) return "Fizz";
    if (n % 5 == 0) return "Buzz";
    return String.valueOf(n);
}
```

</details>

### Challenge 2: Find the Maximum Value in an Array
Write `static int findMax(int[] numbers)` returning the largest integer in `numbers` (assume at least 1 element).

<details>
<summary>Show solution</summary>

```java
public static int findMax(int[] numbers) {
    int max = numbers[0];
    for (int n : numbers) {
        if (n > max) {
            max = n;
        }
    }
    return max;
}
```

</details>

---

**Previous part:** [Part 1 - Introduction to Java 21, JVM/JDK/JRE, & Data Types](/en/blog/java-dasar-01-pengenalan-jdk21-variabel-tipe-data) | **Next part:** [Part 3 - OOP Foundations: Classes, Objects, Constructors, Encapsulation, `static`, & `final`](/en/blog/java-dasar-03-oop-class-object-encapsulation-constructor)
