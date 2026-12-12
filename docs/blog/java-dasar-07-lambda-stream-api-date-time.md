---
title: "Functional Java: Lambda, Stream API (filter, map, groupingBy), & Modern Date/Time (java.time)"
---

# Functional Java: Lambda, Stream API (`filter`, `map`, `groupingBy`), & Modern Date/Time (`java.time`)

Di kode **Spring Boot 3** modern, kamu akan melihat ekspresi panah `->` di mana-mana: mulai dari konfigurasi **Spring Security 6 Lambda DSL** (`http.cors(cors -> ...)`), konversi `List<Entity>` menjadi `List<Dto>`, sampai agregasi data laporan dengan **Stream API** dan manipulasi waktu dengan **`java.time`**.

## 1. Lambda Expression & Functional Interface

**Functional Interface** adalah `interface` yang hanya memiliki **1 abstract method** (biasanya diberi anotasi `@FunctionalInterface`). Di Java, setiap Functional Interface bisa diimplementasikan secara ringkas menggunakan **Lambda Expression (`(param) -> body`)** tanpa membuat class baru!

4 Functional Interface bawaan Java (`java.util.function`) yang paling sering kamu temui:

| Interface | Signature | Analogi Singkat | Contoh Lambda |
|---|---|---|---|
| **`Predicate<T>`** | `boolean test(T t)` | Penyaring (`filter`) | `t -> t.amount() > 10_000` |
| **`Function<T, R>`** | `R apply(T t)` | Pengubah bentuk (`map`) | `u -> u.getEmail()` atau `User::getEmail` |
| **`Consumer<T>`** | `void accept(T t)` | Melakukan aksi (`forEach`) | `s -> System.out.println(s)` |
| **`Supplier<T>`** | `T get()` | Pembuat nilai lazy (`orElseGet`) | `() -> new NotFoundException(...)` |

## 2. Menguasai Stream API Step-by-Step

**Stream** bukan struktur data (tidak mengubah `List` aslinya!), melainkan **pipa pemrosesan data deklaratif** yang terdiri dari:
1. **Source:** `list.stream()`
2. **Intermediate Operations (Lazy):** `.filter(...)`, `.map(...)`, `.sorted(...)`, `.distinct()`, `.limit(...)`
3. **Terminal Operation (Memicu Eksekusi):** `.toList()`, `.sum()`, `.count()`, `.findFirst()`, `.collect(...)`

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

        // 1. Filter + Sort (terbesar dulu) + Map ke ID
        List<String> topPaidIds = orders.stream()
            .filter(o -> "PAID".equals(o.status()))
            .sorted(Comparator.comparingLong(Order::total).reversed())
            .map(Order::id)
            .toList();
        System.out.println("Top Paid IDs: " + topPaidIds); // [ORD-3, ORD-1, ORD-4]

        // 2. Hitung total omzet pesanan PAID
        long revenue = orders.stream()
            .filter(o -> "PAID".equals(o.status()))
            .mapToLong(Order::total)
            .sum();
        System.out.println("Total Revenue: Rp " + revenue); // 520000

        // 3. Grouping: total belanja PAID per customer (sangat sering di soal live coding!)
        Map<String, Long> totalByCustomer = orders.stream()
            .filter(o -> "PAID".equals(o.status()))
            .collect(Collectors.groupingBy(
                Order::customer,
                Collectors.summingLong(Order::total)
            ));
        System.out.println("Per Customer : " + totalByCustomer); // {Alya=400000, Citra=120000}

        // 4. Cek kondisi cepat dengan anyMatch / allMatch
        boolean hasBigOrder = orders.stream().anyMatch(o -> o.total() >= 200_000);
        System.out.println("Ada order >= 200rb? " + hasBigOrder); // true
    }
}
```

## 3. Modern Date & Time API (`java.time`): Tinggalkan `java.util.Date`!

Di Java lama, `java.util.Date` dan `SimpleDateFormat` terkenal penuh bug (mutable dan **tidak thread-safe**!). Sejak Java 8+, selalu gunakan paket **`java.time`** yang 100% immutable dan thread-safe:

| Tipe `java.time` | Kapan Dipakai? | Contoh di PostgreSQL / JSON |
|---|---|---|
| **`Instant`** | Timestamp global dalam **UTC** (`createdAt`, `updatedAt`, JWT `exp`) | `2026-12-12T03:00:00Z` (`TIMESTAMPTZ`) |
| **`LocalDate`** | Tanggal kalender tanpa jam/timezone (tanggal lahir, tanggal jatuh tempo) | `2026-12-12` (`DATE`) |
| **`ZonedDateTime`** | Waktu lengkap + zona waktu (tampilan jadwal WIB `Asia/Jakarta`) | `2026-12-12T10:00:00+07:00[Asia/Jakarta]` |
| **`Duration`** | Selisih waktu (TTL cache Redis, durasi Cookie, timeout HTTP) | `Duration.ofMinutes(15)` |

```java
import java.time.*;
import java.time.format.DateTimeFormatter;

public class DateTimeDemo {
    public static void main(String[] args) {
        // Selalu simpan timestamp backend dalam UTC Instant!
        Instant nowUtc = Instant.now();

        // Konversi ke WIB hanya saat ditampilkan ke user Indonesia
        ZonedDateTime wib = nowUtc.atZone(ZoneId.of("Asia/Jakarta"));
        String formatted = wib.format(DateTimeFormatter.ofPattern("dd MMM yyyy HH:mm z"));

        // Operasi tanggal yang aman (immutable: menghasilkan objek baru)
        LocalDate dueDate = LocalDate.now().plusDays(7);

        System.out.println("UTC      : " + nowUtc);
        System.out.println("WIB      : " + formatted);
        System.out.println("Due Date : " + dueDate);
    }
}
```

## 4. Referensi Dokumentasi Resmi

- [Oracle Dev.java - Lambda Expressions](https://dev.java/learn/lambdas/)
- [Oracle Dev.java - The Stream API](https://dev.java/learn/api/streams/)
- [Oracle Java 21 `java.time` Package Javadoc](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/time/package-summary.html)

---

## Tantangan Mini

### Tantangan 1: Meratakan List Bersarang dengan `flatMap`
Diberikan `List<List<String>> squads = List.of(List.of("Alya", "Budi"), List.of("Citra", "Alya"));`. Gunakan `flatMap` + `distinct` + `sorted` untuk mendapatkan `List<String>` berisi semua nama unik terurut alfabetis (`[Alya, Budi, Citra]`).

<details>
<summary>Lihat solusi</summary>

```java
List<String> uniqueMembers = squads.stream()
    .flatMap(List::stream)
    .distinct()
    .sorted()
    .toList();
```

</details>

### Tantangan 2: Mengapa Menyimpan `Instant` (UTC) di Backend, Bukan `LocalDateTime`?
Sebuah aplikasi bank memiliki server cloud yang berjalan di region Singapura (UTC+8) dan Jakarta (UTC+7). Apa masalah yang muncul jika `createdAt` transaksi disimpan sebagai `LocalDateTime.now()` dibanding `Instant.now()`?

<details>
<summary>Lihat solusi</summary>

`LocalDateTime` **tidak menyimpan informasi zona waktu (offset)**. Jika server A memakai UTC+7 dan server B memakai UTC+0, `LocalDateTime.now()` mencatat angka jam berbeda untuk momen yang sama sehingga urutan kronologis transaksi dan audit finansial menjadi kacau! Dengan **`Instant.now()`** (selalu UTC) dan kolom PostgreSQL `TIMESTAMPTZ`, setiap transaksi di seluruh dunia punya titik waktu absolut yang konsisten.

</details>

---

**Bagian sebelumnya:** [Bagian 6 - Exception Handling, `Optional<T>`, & `try-with-resources`](/blog/java-dasar-06-exception-handling-optional-file-io) | **Bagian berikutnya:** [Bagian 8 - Jembatan Langsung ke Spring Boot 3: Annotations & Reflection, Maven (`pom.xml`), & Virtual Threads (Java 21)](/blog/java-dasar-08-annotations-maven-concurrency-menuju-spring)
