---
title: "Pengenalan Flutter: Install, Setup, dan Aplikasi Pertama"
---

# Pengenalan Flutter: Install, Setup, dan Aplikasi Pertama

Flutter adalah UI toolkit open source dari Google untuk membangun aplikasi mobile (Android dan iOS), web, hingga desktop dari satu basis kode menggunakan bahasa **Dart**. Di bagian pertama seri zero to hero ini, kita akan menyiapkan environment Flutter, memahami struktur proyek, dan menjalankan aplikasi pertama sebagai fondasi menuju aplikasi CRUD Image di akhir seri.

## Kenapa Memilih Flutter?

Beberapa alasan Flutter banyak dipakai untuk pengembangan aplikasi modern:

- **Satu codebase untuk banyak platform**: kode UI dan logika bisnis bisa dijalankan di Android, iOS, web, dan desktop.
- **Performa tinggi**: dikompilasi ke kode native dan merender UI langsung menggunakan rendering engine sendiri (Impeller/Skia).
- **Hot Reload cepat**: perubahan tampilan langsung terlihat dalam hitungan milidetik tanpa mereset state aplikasi.
- **Ekosistem kaya**: ribuan package siap pakai tersedia di [pub.dev](https://pub.dev/), termasuk untuk kamera, galeri, database lokal, dan HTTP.

## Install Flutter dan Cek dengan `flutter doctor`

Ikuti panduan instalasi resmi sesuai sistem operasi kamu (Windows, macOS, atau Linux) di [Dokumentasi Install Flutter](https://docs.flutter.dev/get-started/install).

Ringkasan kebutuhan utama:

1. **Flutter SDK** (pastikan folder `flutter/bin` masuk ke `PATH`).
2. **Editor**: VS Code (dengan ekstensi Flutter & Dart) atau Android Studio.
3. **Android Toolchain**: Android Studio + Android SDK + Emulator (atau HP Android dengan USB Debugging aktif).
4. **iOS Toolchain** (khusus macOS): Xcode dan CocoaPods.

Setelah instalasi selesai, jalankan perintah pemeriksaan:

```bash
flutter doctor
```

Jika lisensi Android belum disetujui, jalankan:

```bash
flutter doctor --android-licenses
```

Pastikan minimal bagian `Flutter`, `Android toolchain`, dan editor yang kamu pakai bertanda centang hijau.

## Membuat dan Menjalankan Proyek Pertama

Buat proyek Flutter baru lewat terminal:

```bash
flutter create belajar_flutter
cd belajar_flutter
flutter run
```

Cek daftar perangkat atau emulator yang tersedia:

```bash
flutter devices
```

Saat aplikasi berjalan di mode debug:

- Tekan `r` di terminal untuk **Hot Reload** (menerapkan perubahan UI cepat tanpa mereset state).
- Tekan `R` untuk **Hot Restart** (memulai ulang aplikasi dan mereset state).
- Tekan `q` untuk berhenti.

## Struktur Proyek Flutter

Struktur folder penting pada proyek baru:

```text
belajar_flutter/
├── android/          # Konfigurasi native Android (Gradle, AndroidManifest.xml)
├── ios/              # Konfigurasi native iOS (Info.plist, Podfile)
├── lib/
│   └── main.dart     # Titik masuk utama aplikasi Dart/Flutter
├── test/             # Unit & widget test
└── pubspec.yaml      # Metadata proyek, dependency package, dan daftar asset
```

File yang paling sering kamu sentuh di awal adalah `lib/main.dart` untuk menulis kode UI dan `pubspec.yaml` untuk menambahkan package seperti `image_picker` atau `sqflite`.

Contoh `lib/main.dart` minimal:

```dart
import 'package:flutter/material.dart';

void main() {
  runApp(const MyApp());
}

class MyApp extends StatelessWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Belajar Flutter',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: Colors.indigo),
        useMaterial3: true,
      ),
      home: const Scaffold(
        body: Center(
          child: Text('Halo, Flutter!'),
        ),
      ),
    );
  }
}
```

## Referensi Dokumentasi Resmi

- [Panduan Instalasi Flutter](https://docs.flutter.dev/get-started/install)
- [Codelab Aplikasi Flutter Pertama](https://docs.flutter.dev/get-started/codelab)
- [Dokumentasi Bahasa Dart](https://dart.dev/language)
- [Mengenal `pubspec.yaml` dan Package](https://docs.flutter.dev/packages-and-plugins/using-packages)

## Challenge

### Challenge 1: Verifikasi Environment dan Buat Proyek

Jalankan `flutter doctor`, buat proyek baru bernama `galeri_catatan`, lalu jalankan di emulator atau perangkat fisik.

<details>
<summary>Lihat solusi</summary>

```bash
flutter doctor
flutter create galeri_catatan
cd galeri_catatan
flutter devices
flutter run
```

Pastikan aplikasi demo counter bawaan Flutter muncul tanpa error.

</details>

### Challenge 2: Ganti Halaman Awal dengan AppBar

Ubah `lib/main.dart` agar menampilkan `AppBar` berjudul `Galeri Catatan` dan teks di tengah layar bertuliskan `Siap belajar Flutter dari nol!`.

<details>
<summary>Lihat solusi</summary>

```dart
import 'package:flutter/material.dart';

void main() {
  runApp(const GaleriApp());
}

class GaleriApp extends StatelessWidget {
  const GaleriApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'Galeri Catatan',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: Colors.indigo),
        useMaterial3: true,
      ),
      home: Scaffold(
        appBar: AppBar(title: const Text('Galeri Catatan')),
        body: const Center(
          child: Text('Siap belajar Flutter dari nol!'),
        ),
      ),
    );
  }
}
```

</details>

## Ringkasan

- Flutter memakai bahasa Dart untuk membangun aplikasi lintas platform dari satu codebase.
- `flutter doctor` membantu mengecek kesiapan SDK, emulator, dan toolchain.
- `lib/main.dart` adalah titik masuk aplikasi, sedangkan `pubspec.yaml` mengelola dependency dan asset.
- Hot Reload (`r`) mempercepat iterasi UI saat development.

Lanjut ke [Dasar Dart, Widget Tree, dan Stateless vs Stateful](/blog/flutter-dasar-02-dart-widget-dasar).
