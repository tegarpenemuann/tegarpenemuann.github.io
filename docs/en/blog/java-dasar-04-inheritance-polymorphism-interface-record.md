---
title: "Advanced OOP: Inheritance, Polymorphism, interface, enum, & Java record"
---

# Advanced OOP: Inheritance, Polymorphism, `interface`, `enum`, & Java `record`

Let's complete the remaining OOP pillars (**Inheritance, Polymorphism, Abstraction**) along with two special Java types you will use in almost every Spring Boot 3 codebase: **`enum`** (type-safe statuses/roles) and **`record`** (1-line immutable JSON DTOs!).

## 1. `interface` & Polymorphism (Why Spring Boot Apps Are So Testable!)

In real applications, you want **contracts** rather than hard-coded implementations. Today notifications go via **Email**; tomorrow you add **WhatsApp** or **Push**.

With an **`interface`**, you define the contract once:

```java
public interface Notifier {
    void send(String recipient, String message);
}

public class EmailNotifier implements Notifier {
    @Override
    public void send(String recipient, String message) {
        System.out.println("[EMAIL] to " + recipient + ": " + message);
    }
}

public class WhatsAppNotifier implements Notifier {
    @Override
    public void send(String recipient, String message) {
        System.out.println("[WA] to " + recipient + ": " + message);
    }
}
```

Now look at **Polymorphism** in `OrderService`: it depends ONLY on the `Notifier` interface (not a concrete `EmailNotifier`). Production injects `WhatsAppNotifier`; unit tests inject a mock or `FakeNotifier`!

```java
public class OrderService {
    private final Notifier notifier;

    public OrderService(Notifier notifier) {
        this.notifier = notifier;
    }

    public void completeOrder(String userContact, String orderId) {
        System.out.println("Order " + orderId + " completed!");
        notifier.send(userContact, "Order " + orderId + " has been paid.");
    }
}
```

## 2. `abstract class` vs `interface` (Must-Know Java Interview Question!)

| Aspect | `interface` | `abstract class` |
|---|---|---|
| Keyword | `implements` | `extends` |
| Multiple inheritance | A class can `implements` **many interfaces** | Can `extends` **only 1 class** |
| Instance state | No instance fields (constants only) | Can hold `private`/`protected` fields & constructors |
| Best used for | Defining **contracts / capabilities** (*"can-do"*): `Notifier`, `PaymentGateway`, `TaskRepository` | Sharing **base code & state** within a family (*"is-a"*): `BaseEntity` |

> **Modern Design Rule:** *"Favor Composition & Interfaces over Inheritance."* Prefer injecting dependencies through small interfaces instead of building deep `extends` hierarchies!

## 3. Inheritance (`extends`) & `@Override`

```java
public abstract class BaseEntity {
    protected final Long id;

    protected BaseEntity(Long id) {
        this.id = id;
    }

    public Long getId() {
        return id;
    }
}

public class Product extends BaseEntity {
    private final String name;

    public Product(Long id, String name) {
        super(id); // Calls the parent class (BaseEntity) constructor
        this.name = name;
    }

    public String getName() {
        return name;
    }
}
```

Always annotate overridden methods with **`@Override`** so the compiler immediately catches typos in method signatures!

## 4. `enum`: Type-Safe Constants with Behavior

Never represent order statuses as raw `String`s (`"PAID"`, `"paid"`, `"Paid "` cause subtle bugs!). Use an **`enum`** (Java enums can even hold fields and methods!):

```java
public enum OrderStatus {
    PENDING(false),
    PAID(false),
    SHIPPED(false),
    COMPLETED(true),
    CANCELLED(true);

    private final boolean terminal;

    OrderStatus(boolean terminal) {
        this.terminal = terminal;
    }

    public boolean isTerminal() {
        return terminal;
    }
}
```

Pair `enum` with a modern `switch` expression and the Java compiler enforces exhaustiveness:

```java
OrderStatus status = OrderStatus.PAID;
String label = switch (status) {
    case PENDING -> "Awaiting Payment";
    case PAID -> "Paid";
    case SHIPPED -> "In Transit";
    case COMPLETED -> "Completed";
    case CANCELLED -> "Cancelled";
};
```

## 5. Java `record` (Java 17/21): One-Line Immutable Data Carriers

For data-holder types (Request DTOs, Response DTOs, Kafka Events), modern Java gives you **`record`**:

```java
public record OrderReceipt(String orderId, long amount, OrderStatus status) {
    // Optional compact constructor for validation!
    public OrderReceipt {
        if (amount < 0) {
            throw new IllegalArgumentException("Amount cannot be negative");
        }
    }
}
```

In one declaration, Java generates:
- `private final` fields for every component
- A canonical constructor
- Accessors (`receipt.orderId()`, `receipt.amount()`, `receipt.status()`)
- Full `equals()`, `hashCode()`, and `toString()`!

## 6. Official References

- [Oracle Dev.java - Inheritance & Polymorphism](https://dev.java/learn/inheritance/)
- [Oracle Dev.java - Interfaces](https://dev.java/learn/interfaces/)
- [Oracle Dev.java - Using Record to Model Immutable Data](https://dev.java/learn/records/)

---

## Mini Challenges

### Challenge 1: `PaymentMethod` Polymorphism
Create a `PaymentMethod` interface with `String pay(long amount)`, plus two implementations: `QrisPayment` and `BankTransferPayment`. Loop through a `PaymentMethod[]` array calling `pay(50_000)` on both.

<details>
<summary>Show solution</summary>

```java
public interface PaymentMethod {
    String pay(long amount);
}

public class QrisPayment implements PaymentMethod {
    @Override
    public String pay(long amount) {
        return "Paid " + amount + " via QRIS";
    }
}

public class BankTransferPayment implements PaymentMethod {
    @Override
    public String pay(long amount) {
        return "Paid " + amount + " via Bank Transfer";
    }
}

PaymentMethod[] methods = { new QrisPayment(), new BankTransferPayment() };
for (PaymentMethod m : methods) {
    System.out.println(m.pay(50_000));
}
```

</details>

### Challenge 2: When to Use `record` vs Regular `class` in Spring Boot
Why do we use **`record`** for Spring Boot DTOs (`CreateTaskRequest`, `TaskResponse`) while keeping regular **`class`** definitions for JPA `@Entity` classes?

<details>
<summary>Show solution</summary>

A `record` is `final` and **immutable** (no no-arg constructor and no mutable fields), which is perfect for JSON DTOs and Kafka events. Hibernate/JPA `@Entity` classes, on the other hand, require a non-final class with a no-arg constructor (`protected TaskEntity() {}`) so Hibernate can build lazy-loading proxies and perform dirty checking when fields mutate.

</details>

---

**Previous part:** [Part 3 - OOP Foundations: Classes, Objects, Constructors, & Encapsulation](/en/blog/java-dasar-03-oop-class-object-encapsulation-constructor) | **Next part:** [Part 5 - Java Collections Framework & Generics (`<T>`): `List`, `Set`, `Map`, `equals()`, & `hashCode()`](/en/blog/java-dasar-05-collections-generics-list-set-map)
