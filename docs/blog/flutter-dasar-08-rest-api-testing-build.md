---
title: "Upload Gambar ke REST API, Debugging, Testing, dan Build Release"
---

# Upload Gambar ke REST API, Debugging, Testing, dan Build Release

Setelah aplikasi CRUD Image lokal berjalan lancar, langkah berikutnya menuju level produksi adalah memahami cara mengirim gambar ke server backend (REST API), melakukan debugging dengan Flutter DevTools, menulis widget test dasar, dan membangun paket release APK/App Bundle.

## Upload Gambar ke REST API dengan `http.MultipartRequest`

Jika kamu ingin menyinkronkan foto ke backend (misalnya Go, Node.js/Express, atau Laravel), gunakan package resmi [`http`](https://pub.dev/packages/http) dengan `MultipartRequest`:

```bash
flutter pub add http
```

Contoh fungsi upload file gambar beserta field teks:

```dart
import 'dart:convert';
import 'package:http/http.dart' as http;

Future<Map<String, dynamic>> uploadPhoto({
  required String endpointUrl,
  required String title,
  required String description,
  required String filePath,
  String? bearerToken,
}) async {
  final request = http.MultipartRequest('POST', Uri.parse(endpointUrl));

  if (bearerToken != null) {
    request.headers['Authorization'] = 'Bearer $bearerToken';
  }

  request.fields['title'] = title;
  request.fields['description'] = description;
  request.files.add(
    await http.MultipartFile.fromPath('image', filePath),
  );

  final streamedResponse = await request.send();
  final response = await http.Response.fromStream(streamedResponse);

  if (response.statusCode < 200 || response.statusCode >= 300) {
    throw Exception('Upload gagal (${response.statusCode}): ${response.body}');
  }

  return jsonDecode(response.body) as Map<String, dynamic>;
}
```

Untuk proyek dengan kebutuhan interceptor token, progress upload, atau cancel request, package [`dio`](https://pub.dev/packages/dio) juga banyak dipakai di ekosistem Flutter.

## Debugging dengan Flutter DevTools dan `flutter analyze`

Gunakan tooling bawaan Flutter untuk menjaga kualitas kode sebelum dirilis:

```bash
# Static analysis (menangkap warning, unused import, bug tipe)
flutter analyze

# Format seluruh file Dart sesuai standar resmi
dart format .
```

Saat aplikasi berjalan di debug mode, buka **Flutter DevTools** dari VS Code atau Android Studio untuk:

- **Widget Inspector**: melihat pohon widget dan mencari penyebab layout overflow.
- **Network Tab**: memeriksa payload dan status HTTP request.
- **Performance / Memory Tab**: memastikan scroll gambar tetap mulus di 60/120 fps tanpa kebocoran memori.

Gunakan `debugPrint(...)` alih-alih `print(...)` agar log panjang tidak terpotong di konsol Android.

## Widget Test Dasar dengan `flutter test`

Flutter menyediakan framework testing bawaan (`flutter_test`) untuk memverifikasi perilaku UI secara otomatis. Contoh `test/photo_item_test.dart`:

```dart
import 'package:flutter_test/flutter_test.dart';
import 'package:crud_image_app/models/photo_item.dart';

void main() {
  test('PhotoItem toMap dan fromMap mempertahankan seluruh field', () {
    const item = PhotoItem(
      id: 7,
      title: 'Kopi Pagi',
      description: 'Catatan santai',
      imagePath: '/photos/kopi.jpg',
      createdAt: '2026-12-08T08:00:00Z',
    );

    final restored = PhotoItem.fromMap(item.toMap());

    expect(restored.id, 7);
    expect(restored.title, 'Kopi Pagi');
    expect(restored.description, 'Catatan santai');
    expect(restored.imagePath, '/photos/kopi.jpg');
  });
}
```

Jalankan seluruh test dengan:

```bash
flutter test
```

## Build Release untuk Android dan iOS

Jangan pernah mendistribusikan build debug ke pengguna karena ukurannya besar dan performanya lebih lambat. Gunakan mode `--release`:

```bash
# APK untuk uji coba langsung di perangkat Android
flutter build apk --release

# Android App Bundle (format wajib untuk Google Play Store)
flutter build appbundle --release

# Build iOS (khusus macOS dengan Xcode)
flutter build ipa --release
```

Checklist penting sebelum rilis ke Play Store / App Store:

- Ubah `applicationId` (Android) dan `Bundle Identifier` (iOS) agar unik.
- Naikkan versi di `pubspec.yaml` (`version: 1.0.0+1` -> nama versi + build number).
- Siapkan signing keystore Android (jangan pernah commit file `.jks` atau `key.properties` ke repository publik!).
- Pastikan app icon dan splash screen sudah terpasang rapi.

## Referensi Dokumentasi Resmi

- [Cookbook: Fetch Data & Networking di Flutter](https://docs.flutter.dev/cookbook/networking/fetch-data)
- [Package `http` di pub.dev](https://pub.dev/packages/http)
- [Panduan Flutter DevTools](https://docs.flutter.dev/tools/devtools)
- [Panduan Testing di Flutter](https://docs.flutter.dev/testing/overview)
- [Build dan Release Android](https://docs.flutter.dev/deployment/android)
- [Build dan Release iOS](https://docs.flutter.dev/deployment/ios)

## Challenge

### Challenge 1: Jalankan Audit Kualitas Kode

Jalankan `dart format .`, `flutter analyze`, dan `flutter test` di proyek `crud_image_app` kamu lalu perbaiki semua warning yang muncul.

<details>
<summary>Lihat solusi</summary>

```bash
dart format .
flutter analyze
flutter test
```

Pastikan `flutter analyze` melaporkan `No issues found!` dan seluruh test berstatus `All tests passed!`.

</details>

### Challenge 2: Build APK Release

Bangun file APK release untuk proyek `crud_image_app` dan cek lokasi hasil file APK-nya.

<details>
<summary>Lihat solusi</summary>

```bash
flutter build apk --release
```

File output secara default berada di:

```text
build/app/outputs/flutter-apk/app-release.apk
```

</details>

## Ringkasan

- Gunakan `http.MultipartRequest` (atau `dio`) untuk mengunggah file gambar dari perangkat ke backend REST API.
- Biasakan menjalankan `dart format`, `flutter analyze`, dan `flutter test` sebelum rilis.
- Gunakan `flutter build apk --release` atau `flutter build appbundle --release` untuk distribusi produksi.

Lanjut ke praktik integrasi fullstack bersama backend Go di [Integrasi API Go: Dio Client, Secure Storage, dan Auto Refresh Token JWT](/blog/flutter-dasar-09-dio-jwt-refresh-storage).
