---
title: "OOP Fondasi: Class, Object, Constructor, Encapsulation, static, & final"
---

# OOP Fondasi: Class, Object, Constructor, Encapsulation, `static`, & `final`

Java adalah bahasa **Object-Oriented Programming (OOP)**. Hampir seluruh arsitektur **Spring Boot 3** (`@RestController`, `@Service`, `@Entity`, Constructor Dependency Injection) berdiri langsung di atas konsep OOP yang kita pelajari di Part 3 dan Part 4 ini!

## 1. Analogi Pemula: Class vs Object

- **Class** adalah **cetakan / blueprint** (misal: blueprint `BankAccount` yang mendefinisikan bahwa setiap rekening punya `owner`, `balance`, serta aksi `deposit()` dan `withdraw()`).
- **Object** adalah **wujud nyata** hasil cetakan `new BankAccount(...)` yang hidup di memori (misal: rekening milik Alya bersaldo Rp 1.000.000, dan rekening milik Budi bersaldo Rp 500.000).

## 2. Encapsulation, Constructor, & Kata Kunci `this`

**Encapsulation** berarti menyembunyikan data internal class memakai `private` dan hanya mengizinkan perubahan lewat method publik yang memvalidasi aturan bisnis.

Bayangkan kalau field `balance` dibuat `public`: kode lain bisa saja menulis `rekening.balance = -999999;` tanpa dicegah! Dengan Encapsulation, kita menjaga integritas data 100%:

```java
public class BankAccount {
    // 1. Fields bersifat private (Encapsulation)
    private final String accountNumber; // final: tidak bisa diganti setelah dibuat!
    private final String ownerName;
    private long balance;

    // 2. Constructor: dipanggil otomatis saat `new BankAccount(...)`
    public BankAccount(String accountNumber, String ownerName, long initialBalance) {
        if (initialBalance < 0) {
            throw new IllegalArgumentException("Saldo awal tidak boleh negatif");
        }
        this.accountNumber = accountNumber; // `this` menunjuk ke field milik objek ini
        this.ownerName = ownerName;
        this.balance = initialBalance;
    }

    // 3. Behavior / Method publik dengan validasi aturan bisnis
    public void deposit(long amount) {
        if (amount <= 0) {
            throw new IllegalArgumentException("Nominal setor harus positif");
        }
        this.balance += amount;
    }

    public void withdraw(long amount) {
        if (amount <= 0) {
            throw new IllegalArgumentException("Nominal tarik harus positif");
        }
        if (amount > this.balance) {
            throw new IllegalStateException("Saldo tidak mencukupi");
        }
        this.balance -= amount;
    }

    // 4. Getter (baca data dengan aman tanpa mengekspos setter sembarangan)
    public String getAccountNumber() { return accountNumber; }
    public String getOwnerName() { return ownerName; }
    public long getBalance() { return balance; }
}
```

Cara memakainya:

```java
public class Main {
    public static void main(String[] args) {
        BankAccount alya = new BankAccount("ACC-001", "Alya", 500_000);
        alya.deposit(250_000);
        alya.withdraw(100_000);

        System.out.println(alya.getOwnerName() + " saldo: Rp " + alya.getBalance()); // 650000
    }
}
```

## 3. Memahami 4 Access Modifiers di Java

| Modifier | Bisa Diakses Dari | Penggunaan Umum di Spring Boot |
|---|---|---|
| `private` | Hanya di dalam class itu sendiri | Field dependency (`private final TaskRepo repo;`), helper internal |
| *(default / package-private)* | Semua class dalam **package yang sama** | Class/method internal fitur (*package-by-feature*) & unit test JUnit 5! |
| `protected` | Package yang sama + subclass (`extends`) | Constructor default `protected TaskEntity() {}` untuk Hibernate JPA! |
| `public` | Dari mana saja di seluruh proyek | `@RestController`, `@Service`, DTO `record`, API publik |

## 4. Memahami `static` dan `final` (Sering Muncul di Interview!)

### A. `static` (Milik Class, Bukan Milik Objek)
- Field/method biasa butuh objek (`alya.getBalance()`).
- Field/method `static` menempel pada **Class itu sendiri**, dipakai bersama oleh semua objek, dan dipanggil langsung lewat nama class (`Math.max(10, 20)` atau `CurrencyUtil.formatIdr(50000)`).

```java
public class CurrencyUtil {
    public static final String DEFAULT_CURRENCY = "IDR"; // Konstanta global!

    public static String formatIdr(long amount) {
        return String.format("Rp %,d", amount);
    }
}
```

### B. `final` (Tidak Bisa Diubah Ulang)
- Pada **variabel / field:** nilai/referensinya hanya bisa diisi **1 kali** (saat deklarasi atau di constructor). Ini alasan di Spring Boot 3 kita menulis `private final TaskService taskService;` untuk **Constructor Dependency Injection**!
- Pada **method:** tidak bisa di-override oleh subclass.
- Pada **class:** tidak bisa diwariskan (`extends`), contohnya `public final class String`.

## 5. Hubungan Langsung ke Spring Boot 3 (Preview!)

Lihat bagaimana `private final` + Constructor di atas menjadi pola **Dependency Injection** standar di Spring Boot:

```java
// Di Java murni kamu merakitnya manual:
TaskRepository repo = new TaskRepository();
TaskService service = new TaskService(repo); // <-- Constructor Injection!

// Di Spring Boot 3, kamu tetap menulis constructor `private final` yang SAMA PERSIS,
// bedanya Spring IoC Container yang otomatis memanggil `new TaskService(repo)` untukmu!
```

## 6. Referensi Dokumentasi Resmi

- [Oracle Dev.java - Classes and Objects](https://dev.java/learn/classes-objects/)
- [Oracle Dev.java - Controlling Access to Members of a Class](https://dev.java/learn/classes-objects/more-on-classes/#access-control)

---

## Tantangan Mini

### Tantangan 1: Membuat Class `Task` dengan Encapsulation
Buat class `Task` dengan field `private final Long id`, `private String title`, dan `private boolean completed`. Tambahkan constructor, method `rename(String newTitle)` (tolak jika `newTitle == null || newTitle.isBlank()`), dan method `markCompleted()`.

<details>
<summary>Lihat solusi</summary>

```java
public class Task {
    private final Long id;
    private String title;
    private boolean completed;

    public Task(Long id, String title) {
        if (title == null || title.isBlank()) {
            throw new IllegalArgumentException("Judul tidak boleh kosong");
        }
        this.id = id;
        this.title = title.trim();
        this.completed = false;
    }

    public void rename(String newTitle) {
        if (newTitle == null || newTitle.isBlank()) {
            throw new IllegalArgumentException("Judul baru tidak boleh kosong");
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

### Tantangan 2: `final` Pada Reference Variabel (`List` / Object)
Jika kamu menulis `private final BankAccount acc = new BankAccount("001", "Alya", 1000);`, apakah kamu masih boleh memanggil `acc.deposit(500);`? Jelaskan!

<details>
<summary>Lihat solusi</summary>

**BOLEH!** Kata kunci `final` pada tipe Reference hanya mengunci **referensi variabel `acc`** agar tidak bisa diarahkan ulang ke objek baru (`acc = new BankAccount(...)` akan compile error). Namun isi state di dalam objek `acc` (seperti `balance`) tetap bisa diubah lewat method-nya selama objek itu sendiri bersifat mutable.

</details>

---

**Bagian sebelumnya:** [Bagian 2 - Operator, Control Flow, Array, & Method](/blog/java-dasar-02-operator-control-flow-method) | **Bagian berikutnya:** [Bagian 4 - OOP Lanjutan: Inheritance, Polymorphism, `interface`, `enum`, & Java `record`](/blog/java-dasar-04-inheritance-polymorphism-interface-record)
