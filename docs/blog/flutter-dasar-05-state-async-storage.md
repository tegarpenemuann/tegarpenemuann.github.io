---
title: "Async Programming, State Management Dasar, dan Penyimpanan Lokal"
---

# Async Programming, State Management Dasar, dan Penyimpanan Lokal

Data di aplikasi nyata tidak hilang begitu aplikasi ditutup. Karena operasi baca/tulis database, file, maupun jaringan berjalan secara asinkron, kamu perlu memahami `Future`, `async`/`await`, dan cara menyimpan data secara lokal dengan **SQLite (`sqflite`)** sebagai fondasi untuk aplikasi CRUD Image kita.

## `Future`, `async`/`await`, dan `FutureBuilder`

Operasi yang membutuhkan waktu (membaca disk, query SQLite, atau request API) mengembalikan `Future<T>`:

```dart
Future<List<String>> loadSampleTitles() async {
  await Future.delayed(const Duration(milliseconds: 500));
  return ['Sunset Pantai', 'Kopi Pagi', 'Setup Kerja'];
}
```

Untuk menampilkan hasil `Future` langsung di UI (termasuk state loading dan error), gunakan `FutureBuilder<T>`:

```dart
FutureBuilder<List<String>>(
  future: _titlesFuture,
  builder: (context, snapshot) {
    if (snapshot.connectionState == ConnectionState.waiting) {
      return const Center(child: CircularProgressIndicator());
    }
    if (snapshot.hasError) {
      return Center(child: Text('Gagal memuat: ${snapshot.error}'));
    }
    final items = snapshot.data ?? [];
    return ListView.builder(
      itemCount: items.length,
      itemBuilder: (context, i) => ListTile(title: Text(items[i])),
    );
  },
)
```

**Penting:** simpan `Future` di variabel state (misalnya di `initState`), jangan panggil `loadSampleTitles()` langsung di dalam `build()`, karena setiap re-render akan memicu pemanggilan ulang terus-menerus.

## Memilih Penyimpanan Lokal di Flutter

Flutter punya beberapa pilihan penyimpanan lokal tergantung jenis datanya:

| Kebutuhan | Package Rekomendasi | Contoh Penggunaan |
|---|---|---|
| Pengaturan kecil (key-value) | [`shared_preferences`](https://pub.dev/packages/shared_preferences) | Tema gelap/terang, token non-sensitif |
| Data terstruktur & relasional (CRUD) | [`sqflite`](https://pub.dev/packages/sqflite) | Catatan, produk, metadata gambar |
| File biner (foto, PDF, dokumen) | [`path_provider`](https://pub.dev/packages/path_provider) + `dart:io` | Menyimpan file gambar permanen di perangkat |

Untuk aplikasi CRUD Image, pola terbaik di mobile adalah **menyimpan file gambar fisik di direktori dokumen aplikasi** dan **menyimpan path file + judul + deskripsi di SQLite**, bukan menyimpan file mentah (BLOB) berukuran besar langsung ke database.

## Setup `sqflite` dan Membuat Model + Database Helper

Tambahkan dependency lewat terminal:

```bash
flutter pub add sqflite path path_provider
```

Buat model `PhotoItem` di `lib/models/photo_item.dart`:

```dart
class PhotoItem {
  final int? id;
  final String title;
  final String description;
  final String imagePath;
  final String createdAt;

  const PhotoItem({
    this.id,
    required this.title,
    required this.description,
    required this.imagePath,
    required this.createdAt,
  });

  Map<String, Object?> toMap() {
    return {
      'id': id,
      'title': title,
      'description': description,
      'image_path': imagePath,
      'created_at': createdAt,
    };
  }

  factory PhotoItem.fromMap(Map<String, Object?> map) {
    return PhotoItem(
      id: map['id'] as int?,
      title: map['title'] as String,
      description: map['description'] as String,
      imagePath: map['image_path'] as String,
      createdAt: map['created_at'] as String,
    );
  }

  PhotoItem copyWith({
    int? id,
    String? title,
    String? description,
    String? imagePath,
    String? createdAt,
  }) {
    return PhotoItem(
      id: id ?? this.id,
      title: title ?? this.title,
      description: description ?? this.description,
      imagePath: imagePath ?? this.imagePath,
      createdAt: createdAt ?? this.createdAt,
    );
  }
}
```

Pola `toMap()` dan `fromMap()` memudahkan konversi antara objek Dart dan baris tabel SQLite.

## State Management Dasar dengan `ChangeNotifier`

Untuk aplikasi kecil hingga menengah, `setState` atau `ChangeNotifier` bawaan Flutter sudah sangat cukup. Jika aplikasi berkembang besar, kamu bisa naik ke [`provider`](https://pub.dev/packages/provider), [`riverpod`](https://pub.dev/packages/flutter_riverpod), atau [`flutter_bloc`](https://pub.dev/packages/flutter_bloc).

Contoh sederhana `ValueNotifier` untuk state reaktif ringan tanpa package tambahan:

```dart
final ValueNotifier<bool> isLoading = ValueNotifier<bool>(false);

ValueListenableBuilder<bool>(
  valueListenable: isLoading,
  builder: (context, loading, child) {
    return loading ? const CircularProgressIndicator() : const Text('Siap');
  },
)
```

## Referensi Dokumentasi Resmi

- [Asynchronous Programming di Dart (`async`/`await`)](https://dart.dev/libraries/async/async-await)
- [Cookbook: Menyimpan Data dengan SQLite (`sqflite`)](https://docs.flutter.dev/cookbook/persistence/sqlite)
- [Panduan State Management Flutter](https://docs.flutter.dev/data-and-backend/state-mgmt/simple)
- [Package `sqflite` di pub.dev](https://pub.dev/packages/sqflite)
- [Package `path_provider` di pub.dev](https://pub.dev/packages/path_provider)

## Challenge

### Challenge 1: Konversi `PhotoItem` ke Map dan Kembali

Buat fungsi `main()` sederhana (atau unit test) yang membuat satu instance `PhotoItem`, mengubahnya ke `Map` dengan `toMap()`, lalu membacanya kembali dengan `PhotoItem.fromMap(...)` dan memastikan nilainya sama.

<details>
<summary>Lihat solusi</summary>

```dart
void main() {
  const original = PhotoItem(
    id: 1,
    title: 'Meja Kerja',
    description: 'Setup coding harian',
    imagePath: '/docs/photos/meja.jpg',
    createdAt: '2026-12-08T09:00:00Z',
  );

  final map = original.toMap();
  final restored = PhotoItem.fromMap(map);

  assert(restored.id == original.id);
  assert(restored.title == original.title);
  assert(restored.imagePath == original.imagePath);
  print('Berhasil: ${restored.title}');
}
```

</details>

### Challenge 2: Kenapa Tidak Menyimpan Gambar Besar Sebagai BLOB di SQLite?

Sebutkan dua alasan praktis mengapa menyimpan path file gambar di SQLite lebih disarankan daripada menyimpan byte gambar mentah (BLOB).

<details>
<summary>Lihat solusi</summary>

1. **Performa dan ukuran database**: ukuran file database tetap kecil sehingga query list dan backup jauh lebih cepat.
2. **Kompatibilitas dengan widget Flutter**: `Image.file(File(path))` langsung membaca file dari disk dengan caching bawaan Flutter tanpa perlu memuat seluruh byte gambar ke memori saat query daftar.

</details>

## Ringkasan

- Gunakan `Future` dan `async`/`await` untuk operasi I/O, dan simpan `Future` di state agar tidak dijalankan ulang setiap `build()`.
- Simpan file gambar secara fisik di storage aplikasi, lalu simpan metadata dan `image_path` di SQLite (`sqflite`).
- Model data dengan `toMap()`, `fromMap()`, dan `copyWith()` membuat kode CRUD rapi dan minim bug.

Lanjut ke [Mengambil dan Menyimpan Gambar dengan image_picker dan path_provider](/blog/flutter-dasar-06-image-picker-file).
