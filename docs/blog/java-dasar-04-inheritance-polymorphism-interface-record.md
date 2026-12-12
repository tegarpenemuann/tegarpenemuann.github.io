---
title: "OOP Lanjutan: Inheritance, Polymorphism, interface, enum, & Java record"
---

# OOP Lanjutan: Inheritance, Polymorphism, `interface`, `enum`, & Java `record`

Sekarang kita melengkapi 3 pilar OOP berikutnya (**Inheritance, Polymorphism, Abstraction**) serta dua tipe spesial yang muncul di hampir setiap proyek Spring Boot 3 modern: **`enum`** (status pesanan/role user) dan **`record`** (DTO JSON 1 baris!).

## 1. `interface` & Polymorphism (Rahasia Fleksibilitas Spring Boot!)

Di proyek nyata, kamu sering butuh **kontrak perilaku** tanpa terikat ke satu implementasi. Contoh: fitur kirim notifikasi hari ini memakai **Email**, besok ditambah **WhatsApp** dan **Push Notification**.

Dengan **`interface`**, kita cukup mendefinisikan kontraknya sekali:

```java
public interface Notifier {
    void send(String recipient, String message);
}

public class EmailNotifier implements Notifier {
    @Override
    public void send(String recipient, String message) {
        System.out.println("[EMAIL] ke " + recipient + ": " + message);
    }
}

public class WhatsAppNotifier implements Notifier {
    @Override
    public void send(String recipient, String message) {
        System.out.println("[WA] ke " + recipient + ": " + message);
    }
}
```

Sekarang lihat kekuatan **Polymorphism** di `OrderService`: `OrderService` hanya bergantung pada interface `Notifier` (bukan `EmailNotifier` secara kaku!). Di produksi bisa diisi `WhatsAppNotifier`, di unit test bisa diisi `FakeNotifier`!

```java
public class OrderService {
    private final Notifier notifier;

    public OrderService(Notifier notifier) {
        this.notifier = notifier;
    }

    public void completeOrder(String userContact, String orderId) {
        System.out.println("Order " + orderId + " selesai!");
        notifier.send(userContact, "Pesanan " + orderId + " sudah lunas.");
    }
}
```

## 2. `abstract class` vs `interface` (Pertanyaan Wajib Interview Java!)

| Aspek | `interface` | `abstract class` |
|---|---|---|
| Kata kunci | `implements` | `extends` |
| Pewarisan ganda | Sebuah class bisa `implements` **banyak interface** sekaligus | Hanya bisa `extends` **1 class** saja |
| State (field non-static) | Tidak punya instance field (hanya konstanta) | Boleh punya field `private`/`protected` dan constructor |
| Kapan dipakai? | Mendefinisikan **kontrak / kemampuan** (*"can-do"*): `Notifier`, `PaymentGateway`, `TaskRepository` | Berbagi **kode dasar & state umum** antar keluarga class (*"is-a"*): `BaseEntity` |

> **Prinsip Emas Desain Modern:** *"Favor Composition & Interfaces over Inheritance."* Jangan memaksakan `extends` berlapis-lapis hanya untuk berbagi 1 helper method; lebih baik inject dependency lewat `interface`!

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
        super(id); // Memanggil constructor parent class (BaseEntity)
        this.name = name;
    }

    public String getName() {
        return name;
    }
}
```

Selalu pasang anotasi **`@Override`** setiap kali menimpa method dari parent atau interface, supaya jika ada typo nama method compiler Java langsung memperingatkanmu!

## 4. `enum`: Tipe Konstanta yang Type-Safe

Jangan simpan status pesanan sebagai `String` bebas (`"PAID"`, `"paid"`, `"Paid "` rawan typo!). Gunakan **`enum`** (di Java, `enum` bahkan boleh punya field dan method sendiri!):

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

Cara memakainya bersama `switch` expression (compiler otomatis mengecek apakah semua nilai `enum` sudah ditangani!):

```java
OrderStatus status = OrderStatus.PAID;
String label = switch (status) {
    case PENDING -> "Menunggu Pembayaran";
    case PAID -> "Sudah Dibayar";
    case SHIPPED -> "Dalam Pengiriman";
    case COMPLETED -> "Selesai";
    case CANCELLED -> "Dibatalkan";
};
```

## 5. Java `record` (Java 17/21): Data Carrier Immutable 1 Baris!

Untuk objek yang tugas utamanya **membawa data** (Request DTO, Response DTO, Kafka Event), Java modern menyediakan **`record`**:

```java
public record OrderReceipt(String orderId, long amount, OrderStatus status) {
    // Compact constructor (opsional): validasi otomatis saat dibuat!
    public OrderReceipt {
        if (amount < 0) {
            throw new IllegalArgumentException("Amount tidak boleh negatif");
        }
    }
}
```

Dengan 1 deklarasi itu, Java otomatis membuat:
- Field `private final` untuk semua komponen
- Constructor lengkap
- Accessor `receipt.orderId()`, `receipt.amount()`, `receipt.status()`
- Implementasi sempurna `equals()`, `hashCode()`, dan `toString()`!

## 6. Referensi Dokumentasi Resmi

- [Oracle Dev.java - Inheritance & Polymorphism](https://dev.java/learn/inheritance/)
- [Oracle Dev.java - Interfaces](https://dev.java/learn/interfaces/)
- [Oracle Dev.java - Using Record to Model Immutable Data](https://dev.java/learn/records/)

---

## Tantangan Mini

### Tantangan 1: Polymorphism `PaymentMethod`
Buat interface `PaymentMethod` dengan 1 method `String pay(long amount)`, lalu buat 2 implementasi: `QrisPayment` dan `BankTransferPayment`. Tulis contoh loop `PaymentMethod[]` yang memanggil `pay(50_000)` pada keduanya.

<details>
<summary>Lihat solusi</summary>

```java
public interface PaymentMethod {
    String pay(long amount);
}

public class QrisPayment implements PaymentMethod {
    @Override
    public String pay(long amount) {
        return "Bayar Rp " + amount + " via QRIS";
    }
}

public class BankTransferPayment implements PaymentMethod {
    @Override
    public String pay(long amount) {
        return "Bayar Rp " + amount + " via Transfer Bank";
    }
}

// Polymorphism:
PaymentMethod[] methods = { new QrisPayment(), new BankTransferPayment() };
for (PaymentMethod m : methods) {
    System.out.println(m.pay(50_000));
}
```

</details>

### Tantangan 2: Kapan Memakai `record` vs `class` Biasa di Spring Boot?
Mengapa di Spring Boot 3 kita memakai **`record`** untuk DTO (`CreateTaskRequest`, `TaskResponse`), tetapi tetap memakai **`class` biasa** untuk JPA `@Entity`?

<details>
<summary>Lihat solusi</summary>

`record` bersifat `final` dan **immutable** (tidak punya no-arg constructor maupun field yang bisa diubah setelah dibuat), sangat ideal untuk DTO JSON dan event Kafka. Sebaliknya, Hibernate/JPA `@Entity` membutuhkan class non-final dengan no-arg constructor (`protected TaskEntity() {}`) agar bisa membuat proxy lazy-loading dan melakukan *dirty checking* saat field entity dimodifikasi.

</details>

---

**Bagian sebelumnya:** [Bagian 3 - OOP Fondasi: Class, Object, Constructor, Encapsulation](/blog/java-dasar-03-oop-class-object-encapsulation-constructor) | **Bagian berikutnya:** [Bagian 5 - Java Collections Framework & Generics (`<T>`): `List`, `Set`, `Map`, `equals()`, & `hashCode()`](/blog/java-dasar-05-collections-generics-list-set-map)
