---
title: "Java Collections Framework & Generics (<T>): List, Set, Map, equals(), & hashCode()"
---

# Java Collections Framework & Generics (`<T>`): `List`, `Set`, `Map`, `equals()`, & `hashCode()`

Di Part 2 kita melihat bahwa **Array** (`int[]`) ukurannya kaku setelah dibuat. Di aplikasi nyata dan Spring Boot, 99% data koleksi disimpan menggunakan **Java Collections Framework** (`List`, `Set`, `Map`) yang dipadukan dengan **Generics (`<T>`)**!

## 1. Peta Cepat 3 Koleksi Utama di Java

| Interface | Karakteristik Utama | Implementasi Populer | Kapan Dipakai? |
|---|---|---|---|
| **`List<E>`** | Terurut (by index), **boleh duplikat** | `ArrayList`, `List.of(...)` | Daftar tugas, hasil query DB, array JSON |
| **`Set<E>`** | **Unik (tanpa duplikat)**, cek `.contains()` super cepat `O(1)` | `HashSet`, `LinkedHashSet` | Daftar role user (`ADMIN`, `MEMBER`), tag unik |
| **`Map<K, V>`** | Pasangan **Key -> Value**, lookup `O(1)` | `HashMap`, `ConcurrentHashMap` | Cache lokal, JSON response dinamis, indeks by ID |

## 2. Praktek `List`, `Set`, & `Map` Modern

```java
import java.util.*;

public class CollectionsDemo {
    public static void main(String[] args) {
        // 1. List: bisa tambah elemen dinamis
        List<String> tasks = new ArrayList<>();
        tasks.add("Belajar Generics");
        tasks.add("Belajar Spring Boot");
        tasks.add("Belajar Generics"); // duplikat diizinkan di List
        System.out.println("List size: " + tasks.size()); // 3

        // List immutable modern (Java 9+): tidak bisa .add()/.remove()
        List<String> fixedRoles = List.of("USER", "ADMIN");

        // 2. Set: otomatis membuang duplikat!
        Set<String> uniqueTags = new HashSet<>(tasks);
        System.out.println("Set unik : " + uniqueTags); // hanya 2 elemen unik

        // 3. Map: key -> value
        Map<String, Integer> stock = new HashMap<>();
        stock.put("Keyboard", 12);
        stock.put("Mouse", 30);

        // Ambil nilai aman dengan default jika key tidak ada (hindari null!)
        int headsetQty = stock.getOrDefault("Headset", 0);
        System.out.println("Stok Headset: " + headsetQty); // 0

        // Iterasi Map paling efisien dengan entrySet()
        for (Map.Entry<String, Integer> entry : stock.entrySet()) {
            System.out.println(entry.getKey() + " -> " + entry.getValue());
        }
    }
}
```

> **Perhatian Concurrency (`HashMap` vs `ConcurrentHashMap`):**
> `HashMap` **TIDAK thread-safe**! Jika sebuah Map diakses bersamaan oleh banyak HTTP request di server Spring Boot (seperti in-memory cache atau counter), **WAJIB pakai `ConcurrentHashMap`** agar tidak terjadi data korup atau race condition!

## 3. Memahami Generics (`<T>`)

Pernah melihat `JpaRepository<TaskEntity, Long>` atau `ResponseEntity<TaskResponse>` di Spring Boot? Itulah **Generics**!

Generics memungkinkan kamu menulis **1 class atau method yang bisa dipakai ulang untuk berbagai tipe data secara type-safe** (dicek saat compile, tanpa casting manual yang rawan `ClassCastException`).

Contoh nyata membuat wrapper API response seragam di Spring Boot:

```java
public record ApiResponse<T>(boolean success, String message, T data) {
    public static <T> ApiResponse<T> ok(T data) {
        return new ApiResponse<>(true, "OK", data);
    }
}

// Pemakaian: 100% type-safe!
ApiResponse<String> r1 = ApiResponse.ok("Halo");
ApiResponse<List<Integer>> r2 = ApiResponse.ok(List.of(1, 2, 3));
```

> **Catatan Penting Generics:** Di Java, Generics hanya menerima **tipe Reference (Wrapper Class)**, BUKAN primitif! Jadi tulis `List<Long>` dan `List<Integer>`, bukan `List<long>` atau `List<int>`. Java otomatis mengonversi antara `int` dan `Integer` (*autoboxing*).

## 4. Kontrak `equals()` & `hashCode()` (Pertanyaan Klasik Interview Java!)

Bagaimana `HashMap` dan `HashSet` bisa mencari data dalam `O(1)`?
1. Java memanggil **`hashCode()`** pada objek key untuk menentukan nomor *bucket* di array internal `HashMap`.
2. Di dalam bucket tersebut, Java memanggil **`equals()`** untuk memastikan apakah key benar-benar sama.

**Aturan Emas (Kontrak Java):**
> Jika `a.equals(b) == true`, maka **`a.hashCode()` WAJIB sama dengan `b.hashCode()`**!

Jika kamu meng-override `equals()` di sebuah class tanpa meng-override `hashCode()`, objek yang seharusnya sama akan **hilang tidak ditemukan di `HashSet` atau `HashMap`**!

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

*(Bonus: jika kamu memakai Java **`record`**, compiler otomatis menghasilkan `equals()` dan `hashCode()` yang sempurna untukmu!)*

## 5. Referensi Dokumentasi Resmi

- [Oracle Dev.java - The Collections Framework](https://dev.java/learn/api/collections-framework/)
- [Oracle Dev.java - Generics](https://dev.java/learn/generics/)

---

## Tantangan Mini

### Tantangan 1: Menghitung Frekuensi Kata dengan `HashMap`
Diberikan `List<String> words = List.of("go", "java", "spring", "java", "helm", "java");`. Tulis kode Java menggunakan `HashMap<String, Integer>` (pakai `merge` atau `getOrDefault`) untuk menghitung berapa kali setiap kata muncul!

<details>
<summary>Lihat solusi</summary>

```java
Map<String, Integer> freq = new HashMap<>();
for (String w : words) {
    freq.merge(w, 1, Integer::sum);
    // Atau cara klasik: freq.put(w, freq.getOrDefault(w, 0) + 1);
}
System.out.println(freq); // {spring=1, java=3, go=1, helm=1}
```

</details>

### Tantangan 2: `List.of(...)` vs `new ArrayList<>(...)`
Apa yang terjadi jika kamu menjalankan kode ini?
```java
List<String> items = List.of("A", "B");
items.add("C");
```

<details>
<summary>Lihat solusi</summary>

Java langsung melempar **`UnsupportedOperationException`** saat runtime! Karena `List.of(...)` (serta `Set.of(...)` dan `Map.of(...)`) menghasilkan koleksi **unmodifiable / immutable**. Jika kamu butuh list yang bisa ditambah/dihapus, bungkus dengan `new ArrayList<>(List.of("A", "B"))`.

</details>

---

**Bagian sebelumnya:** [Bagian 4 - OOP Lanjutan: Inheritance, Polymorphism, `interface`, `enum`, & `record`](/blog/java-dasar-04-inheritance-polymorphism-interface-record) | **Bagian berikutnya:** [Bagian 6 - Exception Handling, Checked vs Unchecked `RuntimeException`, `Optional<T>`, & `try-with-resources`](/blog/java-dasar-06-exception-handling-optional-file-io)
