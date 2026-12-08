---
title: "Picking and Saving Images with image_picker and path_provider"
---

# Picking and Saving Images with image_picker and path_provider

To let users choose photos from their gallery or capture new ones with the camera, Flutter provides the official **`image_picker`** plugin. Equally important (and often overlooked by beginners) is **copying picked files from temporary OS cache into permanent app storage** using `path_provider` so saved images do not disappear when the OS clears cache.

## Installing `image_picker` and Platform Permissions

Install `image_picker`, `path_provider`, and `path`:

```bash
flutter pub add image_picker path_provider path
```

**Android setup:**
On Android 13+ (API 33+), recent versions of `image_picker` use the system Android Photo Picker, so no `READ_EXTERNAL_STORAGE` permission is needed for gallery access. Make sure `minSdk` in `android/app/build.gradle.kts` (or `build.gradle`) is at least `21`.

**iOS setup (`ios/Runner/Info.plist`):**
Add photo library and camera usage descriptions so iOS does not crash when opening the picker:

```xml
<key>NSPhotoLibraryUsageDescription</key>
<string>This app needs photo library access to pick images for your notes.</string>
<key>NSCameraUsageDescription</key>
<string>This app needs camera access to capture new photos.</string>
```

Always review the latest platform notes at [pub.dev/packages/image_picker](https://pub.dev/packages/image_picker).

## Picking Photos from Gallery or Camera

Call `ImagePicker().pickImage(...)` and set `maxWidth` and `imageQuality` to keep saved files lightweight:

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

If the user cancels the picker, `pickImage` returns `null`. Always check `if (picked == null) return;` before continuing.

## Copying Images to Permanent Storage and Cleaning Up Old Files

An `XFile` returned by `image_picker` initially lives in a temporary cache directory. To keep photos reliably and clean them up on edit/delete, create `lib/services/image_storage.dart`:

```dart
import 'dart:io';
import 'package:image_picker/image_picker.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

class ImageStorage {
  /// Copies a picked image into the app's permanent documents folder.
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

  /// Removes an old image file from disk if it exists.
  static Future<void> deleteImage(String imagePath) async {
    final file = File(imagePath);
    if (await file.exists()) {
      await file.delete();
    }
  }
}
```

With this helper:

- On **Create**: call `ImageStorage.saveImage(picked)` and store `savedPath` in SQLite.
- On **Update** (when photo changes): save the new file first, update the database row, then call `ImageStorage.deleteImage(oldPath)` so no orphan files accumulate.
- On **Delete**: delete both the SQLite row and the file on disk.

## Showing a Preview with `Image.file`

Display locally saved photos with `Image.file(File(imagePath))` and an `errorBuilder` fallback:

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
          Text('No image selected yet'),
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

## Official Documentation

- [`image_picker` Plugin on pub.dev](https://pub.dev/packages/image_picker)
- [`path_provider` Plugin on pub.dev](https://pub.dev/packages/path_provider)
- [Cookbook: Read and Write Files](https://docs.flutter.dev/cookbook/persistence/reading-writing-files)
- [API Reference: `Image.file`](https://api.flutter.dev/flutter/widgets/Image/Image.file.html)

## Challenges

### Challenge 1: Bottom Sheet for Image Source Selection

Write a helper `showImageSourcePicker(BuildContext context)` using `showModalBottomSheet<ImageSource>` so users can choose between `Gallery` and `Camera`.

<details>
<summary>Show solution</summary>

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
            title: const Text('Choose from Gallery'),
            onTap: () => Navigator.pop(ctx, ImageSource.gallery),
          ),
          ListTile(
            leading: const Icon(Icons.camera_alt),
            title: const Text('Take a Photo'),
            onTap: () => Navigator.pop(ctx, ImageSource.camera),
          ),
        ],
      ),
    ),
  );
}
```

</details>

### Challenge 2: Constrain Picked Image Dimensions

Update `pickPhoto` so picked images are capped at `800px` max width and compressed at quality `75`.

<details>
<summary>Show solution</summary>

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

## Summary

- `image_picker` handles gallery and camera image capture with built-in resizing and compression.
- Copy temporary picked files into `getApplicationDocumentsDirectory()` via `path_provider` for durable storage.
- Delete old files when replacing or removing items to keep device storage tidy.

Next: [Zero to Hero Project: Simple CRUD Image App](/en/blog/flutter-dasar-07-crud-image-app).
