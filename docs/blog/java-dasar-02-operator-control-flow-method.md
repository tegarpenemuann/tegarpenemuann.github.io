---
title: "Operator, Control Flow (if, Modern switch, Loops), Array, & Menulis Method yang Bersih"
---

# Operator, Control Flow (`if`, Modern `switch`, Loops), Array, & Menulis Method yang Bersih

Setelah mengenal tipe data dan variabel, sekarang kita belajar mengendalikan alur program di **Java 21**: operator logika, percabangan `if-else` dan **modern `switch` expression**, perulangan (`for`, enhanced `for-each`, `while`), struktur data **Array**, serta cara memecah logika menjadi **Method** yang rapi dan dapat diuji.

## 1. Operator Aritmatika, Perbandingan, & Logika

Sebagian besar operator di Java sama persis dengan JavaScript, Go, atau C:

- **Aritmatika:** `+`, `-`, `*`, `/` (pembagian `int / int` dibulatkan ke bawah: `5 / 2 == 2`!), `%` (modulo / sisa bagi)
- **Perbandingan:** `==`, `!=`, `<`, `<=`, `>`, `>=` (khusus primitif; untuk objek/String pakai `.equals()`)
- **Logika (Short-Circuit):** `&&` (DAN), `||` (ATAU), `!` (NOT)

> **Hati-hati Pembagian Integer:** `int a = 5, b = 2; double hasil = a / b;` menghasilkan **`2.0`**, bukan `2.5`! Untuk hasil pecahan, cast salah satunya ke `double`: `(double) a / b` -> `2.5`.

## 2. Percabangan: `if-else` & Modern `switch` Expression (Java 14+)

### A. `if / else if / else` (Gunakan Guard Clause agar Rapi!)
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

### B. Modern `switch` Expression (Tanpa Lupa `break`!)
Di Java lama, lupa menulis `break;` menyebabkan bug *fall-through* yang menyebalkan. Di Java 14/21, gunakan **arrow `switch` expression** yang langsung mengembalikan nilai dan bebas bug lupa `break`:

```java
String role = "MANAGER";

int dailyLimit = switch (role) {
    case "ADMIN", "DIRECTOR" -> 500_000_000;
    case "MANAGER" -> 100_000_000;
    case "STAFF" -> 10_000_000;
    default -> 0;
};

System.out.println("Limit harian: Rp " + dailyLimit);
```

## 3. Perulangan (`for`, Enhanced `for-each`, & `while`)

```java
public class LoopDemo {
    public static void main(String[] args) {
        // 1. Classic for loop (ketika butuh index i)
        for (int i = 1; i <= 5; i++) {
            System.out.println("Langkah ke-" + i);
        }

        // 2. Enhanced for-each loop (paling bersih untuk baca isi array/List!)
        String[] skills = {"Java 21", "Spring Boot 3", "PostgreSQL", "Helm"};
        for (String skill : skills) {
            System.out.println("- " + skill);
        }

        // 3. while loop (ketika jumlah iterasi belum pasti)
        int retry = 0;
        while (retry < 3) {
            retry++;
            System.out.println("Mencoba koneksi ulang #" + retry);
        }
    }
}
```

## 4. Dasar Array di Java

**Array** di Java menyimpan sekumpulan elemen **bertipe sama** dengan **ukuran tetap (fixed length)** setelah dibuat:

```java
int[] scores = {80, 95, 70, 88};
System.out.println("Jumlah elemen: " + scores.length); // 4
System.out.println("Elemen pertama: " + scores[0]);    // 80

scores[2] = 75; // Mengubah nilai pada index ke-2
```

Jika kamu mencoba mengakses `scores[4]`, Java langsung melempar `ArrayIndexOutOfBoundsException`! (Di Part 5 nanti kita akan belajar `ArrayList<T>` yang ukurannya bisa bertambah secara dinamis dan jauh lebih sering dipakai di Spring Boot.)

## 5. Menulis Method, Parameter, Return Value, & Method Overloading

Method adalah fungsi yang hidup di dalam sebuah `class`. Di Java, satu class boleh memiliki beberapa method dengan **nama sama asal daftar parameternya berbeda** (disebut **Method Overloading**):

```java
public class Calculator {

    // Method dengan return value
    public static long applyDiscount(long price, int percent) {
        if (percent <= 0) return price;
        if (percent >= 100) return 0;
        return price - (price * percent / 100);
    }

    // Overloading: nama sama, default diskon 10% jika percent tidak dikirim
    public static long applyDiscount(long price) {
        return applyDiscount(price, 10);
    }

    // Method void: tidak mengembalikan nilai
    public static void printReceipt(String item, long finalPrice) {
        System.out.printf("Item: %-15s | Total: Rp %,d%n", item, finalPrice);
    }

    public static void main(String[] args) {
        long p1 = applyDiscount(200_000, 25); // 150000
        long p2 = applyDiscount(200_000);     // 180000 (pakai overload)
        printReceipt("Keyboard", p1);
        printReceipt("Mouse", p2);
    }
}
```

## 6. Referensi Dokumentasi Resmi

- [Oracle Dev.java - Operators & Control Flow Statements](https://dev.java/learn/language-basics/controlling-flow/)
- [Oracle Dev.java - Switch Expressions](https://dev.java/learn/language-basics/switch-expression/)
- [Oracle Dev.java - Arrays](https://dev.java/learn/language-basics/arrays/)

---

## Tantangan Mini

### Tantangan 1: FizzBuzz Modern dengan Method
Buat method `static String fizzBuzz(int n)` yang mengembalikan `"FizzBuzz"` jika `n` habis dibagi 3 dan 5, `"Fizz"` jika habis dibagi 3, `"Buzz"` jika habis dibagi 5, atau angka `String.valueOf(n)` jika bukan keduanya.

<details>
<summary>Lihat solusi</summary>

```java
public static String fizzBuzz(int n) {
    if (n % 15 == 0) return "FizzBuzz";
    if (n % 3 == 0) return "Fizz";
    if (n % 5 == 0) return "Buzz";
    return String.valueOf(n);
}
```

</details>

### Tantangan 2: Mencari Nilai Tertinggi di Array
Tulis method `static int findMax(int[] numbers)` yang mengembalikan nilai terbesar dalam array `numbers` (asumsikan array minimal berisi 1 elemen).

<details>
<summary>Lihat solusi</summary>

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

**Bagian sebelumnya:** [Bagian 1 - Pengenalan Java 21, JVM/JDK/JRE, Variabel, & Tipe Data](/blog/java-dasar-01-pengenalan-jdk21-variabel-tipe-data) | **Bagian berikutnya:** [Bagian 3 - OOP Fondasi: Class, Object, Constructor, Encapsulation, `static`, & `final`](/blog/java-dasar-03-oop-class-object-encapsulation-constructor)
