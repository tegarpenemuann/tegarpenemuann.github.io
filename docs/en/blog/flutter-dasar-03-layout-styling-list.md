---
title: "Layouts, Styling, and ListView in Flutter"
---

# Layouts, Styling, and ListView in Flutter

Great apps rely on clean layouts, consistent spacing, and smooth scrolling lists. In this part we cover core layout widgets (`Row`, `Column`, `Expanded`, `Stack`), displaying images from assets, URLs, and local files, plus `ListView.builder` and `GridView.builder` for dynamic collections.

## Core Layout Widgets: `Row`, `Column`, `Expanded`, and `Padding`

The golden rule of Flutter layout is: **Constraints go down. Sizes go up. Parent sets position.**

- **`Column`**: arranges children vertically.
- **`Row`**: arranges children horizontally.
- **`Padding` & `SizedBox`**: control inner spacing and gaps between widgets.
- **`Expanded`**: lets a child fill remaining available space (essential to prevent horizontal overflow on long text inside a `Row`).
- **`Stack`**: overlays widgets on top of each other (for example, placing an icon badge on top of a photo).

Simple preview card example:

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

## Displaying Images in Flutter

Flutter provides dedicated `Image` constructors depending on the image source:

- **`Image.asset('assets/images/sample.png')`**: bundled local asset (must be declared under `flutter.assets` in `pubspec.yaml`).
- **`Image.network('https://...')`**: remote image loaded over HTTP.
- **`Image.file(File(path))`**: image read from device storage (the constructor we will use in our CRUD Image app).

Wrap images in `ClipRRect` with `BoxFit.cover` for clean rounded corners without aspect-ratio distortion:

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

## Dynamic Lists with `ListView.builder` and `GridView.builder`

For dynamic or long collections, always prefer `.builder` constructors because they lazily build only items currently visible in the viewport:

```dart
import 'package:flutter/material.dart';

class GalleryListExample extends StatelessWidget {
  final List<String> titles;

  const GalleryListExample({super.key, required this.titles});

  @override
  Widget build(BuildContext context) {
    if (titles.isEmpty) {
      return const Center(child: Text('No photos saved yet.'));
    }

    return ListView.builder(
      padding: const EdgeInsets.symmetric(vertical: 8),
      itemCount: titles.length,
      itemBuilder: (context, index) {
        final item = titles[index];
        return ListTile(
          leading: const Icon(Icons.photo),
          title: Text(item),
          subtitle: Text('Item #${index + 1}'),
        );
      },
    );
  }
}
```

For a 2-column gallery layout, use `GridView.builder` with `SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, crossAxisSpacing: 12, mainAxisSpacing: 12)`.

## Official Documentation

- [Understanding Constraints](https://docs.flutter.dev/ui/layout/constraints)
- [Building Layouts in Flutter](https://docs.flutter.dev/ui/layout)
- [Adding Assets and Images](https://docs.flutter.dev/ui/assets/assets-and-images)
- [Cookbook: Work with Long Lists (`ListView.builder`)](https://docs.flutter.dev/cookbook/lists/long-lists)
- [Cookbook: Use Themes to Share Colors and Font Styles](https://docs.flutter.dev/cookbook/design/themes)

## Challenges

### Challenge 1: 2-Column Photo Grid

Create a `SimplePhotoGrid` widget accepting `List<String> imageUrls` and rendering them inside a 2-column `GridView.builder` with rounded corners (`12`).

<details>
<summary>Show solution</summary>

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

### Challenge 2: Overlay Badge on an Image with `Stack`

Use `Stack` and `Positioned` to render a category pill (such as `Favorite`) at the top-left corner of an image.

<details>
<summary>Show solution</summary>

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
          'Favorite',
          style: TextStyle(color: Colors.white, fontSize: 12),
        ),
      ),
    ),
  ],
)
```

</details>

## Summary

- `Row`, `Column`, `Padding`, `Expanded`, and `Stack` form the foundation of nearly every Flutter layout.
- Use `Image.asset`, `Image.network`, or `Image.file` with `BoxFit.cover` and `errorBuilder`.
- Prefer `ListView.builder` and `GridView.builder` for smooth lazy rendering on dynamic data.

Next: [Navigation, Forms, and Input Validation](/en/blog/flutter-dasar-04-navigasi-form-validasi).
