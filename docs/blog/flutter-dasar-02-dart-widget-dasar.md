---
title: "Dasar Dart, Widget Tree, dan Stateless vs Stateful"
---

# Dasar Dart, Widget Tree, dan Stateless vs Stateful

Sebelum menyusun tampilan yang kompleks, kamu perlu memahami dua pondasi utama Flutter: sintaks dasar **Dart** (terutama null safety dan class) serta konsep **Widget** sebagai penyusun seluruh antarmuka. Di bagian ini kita membedah perbedaan `StatelessWidget` dan `StatefulWidget` beserta cara kerja `setState`.

## Dasar Dart yang Wajib Dikuasai untuk Flutter

Dart bertipe statis dengan **sound null safety**, artinya variabel tidak boleh bernilai `null` kecuali kamu menandainya secara eksplisit dengan `?`:

```dart
void contohDart() {
  // Non-nullable: wajib punya nilai
  String title = 'Catatan Liburan';
  final int year = 2026;
  const String appName = 'Galeri Foto';

  // Nullable: boleh null
  String? imagePath;
  final displayPath = imagePath ?? 'Belum ada gambar';

  // List dan Map bertipe
  final List<String> tags = ['flutter', 'dart'];
  final Map<String, dynamic> row = {
    'id': 1,
    'title': title,
    'year': year,
  };

  print('$appName: $displayPath, tags=${tags.length}, row=$row');
}
```

Class model dengan named parameter `required` sangat sering dipakai di Flutter:

```dart
class PhotoNote {
  final String id;
  final String title;
  final String? imagePath;

  const PhotoNote({
    required this.id,
    required this.title,
    this.imagePath,
  });
}
```

Pelajari lebih lanjut di [Tour Bahasa Dart](https://dart.dev/language) dan [Panduan Null Safety](https://dart.dev/null-safety).

## Konsep Widget Tree

Di Flutter, hampir semua hal di layar adalah **Widget**: teks, tombol, padding, tata letak, hingga tema. Widget disusun secara bersarang membentuk pohon (**Widget Tree**):

```text
MaterialApp
 └── Scaffold
      ├── AppBar
      │    └── Text('Profil')
      └── Center
           └── Column
                ├── Icon(Icons.photo_library)
                └── Text('Halo Flutter')
```

Gunakan kata kunci `const` pada widget yang tidak berubah agar Flutter tidak perlu membangun ulang objek widget tersebut setiap kali layar diperbarui.

## `StatelessWidget` vs `StatefulWidget`

Pilih jenis widget berdasarkan apakah tampilan perlu berubah secara dinamis:

- **`StatelessWidget`**: tidak menyimpan state internal yang berubah sendiri. Tampilannya hanya bergantung pada parameter constructor (seperti label badge, kartu statis, atau header).
- **`StatefulWidget`**: memiliki objek `State<T>` yang bisa menyimpan data berubah (seperti counter, input form, atau daftar gambar yang ditambah/dihapus).

Contoh `StatefulWidget` dengan `setState`:

```dart
import 'package:flutter/material.dart';

class LikeButton extends StatefulWidget {
  const LikeButton({super.key});

  @override
  State<LikeButton> createState() => _LikeButtonState();
}

class _LikeButtonState extends State<LikeButton> {
  int _likes = 0;
  bool _isLiked = false;

  void _toggleLike() {
    setState(() {
      _isLiked = !_isLiked;
      _likes += _isLiked ? 1 : -1;
    });
  }

  @override
  Widget build(BuildContext context) {
    return ElevatedButton.icon(
      onPressed: _toggleLike,
      icon: Icon(_isLiked ? Icons.favorite : Icons.favorite_border),
      label: Text('Suka ($_likes)'),
    );
  }
}
```

Setiap kali `setState(...)` dipanggil, Flutter menandai widget tersebut kotor (dirty) lalu memanggil ulang method `build` dengan nilai state terbaru.

## Referensi Dokumentasi Resmi

- [Pengenalan Widget di Flutter](https://docs.flutter.dev/ui/widgets-intro)
- [Menambahkan Interaktivitas (`StatefulWidget`)](https://docs.flutter.dev/ui/interactivity)
- [Katalog Widget Flutter](https://docs.flutter.dev/ui/widgets)
- [Sound Null Safety di Dart](https://dart.dev/null-safety)

## Challenge

### Challenge 1: Model `PhotoNote` dengan `copyWith`

Tambahkan method `copyWith` pada class `PhotoNote` agar kamu bisa membuat salinan objek baru dengan sebagian field yang diperbarui tanpa memutasi objek lama.

<details>
<summary>Lihat solusi</summary>

```dart
class PhotoNote {
  final String id;
  final String title;
  final String? imagePath;

  const PhotoNote({
    required this.id,
    required this.title,
    this.imagePath,
  });

  PhotoNote copyWith({
    String? title,
    String? imagePath,
  }) {
    return PhotoNote(
      id: id,
      title: title ?? this.title,
      imagePath: imagePath ?? this.imagePath,
    );
  }
}
```

</details>

### Challenge 2: Widget Toggle Status Favorit

Buat `StatefulWidget` bernama `StatusToggle` yang menampilkan teks `Status: Draft` atau `Status: Dipublikasikan` dan sebuah tombol untuk mengganti statusnya.

<details>
<summary>Lihat solusi</summary>

```dart
import 'package:flutter/material.dart';

class StatusToggle extends StatefulWidget {
  const StatusToggle({super.key});

  @override
  State<StatusToggle> createState() => _StatusToggleState();
}

class _StatusToggleState extends State<StatusToggle> {
  bool _published = false;

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text('Status: ${_published ? 'Dipublikasikan' : 'Draft'}'),
        const SizedBox(height: 12),
        FilledButton(
          onPressed: () {
            setState(() {
              _published = !_published;
            });
          },
          child: Text(_published ? 'Jadikan Draft' : 'Publikasikan'),
        ),
      ],
    );
  }
}
```

</details>

## Ringkasan

- Dart menerapkan null safety: tandai nilai yang boleh kosong dengan `?` dan beri nilai cadangan dengan `??`.
- Seluruh UI Flutter tersusun sebagai Widget Tree.
- Gunakan `StatelessWidget` untuk tampilan statis dan `StatefulWidget` + `setState` untuk tampilan yang berubah oleh interaksi.

Lanjut ke [Layout, Styling, dan ListView di Flutter](/blog/flutter-dasar-03-layout-styling-list).
