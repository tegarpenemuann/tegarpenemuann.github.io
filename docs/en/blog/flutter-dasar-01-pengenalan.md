---
title: "Getting Started with Flutter: Install, Setup, and Your First App"
---

# Getting Started with Flutter: Install, Setup, and Your First App

Flutter is Google's open-source UI toolkit for building mobile (Android and iOS), web, and desktop applications from a single codebase using **Dart**. In part one of this zero-to-hero series, you will set up your Flutter environment, explore the project layout, and run your first app as the foundation for our CRUD Image app later in the series.

## Why Choose Flutter?

Key reasons developers pick Flutter for modern apps:

- **Single codebase across platforms**: share UI and business logic across Android, iOS, web, and desktop.
- **High performance**: compiles to native code and renders UI directly with its own rendering engine (Impeller/Skia).
- **Fast Hot Reload**: preview UI updates in milliseconds without losing current app state.
- **Rich ecosystem**: thousands of maintained packages live on [pub.dev](https://pub.dev/), including camera, gallery, local databases, and HTTP clients.

## Installing Flutter and Checking with `flutter doctor`

Follow the official installation guide for your OS (Windows, macOS, or Linux) at [Flutter Install Docs](https://docs.flutter.dev/get-started/install).

Core prerequisites:

1. **Flutter SDK** (ensure `flutter/bin` is added to your `PATH`).
2. **Editor**: VS Code (with the Flutter & Dart extensions) or Android Studio.
3. **Android Toolchain**: Android Studio + Android SDK + Emulator (or a physical Android phone with USB Debugging enabled).
4. **iOS Toolchain** (macOS only): Xcode and CocoaPods.

After installation, run the diagnostic command:

```bash
flutter doctor
```

If Android SDK licenses are not yet accepted, run:

```bash
flutter doctor --android-licenses
```

Make sure at least `Flutter`, `Android toolchain`, and your editor show green checkmarks.

## Creating and Running Your First Project

Create a new Flutter project from the terminal:

```bash
flutter create belajar_flutter
cd belajar_flutter
flutter run
```

Check connected devices and emulators:

```bash
flutter devices
```

While running in debug mode:

- Press `r` in the terminal for **Hot Reload** (applies UI changes quickly without resetting state).
- Press `R` for **Hot Restart** (restarts the app and resets state).
- Press `q` to quit.

## Flutter Project Structure

Important files and folders in a fresh project:

```text
belajar_flutter/
├── android/          # Native Android config (Gradle, AndroidManifest.xml)
├── ios/              # Native iOS config (Info.plist, Podfile)
├── lib/
│   └── main.dart     # Main Dart/Flutter entry point
├── test/             # Unit & widget tests
└── pubspec.yaml      # Project metadata, dependencies, and assets
```

You will spend most of your time in `lib/main.dart` for application code and `pubspec.yaml` for registering packages like `image_picker` and `sqflite`.

Minimal `lib/main.dart` example:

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
      title: 'Learn Flutter',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: Colors.indigo),
        useMaterial3: true,
      ),
      home: const Scaffold(
        body: Center(
          child: Text('Hello, Flutter!'),
        ),
      ),
    );
  }
}
```

## Official Documentation

- [Flutter Installation Guide](https://docs.flutter.dev/get-started/install)
- [Write Your First Flutter App Codelab](https://docs.flutter.dev/get-started/codelab)
- [Dart Language Documentation](https://dart.dev/language)
- [Using Packages & `pubspec.yaml`](https://docs.flutter.dev/packages-and-plugins/using-packages)

## Challenges

### Challenge 1: Verify Setup and Create a Project

Run `flutter doctor`, scaffold a new project named `galeri_catatan`, and run it on an emulator or physical device.

<details>
<summary>Show solution</summary>

```bash
flutter doctor
flutter create galeri_catatan
cd galeri_catatan
flutter devices
flutter run
```

Confirm the default Flutter counter demo launches without errors.

</details>

### Challenge 2: Replace the Home Screen with an AppBar

Update `lib/main.dart` so it displays an `AppBar` titled `Photo Notes` and centered text reading `Ready to learn Flutter from scratch!`.

<details>
<summary>Show solution</summary>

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
      title: 'Photo Notes',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: Colors.indigo),
        useMaterial3: true,
      ),
      home: Scaffold(
        appBar: AppBar(title: const Text('Photo Notes')),
        body: const Center(
          child: Text('Ready to learn Flutter from scratch!'),
        ),
      ),
    );
  }
}
```

</details>

## Summary

- Flutter uses Dart to build cross-platform apps from one codebase.
- `flutter doctor` verifies your SDK, emulators, and platform toolchains.
- `lib/main.dart` is your entry point, while `pubspec.yaml` manages dependencies and assets.
- Hot Reload (`r`) keeps UI iteration fast during development.

Next: [Dart Basics, Widget Tree, and Stateless vs Stateful](/en/blog/flutter-dasar-02-dart-widget-dasar).
