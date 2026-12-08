---
title: "Mengambil dan Menyimpan Gambar dengan image_picker dan path_provider"
---

# Mengambil dan Menyimpan Gambar dengan image_picker dan path_provider

Agar aplikasi CRUD Image benar-benar bisa memilih foto dari galeri atau mengambil foto dari kamera, kita menggunakan plugin resmi **`image_picker`**. Selain memilih gambar, hal penting yang sering terlewat oleh pemula adalah **menyalin file dari folder cache sementara ke direktori permanen** memakai `path_provider` supaya gambar tidak tiba-tiba hilang saat sistem membersihkan cache.

## Install `image_picker` dan Konfigurasi Izin Platform

Tambahkan plugin `image_picker` dan `path_provider`:

```bash
flutter pub add image_picker path_provider path
```

**Konfigurasi Android:**
Di Android 13+ (API 33+), `image_picker` versi terbaru memakai Android Photo Picker bawaan sistem, sehingga kamu tidak perlu izin `READ_EXTERNAL_STORAGE` untuk galeri. Untuk kamera, izin standar sudah ditangani plugin. Pastikan `minSdk` di `android/app/build.gradle.kts` (atau `build.gradle`) minimal `21`.

**Konfigurasi iOS (`ios/Runner/Info.plist`):**
Tambahkan keterangan penggunaan galeri dan kamera agar aplikasi tidak crash saat membuka picker di iOS:

```xml
<key>NSPhotoLibraryUsageDescription</key>
<string>Aplikasi memerlukan akses galeri untuk memilih foto catatan.</string>
<key>NSCameraUsageDescription</key>
<string>Aplikasi memerlukan akses kamera untuk mengambil foto baru.</string>
```

Selalu cek catatan konfigurasi terbaru di halaman resmi [pub.dev/packages/image_picker](https://pub.dev/packages/image_picker).

## Memilih Gambar dari Galeri atau Kamera

Gunakan `ImagePicker().pickImage(...)` untuk mengambil foto, dan manfaatkan parameter `maxWidth` serta `imageQuality` agar ukuran file tidak terlalu besar:

```dart
import 'package:image_picker/image_picker.dart';

Future<XFile?> pickPhoto(ImageSource source) async {
  final picker = ImagePicker();
  return picker.pickImage(
    source: source,
    maxWidth: 1280,
    imageQuality: 85,
  );
}
```

Jika pengguna menekan tombol batal di galeri/kamera, `pickImage` mengembalikan `null`. Selalu cek `if (picked == null) return;` sebelum memproses lebih lanjut.

## Menyalin Gambar ke Direktori Permanen dan Menghapus File Lama

File `XFile` dari `image_picker` awalnya tersimpan di folder cache sementara OS. Agar foto aman disimpan jangka panjang (dan bisa dibersihkan saat item diedit/dihapus), buat service `lib/services/image_storage.dart`:

```dart
import 'dart:io';
import 'package:image_picker/image_picker.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

class ImageStorage {
  /// Menyalin gambar yang dipilih ke direktori permanen aplikasi.
  static Future<String> saveImage(XFile pickedFile) async {
    final appDir = await getApplicationDocumentsDirectory();
    final photosDir = Directory(p.join(appDir.path, 'photos'));

    if (!await photosDir.exists()) {
      await photosDir.create(recursive: true);
    }

    final ext = p.extension(pickedFile.path).isEmpty
        ? '.jpg'
        : p.extension(pickedFile.path);
    final fileName = 'img_${DateTime.now().millisecondsSinceEpoch}$ext';
    final savedPath = p.join(photosDir.path, fileName);

    final savedFile = await File(pickedFile.path).copy(savedPath);
    return savedFile.path;
  }

  /// Menghapus file gambar lama dari disk jika masih ada.
  static Future<void> deleteImage(String imagePath) async {
    final file = File(imagePath);
    if (await file.exists()) {
      await file.delete();
    }
  }
}
```

Dengan helper ini:

- Saat **Create**: panggil `ImageStorage.saveImage(picked)` lalu simpan `savedPath` ke SQLite.
- Saat **Update** gambar: simpan gambar baru dulu, update database, lalu panggil `ImageStorage.deleteImage(oldPath)` agar tidak meninggalkan file yatim (orphan file).
- Saat **Delete** item: hapus baris di database dan hapus file gambar di disk.

## Menampilkan Preview dengan `Image.file`

Untuk menampilkan gambar yang sudah disimpan di perangkat, gunakan `Image.file(File(imagePath))` lengkap dengan fallback jika file tidak ditemukan:

```dart
Widget buildPhotoPreview(String? path) {
  if (path == null || path.isEmpty) {
    return Container(
      height: 200,
      width: double.infinity,
      decoration: BoxDecoration(
        color: Colors.grey.shade200,
        borderRadius: BorderRadius.circular(12),
      ),
      alignment: Alignment.center,
      child: const Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.add_photo_alternate_outlined, size: 48),
          SizedBox(height: 8),
          Text('Belum ada gambar dipilih'),
        ],
      ),
    );
  }

  return ClipRRect(
    borderRadius: BorderRadius.circular(12),
    child: Image.file(
      File(path),
      height: 200,
      width: double.infinity,
      fit: BoxFit.cover,
      errorBuilder: (_, __, ___) => Container(
        height: 200,
        color: Colors.grey.shade200,
        alignment: Alignment.center,
        child: const Icon(Icons.broken_image, size: 48),
      ),
    ),
  );
}
```

## Referensi Dokumentasi Resmi

- [Plugin `image_picker` di pub.dev](https://pub.dev/packages/image_picker)
- [Plugin `path_provider` di pub.dev](https://pub.dev/packages/path_provider)
- [Cookbook: Membaca dan Menulis File Lokal](https://docs.flutter.dev/cookbook/persistence/reading-writing-files)
- [API Reference: `Image.file`](https://api.flutter.dev/flutter/widgets/Image/Image.file.html)

## Challenge

### Challenge 1: Bottom Sheet Pilihan Sumber Foto

Buat fungsi `showImageSourcePicker(BuildContext context)` menggunakan `showModalBottomSheet<ImageSource>` agar pengguna bisa memilih antara `Galeri` dan `Kamera`.

<details>
<summary>Lihat solusi</summary>

```dart
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

Future<ImageSource?> showImageSourcePicker(BuildContext context) {
  return showModalBottomSheet<ImageSource>(
    context: context,
    builder: (ctx) => SafeArea(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ListTile(
            leading: const Icon(Icons.photo_library),
            title: const Text('Pilih dari Galeri'),
            onTap: () => Navigator.pop(ctx, ImageSource.gallery),
          ),
          ListTile(
            leading: const Icon(Icons.camera_alt),
            title: const Text('Ambil dari Kamera'),
            onTap: () => Navigator.pop(ctx, ImageSource.camera),
          ),
        ],
      ),
    ),
  );
}
```

</details>

### Challenge 2: Batasi Ukuran Gambar saat Pick

Ubah fungsi `pickPhoto` agar gambar yang dipilih punya lebar maksimum `800px` dan kualitas kompresi `75`.

<details>
<summary>Lihat solusi</summary>

```dart
Future<XFile?> pickPhoto(ImageSource source) async {
  final picker = ImagePicker();
  return picker.pickImage(
    source: source,
    maxWidth: 800,
    imageQuality: 75,
  );
}
```

</details>

## Ringkasan

- `image_picker` memudahkan pemilihan gambar dari galeri maupun kamera dengan opsi resize/kompresi bawaan.
- Salin file hasil picker ke `getApplicationDocumentsDirectory()` memakai `path_provider` agar file bersifat permanen.
- Bersihkan file lama saat foto diganti atau dihapus supaya penyimpanan perangkat tetap rapi.

Lanjut ke [Proyek Zero to Hero: Aplikasi CRUD Image Sederhana](/blog/flutter-dasar-07-crud-image-app).
