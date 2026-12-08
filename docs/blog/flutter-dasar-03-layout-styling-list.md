---
title: "Layout, Styling, dan ListView di Flutter"
---

# Layout, Styling, dan ListView di Flutter

Aplikasi yang enak dipakai bergantung pada tata letak yang rapi, jarak yang konsisten, dan daftar item yang mulus saat di-scroll. Di bagian ini kita mempelajari widget layout inti (`Row`, `Column`, `Expanded`, `Stack`), cara menampilkan gambar, serta `ListView.builder` dan `GridView.builder` untuk daftar data dinamis.

## Widget Layout Inti: `Row`, `Column`, `Expanded`, dan `Padding`

Aturan paling penting di Flutter layout adalah: **Constraints go down. Sizes go up. Parent sets position.**

- **`Column`**: menyusun anak secara vertikal.
- **`Row`**: menyusun anak secara horizontal.
- **`Padding` & `SizedBox`**: mengatur jarak dalam dan spasi antar widget.
- **`Expanded`**: membuat anak mengambil sisa ruang yang tersedia (penting agar teks panjang di dalam `Row` tidak overflow).
- **`Stack`**: menumpuk widget (misalnya menaruh tombol hapus di pojok kanan atas gambar).

Contoh kartu item sederhana:

```dart
import 'package:flutter/material.dart';

class PhotoCardPreview extends StatelessWidget {
  final String title;
  final String subtitle;

  const PhotoCardPreview({
    super.key,
    required this.title,
    required this.subtitle,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Row(
          children: [
            const CircleAvatar(
              radius: 24,
              child: Icon(Icons.image),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: Theme.of(context).textTheme.titleMedium,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    subtitle,
                    style: Theme.of(context).textTheme.bodySmall,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                  ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right),
          ],
        ),
      ),
    );
  }
}
```

## Menampilkan Gambar di Flutter

Flutter menyediakan beberapa konstruktor `Image` sesuai sumber file:

- **`Image.asset('assets/images/contoh.png')`**: gambar lokal yang dibundel di proyek (wajib didaftarkan di bagian `flutter.assets` dalam `pubspec.yaml`).
- **`Image.network('https://...')`**: gambar dari URL internet.
- **`Image.file(File(path))`**: gambar dari penyimpanan lokal perangkat (inilah yang nanti kita pakai di aplikasi CRUD Image!).

Bungkus gambar dengan `ClipRRect` dan `BoxFit.cover` agar sudutnya membulat rapi tanpa distorsi rasio:

```dart
ClipRRect(
  borderRadius: BorderRadius.circular(12),
  child: Image.network(
    'https://picsum.photos/400/240',
    height: 160,
    width: double.infinity,
    fit: BoxFit.cover,
    errorBuilder: (context, error, stackTrace) {
      return Container(
        height: 160,
        color: Colors.grey.shade200,
        alignment: Alignment.center,
        child: const Icon(Icons.broken_image, size: 40),
      );
    },
  ),
)
```

## Daftar Dinamis dengan `ListView.builder` dan `GridView.builder`

Jika item banyak atau dinamis, selalu gunakan `.builder` alih-alih membuat seluruh widget sekaligus, karena `.builder` hanya merender item yang sedang terlihat di layar (lazy rendering):

```dart
import 'package:flutter/material.dart';

class GalleryListExample extends StatelessWidget {
  final List<String> titles;

  const GalleryListExample({super.key, required this.titles});

  @override
  Widget build(BuildContext context) {
    if (titles.isEmpty) {
      return const Center(child: Text('Belum ada foto tersimpan.'));
    }

    return ListView.builder(
      padding: const EdgeInsets.symmetric(vertical: 8),
      itemCount: titles.length,
      itemBuilder: (context, index) {
        final item = titles[index];
        return ListTile(
          leading: const Icon(Icons.photo),
          title: Text(item),
          subtitle: Text('Item ke-${index + 1}'),
        );
      },
    );
  }
}
```

Untuk tampilan galeri 2 kolom, gunakan `GridView.builder` dengan `SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, crossAxisSpacing: 12, mainAxisSpacing: 12)`.

## Referensi Dokumentasi Resmi

- [Memahami Layout dan Constraints Flutter](https://docs.flutter.dev/ui/layout/constraints)
- [Panduan Membangun Layout](https://docs.flutter.dev/ui/layout)
- [Asset dan Gambar di Flutter](https://docs.flutter.dev/ui/assets/assets-and-images)
- [Cookbook: Long Lists (`ListView.builder`)](https://docs.flutter.dev/cookbook/lists/long-lists)
- [Cookbook: Tema dan Styling](https://docs.flutter.dev/cookbook/design/themes)

## Challenge

### Challenge 1: Grid Galeri 2 Kolom

Buat widget `SimplePhotoGrid` yang menerima `List<String> imageUrls` dan menampilkannya dalam `GridView.builder` 2 kolom dengan sudut membulat `12`.

<details>
<summary>Lihat solusi</summary>

```dart
import 'package:flutter/material.dart';

class SimplePhotoGrid extends StatelessWidget {
  final List<String> imageUrls;

  const SimplePhotoGrid({super.key, required this.imageUrls});

  @override
  Widget build(BuildContext context) {
    return GridView.builder(
      padding: const EdgeInsets.all(16),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        crossAxisSpacing: 12,
        mainAxisSpacing: 12,
      ),
      itemCount: imageUrls.length,
      itemBuilder: (context, index) {
        return ClipRRect(
          borderRadius: BorderRadius.circular(12),
          child: Image.network(
            imageUrls[index],
            fit: BoxFit.cover,
          ),
        );
      },
    );
  }
}
```

</details>

### Challenge 2: Badge Label di Atas Gambar dengan `Stack`

Gunakan `Stack` dan `Positioned` untuk menampilkan label kategori (misalnya `Favorit`) di pojok kiri atas sebuah gambar.

<details>
<summary>Lihat solusi</summary>

```dart
Stack(
  children: [
    ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: Image.network(
        'https://picsum.photos/400/240',
        height: 180,
        width: double.infinity,
        fit: BoxFit.cover,
      ),
    ),
    Positioned(
      top: 12,
      left: 12,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(
          color: Colors.black54,
          borderRadius: BorderRadius.circular(20),
        ),
        child: const Text(
          'Favorit',
          style: TextStyle(color: Colors.white, fontSize: 12),
        ),
      ),
    ),
  ],
)
```

</details>

## Ringkasan

- `Row`, `Column`, `Padding`, `Expanded`, dan `Stack` adalah fondasi hampir semua layout Flutter.
- Gunakan `Image.asset`, `Image.network`, atau `Image.file` bersama `BoxFit.cover` dan `errorBuilder`.
- Gunakan `ListView.builder` atau `GridView.builder` untuk daftar dinamis agar performa tetap ringan.

Lanjut ke [Navigasi Antar Halaman, Form, dan Validasi Input](/blog/flutter-dasar-04-navigasi-form-validasi).
