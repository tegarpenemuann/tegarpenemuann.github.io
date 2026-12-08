---
title: "Uploading Images to REST APIs, Debugging, Testing, and Release Build"
---

# Uploading Images to REST APIs, Debugging, Testing, and Release Build

Once your local CRUD Image app works smoothly, the next step toward production readiness is knowing how to upload images to a backend REST API, debug with Flutter DevTools, write automated tests, and ship release APK/App Bundle builds.

## Uploading Images to a REST API with `http.MultipartRequest`

When you want to sync photos to a backend (such as Go, Node.js/Express, or Laravel), use the official [`http`](https://pub.dev/packages/http) package with `MultipartRequest`:

```bash
flutter pub add http
```

Example upload function sending an image file along with text fields:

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
    throw Exception('Upload failed (${response.statusCode}): ${response.body}');
  }

  return jsonDecode(response.body) as Map<String, dynamic>;
}
```

For apps needing token interceptors, upload progress callbacks, or request cancellation, [`dio`](https://pub.dev/packages/dio) is also widely used in the Flutter ecosystem.

## Debugging with Flutter DevTools and `flutter analyze`

Use Flutter's built-in tooling to keep code quality high before shipping:

```bash
# Static analysis (catches warnings, unused imports, type errors)
flutter analyze

# Format all Dart files to the official style
dart format .
```

While running in debug mode, open **Flutter DevTools** from VS Code or Android Studio to inspect:

- **Widget Inspector**: examine the widget tree and pinpoint layout overflows.
- **Network Tab**: inspect HTTP payloads and response status codes.
- **Performance / Memory Tab**: ensure image scrolling stays smooth at 60/120 fps without memory leaks.

Prefer `debugPrint(...)` over `print(...)` so long logs are not truncated on Android consoles.

## Basic Testing with `flutter test`

Flutter includes `flutter_test` out of the box for unit and widget tests. Example `test/photo_item_test.dart`:

```dart
import 'package:flutter_test/flutter_test.dart';
import 'package:crud_image_app/models/photo_item.dart';

void main() {
  test('PhotoItem toMap and fromMap preserve all fields', () {
    const item = PhotoItem(
      id: 7,
      title: 'Morning Coffee',
      description: 'Quick note',
      imagePath: '/photos/coffee.jpg',
      createdAt: '2026-12-08T08:00:00Z',
    );

    final restored = PhotoItem.fromMap(item.toMap());

    expect(restored.id, 7);
    expect(restored.title, 'Morning Coffee');
    expect(restored.description, 'Quick note');
    expect(restored.imagePath, '/photos/coffee.jpg');
  });
}
```

Run the test suite with:

```bash
flutter test
```

## Building Release Packages for Android and iOS

Never distribute debug builds to end users since they are large and noticeably slower. Use `--release`:

```bash
# APK for direct installation on Android devices
flutter build apk --release

# Android App Bundle (required format for Google Play Store)
flutter build appbundle --release

# iOS release build (macOS with Xcode)
flutter build ipa --release
```

Pre-release checklist before publishing to Play Store or App Store:

- Set a unique `applicationId` (Android) and `Bundle Identifier` (iOS).
- Bump `version` in `pubspec.yaml` (`version: 1.0.0+1` -> version name + build number).
- Configure Android release signing (never commit `.jks` keystores or `key.properties` to public repos).
- Verify your launcher icon and splash screen across devices.

## Official Documentation

- [Cookbook: Fetch Data & Networking](https://docs.flutter.dev/cookbook/networking/fetch-data)
- [`http` Package on pub.dev](https://pub.dev/packages/http)
- [Flutter DevTools Documentation](https://docs.flutter.dev/tools/devtools)
- [Testing Flutter Apps](https://docs.flutter.dev/testing/overview)
- [Build and Release an Android App](https://docs.flutter.dev/deployment/android)
- [Build and Release an iOS App](https://docs.flutter.dev/deployment/ios)

## Challenges

### Challenge 1: Run a Code Quality Audit

Run `dart format .`, `flutter analyze`, and `flutter test` on your `crud_image_app` project and resolve any warnings.

<details>
<summary>Show solution</summary>

```bash
dart format .
flutter analyze
flutter test
```

Confirm `flutter analyze` outputs `No issues found!` and all tests report `All tests passed!`.

</details>

### Challenge 2: Build a Release APK

Build a release APK for `crud_image_app` and locate the generated file.

<details>
<summary>Show solution</summary>

```bash
flutter build apk --release
```

By default, the release APK is generated at:

```text
build/app/outputs/flutter-apk/app-release.apk
```

</details>

## Summary

- Use `http.MultipartRequest` (or `dio`) to upload device images to a REST API backend.
- Run `dart format`, `flutter analyze`, and `flutter test` regularly before releases.
- Use `flutter build apk --release` or `flutter build appbundle --release` for production distribution.

Next: connect Flutter directly to our Go backend in [Integrating Go API: Dio Client, Secure Storage, and Auto JWT Refresh Token](/en/blog/flutter-dasar-09-dio-jwt-refresh-storage).
