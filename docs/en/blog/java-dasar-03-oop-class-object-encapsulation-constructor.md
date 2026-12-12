---
title: "OOP Foundations: Classes, Objects, Constructors, Encapsulation, static, & final"
---

# OOP Foundations: Classes, Objects, Constructors, Encapsulation, `static`, & `final`

Java is an **Object-Oriented Programming (OOP)** language. Virtually every pattern in **Spring Boot 3** (`@RestController`, `@Service`, `@Entity`, Constructor Dependency Injection) builds directly on the OOP fundamentals covered in Parts 3 and 4!

## 1. Beginner Analogy: Class vs Object

- A **Class** is a **blueprint** (e.g., `BankAccount` defining that every account has an `owner`, `balance`, and behaviors `deposit()` / `withdraw()`).
- An **Object** is a **live instance** stamped out with `new BankAccount(...)` in memory (Alya's account with 1,000,000 and Budi's account with 500,000).

## 2. Encapsulation, Constructors, & `this`

**Encapsulation** hides internal fields with `private` and allows state mutations only through public methods that enforce business invariants.

If `balance` were `public`, any caller could set `account.balance = -999999;` bypassing validation! Encapsulation protects data integrity:

```java
public class BankAccount {
    // 1. Private fields (Encapsulation)
    private final String accountNumber; // final: cannot be reassigned after construction!
    private final String ownerName;
    private long balance;

    // 2. Constructor: invoked automatically on `new BankAccount(...)`
    public BankAccount(String accountNumber, String ownerName, long initialBalance) {
        if (initialBalance < 0) {
            throw new IllegalArgumentException("Initial balance cannot be negative");
        }
        this.accountNumber = accountNumber; // `this` refers to this object's field
        this.ownerName = ownerName;
        this.balance = initialBalance;
    }

    // 3. Public behavior enforcing business rules
    public void deposit(long amount) {
        if (amount <= 0) {
            throw new IllegalArgumentException("Deposit must be positive");
        }
        this.balance += amount;
    }

    public void withdraw(long amount) {
        if (amount <= 0) {
            throw new IllegalArgumentException("Withdrawal must be positive");
        }
        if (amount > this.balance) {
            throw new IllegalStateException("Insufficient balance");
        }
        this.balance -= amount;
    }

    // 4. Read-only getters
    public String getAccountNumber() { return accountNumber; }
    public String getOwnerName() { return ownerName; }
    public long getBalance() { return balance; }
}
```

Usage:

```java
public class Main {
    public static void main(String[] args) {
        BankAccount alya = new BankAccount("ACC-001", "Alya", 500_000);
        alya.deposit(250_000);
        alya.withdraw(100_000);

        System.out.println(alya.getOwnerName() + " balance: " + alya.getBalance()); // 650000
    }
}
```

## 3. Java's 4 Access Modifiers

| Modifier | Accessible From | Common Spring Boot Usage |
|---|---|---|
| `private` | Only inside the same class | Injected dependencies (`private final TaskRepo repo;`), internal helpers |
| *(default / package-private)* | Any class in the **same package** | Feature-internal classes & JUnit 5 test classes! |
| `protected` | Same package + subclasses (`extends`) | Hibernate JPA no-arg constructor `protected TaskEntity() {}`! |
| `public` | Anywhere in the project | `@RestController`, `@Service`, DTO `record`s, public APIs |

## 4. Understanding `static` and `final` (Frequent Interview Topic!)

### A. `static` (Belongs to the Class, Not an Instance)
- Instance methods require an object (`alya.getBalance()`).
- `static` fields/methods belong to the **Class itself**, shared across all instances, and invoked via the class name (`Math.max(10, 20)` or `CurrencyUtil.formatIdr(50000)`).

```java
public class CurrencyUtil {
    public static final String DEFAULT_CURRENCY = "IDR"; // Global constant!

    public static String formatIdr(long amount) {
        return String.format("Rp %,d", amount);
    }
}
```

### B. `final` (Cannot Be Changed/Overridden)
- On a **variable / field:** can be assigned **only once** (at declaration or in the constructor). That is why modern Spring Boot 3 uses `private final TaskService taskService;` for **Constructor Dependency Injection**!
- On a **method:** cannot be overridden by subclasses.
- On a **class:** cannot be extended (`extends`), e.g., `public final class String`.

## 5. Direct Preview Into Spring Boot 3

Notice how `private final` + Constructor wiring maps 1-to-1 to Spring Boot's **Dependency Injection**:

```java
// In plain Java, you wire dependencies manually:
TaskRepository repo = new TaskRepository();
TaskService service = new TaskService(repo); // <-- Constructor Injection!

// In Spring Boot 3, you write the EXACT SAME `private final` constructor,
// except Spring's IoC Container calls `new TaskService(repo)` for you automatically!
```

## 6. Official References

- [Oracle Dev.java - Classes and Objects](https://dev.java/learn/classes-objects/)
- [Oracle Dev.java - Controlling Access to Members of a Class](https://dev.java/learn/classes-objects/more-on-classes/#access-control)

---

## Mini Challenges

### Challenge 1: Encapsulated `Task` Class
Create a `Task` class with `private final Long id`, `private String title`, and `private boolean completed`. Add a constructor, `rename(String newTitle)` (reject `null` or blank), and `markCompleted()`.

<details>
<summary>Show solution</summary>

```java
public class Task {
    private final Long id;
    private String title;
    private boolean completed;

    public Task(Long id, String title) {
        if (title == null || title.isBlank()) {
            throw new IllegalArgumentException("Title cannot be blank");
        }
        this.id = id;
        this.title = title.trim();
        this.completed = false;
    }

    public void rename(String newTitle) {
        if (newTitle == null || newTitle.isBlank()) {
            throw new IllegalArgumentException("New title cannot be blank");
        }
        this.title = newTitle.trim();
    }

    public void markCompleted() {
        this.completed = true;
    }

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public boolean isCompleted() { return completed; }
}
```

</details>

### Challenge 2: `final` on Object References
If you declare `private final BankAccount acc = new BankAccount("001", "Alya", 1000);`, can you still call `acc.deposit(500);`? Explain why.

<details>
<summary>Show solution</summary>

**YES!** Putting `final` on a reference variable only prevents **reassigning `acc`** to point to a different object (`acc = new BankAccount(...)` fails to compile). The internal mutable fields inside that object (`balance`) can still change through its methods.

</details>

---

**Previous part:** [Part 2 - Operators, Control Flow, Arrays, & Methods](/en/blog/java-dasar-02-operator-control-flow-method) | **Next part:** [Part 4 - Advanced OOP: Inheritance, Polymorphism, `interface`, `enum`, & Java `record`](/en/blog/java-dasar-04-inheritance-polymorphism-interface-record)
