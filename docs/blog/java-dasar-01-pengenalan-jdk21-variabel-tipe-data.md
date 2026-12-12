---
title: "Pengenalan Java 21 dari Nol: Cara Kerja JVM/JDK/JRE, Program Pertama, Variabel, & Tipe Data"
---

# Pengenalan Java 21 dari Nol: Cara Kerja JVM/JDK/JRE, Program Pertama, Variabel, & Tipe Data

Sebelum masuk ke framework besar seperti **Spring Boot 3**, menguasai fondasi bahasa **Java 21 (LTS)** adalah investasi terbaik agar kamu tidak sekadar copy-paste anotasi tanpa paham apa yang terjadi di balik layar. Seri **8 bagian step-by-step** ini dirancang khusus sebagai **jembatan langsung menuju seri Spring Boot 3**.

## 1. Memahami JVM, JRE, dan JDK (Wajib Tahu di Interview Java!)

Java terkenal dengan slogan *"Write Once, Run Anywhere"* (tulis sekali, jalankan di Windows, macOS, dan Linux). Rahasianya ada pada 3 komponen berikut:

```mermaid
flowchart LR
    SRC["Hello.java (Source Code)"] -->|"javac (Compiler di JDK)"| BYTE["Hello.class (Bytecode)"]
    BYTE -->|"java (Dijalankan di JVM)"| OS["Windows / Linux / macOS"]
```

| Komponen | Singkatan | Fungsi Sederhana |
|---|---|---|
| **JVM** | Java Virtual Machine | Mesin virtual yang membaca **bytecode (`.class`)** dan mengeksekusinya di OS apa pun + mengelola memori otomatis (*Garbage Collector*). |
| **JRE** | Java Runtime Environment | **JVM + Library standar Java** (cukup untuk *menjalankan* aplikasi di server/Docker produksi, tidak punya compiler). |
| **JDK** | Java Development Kit | **JRE + Compiler (`javac`) + Debugger + Tools** (wajib diinstall di laptop developer untuk *menulis & meng-compile* kode!). |

## 2. Step 1: Install JDK 21 LTS & Program Pertama

1. Unduh **Eclipse Temurin JDK 21 (LTS)** gratis dari [adoptium.net](https://adoptium.net/).
2. Pastikan sudah terpasang dengan membuka terminal:

```bash
java -version
javac -version
```

3. Buat folder `belajar-java` dan buat file bernama **`Main.java`** (perhatikan: **nama file WAJIB sama persis dengan nama `public class`**, huruf besar/kecil berpengaruh!):

```java
public class Main {
    public static void main(String[] args) {
        System.out.println("Halo, Java 21!");
        System.out.println("Siap menuju Spring Boot 3!");
    }
}
```

Jalankan langsung di terminal (di Java 11+, perintah `java Main.java` otomatis meng-compile dan menjalankan file tunggal!):

```bash
java Main.java
```

Atau cara klasik 2 langkah (compile ke bytecode lalu jalankan):

```bash
javac Main.java
java Main
```

## 3. Variabel & 8 Tipe Data Primitif vs Reference (`String`)

Java adalah bahasa **statically typed** (setiap variabel punya tipe data yang jelas saat compile, mencegah banyak bug sebelum kode berjalan!).

### A. 8 Tipe Data Primitif (Disimpan Langsung di Stack, Cepat & Hemat Memori)

| Tipe | Contoh Nilai | Kapan Dipakai? |
|---|---|---|
| `int` | `42`, `-10` | Bilangan bulat standar (32-bit, sampai ~2,1 miliar) |
| `long` | `150_000_000_000L` | ID database (`BIGSERIAL`), saldo rupiah besar, timestamp (wajib akhiran `L`!) |
| `double` | `3.14` | Bilangan desimal umum (64-bit) |
| `boolean` | `true`, `false` | Status aktif/selesai (`isCompleted`, `isActive`) |
| `char` | `'A'` | 1 karakter tunggal (pakai tanda kutip tunggal `'...'`) |
| `byte`, `short`, `float` | `127`, `300`, `1.5f` | Jarang dipakai di bisnis harian, biasanya di binary/I/O/grafis |

> **Catatan Keuangan (Bank & Fintech):** Jangan pernah menyimpan nilai uang desimal memakai `double` atau `float` karena presisi floating-point biner bisa meleset (`0.1 + 0.2 == 0.30000000000000004`)! Di aplikasi finansial Java, selalu pakai **`BigDecimal`** (atau `long` dalam satuan terkecil seperti Rupiah/sen).

### B. Tipe Reference: `String`, Wrapper Class (`Long`, `Integer`), & `var`

Berbeda dengan primitif, tipe Reference (diawali huruf kapital) menunjuk ke objek di memori **Heap** dan bisa bernilai `null`.

```java
import java.math.BigDecimal;

public class TipeDataDemo {
    public static void main(String[] args) {
        // Primitif
        long userId = 1001L;
        int age = 25;
        boolean verified = true;

        // Reference: String bersifat IMMUTABLE (tidak bisa diubah isinya di tempat)
        String fullName = "Alya Pratama";
        String upper = fullName.toUpperCase();

        // Text Block (Java 15+): string multi-baris bersih untuk JSON / SQL!
        String jsonSample = """
                {
                  "userId": 1001,
                  "name": "Alya Pratama"
                }
                """;

        // BigDecimal untuk nominal keuangan yang presisi (selalu kirim String ke constructor!)
        BigDecimal price = new BigDecimal("19999.50");

        // Local Variable Type Inference (var): Java tetap strongly typed!
        var city = "Jakarta"; // Compiler langsung menetapkan tipe String

        System.out.println("User #" + userId + ": " + upper + " (" + age + "), city=" + city);
        System.out.println("Verified: " + verified + ", Price: " + price);
        System.out.println(jsonSample);
    }
}
```

> **Jebakan Pemula `==` vs `.equals()` pada `String`:**
> Di Java, operator `==` pada `String` membandingkan **alamat memori (referensi)**, BUKAN isi teksnya! Untuk membandingkan isi dua `String`, **SELALU gunakan `.equals()`** (contoh: `"ADMIN".equals(role)`).

## 4. Membaca Input User dengan `Scanner`

```java
import java.util.Scanner;

public class InputDemo {
    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);

        System.out.print("Masukkan namamu: ");
        String name = scanner.nextLine();

        System.out.print("Masukkan umurmu: ");
        int age = scanner.nextInt();

        System.out.println("Halo " + name + ", umurmu " + age + " tahun.");
        scanner.close();
    }
}
```

## 5. Referensi Dokumentasi Resmi

- [Adoptium (Eclipse Temurin) - OpenJDK 21 Download](https://adoptium.net/)
- [Oracle Dev.java - Getting Started with Java](https://dev.java/learn/getting-started/)
- [Oracle Dev.java - Variables and Primitive Data Types](https://dev.java/learn/language-basics/variables/)

---

## Tantangan Mini

### Tantangan 1: Jebakan Perbandingan `String`
Perhatikan kode berikut:
```java
String a = new String("java");
String b = new String("java");
System.out.println(a == b);
System.out.println(a.equals(b));
```
Apa output kedua baris `println` di atas, dan kenapa hasilnya berbeda?

<details>
<summary>Lihat solusi</summary>

Outputnya adalah **`false`** lalu **`true`**.
Karena `new String("java")` membuat dua objek terpisah di memori Heap, operator `a == b` membandingkan alamat memori keduanya (`false`), sedangkan `a.equals(b)` membandingkan urutan karakter di dalamnya (`true`). Di produksi, selalu gunakan `.equals()` (atau `Objects.equals(a, b)` agar aman jika ada `null`)!

</details>

### Tantangan 2: Menghitung Total Belanja dengan `BigDecimal`
Buat potongan kode Java singkat untuk menghitung total harga 3 item masing-masing seharga `"12500.50"` menggunakan `BigDecimal` (bukan `double`).

<details>
<summary>Lihat solusi</summary>

```java
import java.math.BigDecimal;

BigDecimal unitPrice = new BigDecimal("12500.50");
BigDecimal qty = new BigDecimal("3");
BigDecimal total = unitPrice.multiply(qty);
System.out.println("Total: " + total); // 37501.50
```

</details>

---

**Lanjut ke bagian berikutnya:** [Bagian 2 - Operator, Control Flow (`if`, Modern `switch`, Loops), Array, & Menulis Method yang Bersih](/blog/java-dasar-02-operator-control-flow-method)
