---
title: "Dart Basics, Widget Tree, and Stateless vs Stateful"
---

# Dart Basics, Widget Tree, and Stateless vs Stateful

Before building rich screens, you need two core Flutter foundations: **Dart essentials** (especially null safety and classes) and the **Widget** model behind every pixel on screen. In this part we compare `StatelessWidget` and `StatefulWidget` and see how `setState` triggers UI updates.

## Dart Essentials for Flutter

Dart is statically typed with **sound null safety**, meaning variables cannot hold `null` unless you explicitly mark them with `?`:

```dart
void dartBasics() {
  // Non-nullable: must have a value
  String title = 'Holiday Notes';
  final int year = 2026;
  const String appName = 'Photo Gallery';

  // Nullable: can be null
  String? imagePath;
  final displayPath = imagePath ?? 'No image selected';

  // Typed List and Map
  final List<String> tags = ['flutter', 'dart'];
  final Map<String, dynamic> row = {
    'id': 1,
    'title': title,
    'year': year,
  };

  print('$appName: $displayPath, tags=${tags.length}, row=$row');
}
```

Model classes with `required` named parameters are idiomatic throughout Flutter:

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

Read more in the [Dart Language Tour](https://dart.dev/language) and [Sound Null Safety Guide](https://dart.dev/null-safety).

## The Widget Tree

In Flutter, almost everything on screen is a **Widget**: text, buttons, padding, layouts, and themes. Widgets compose together into a nested **Widget Tree**:

```text
MaterialApp
 └── Scaffold
      ├── AppBar
      │    └── Text('Profile')
      └── Center
           └── Column
                ├── Icon(Icons.photo_library)
                └── Text('Hello Flutter')
```

Add `const` to unchanging widgets so Flutter can reuse those instances instead of rebuilding them on every frame.

## `StatelessWidget` vs `StatefulWidget`

Choose the widget type based on whether its visual output changes over time:

- **`StatelessWidget`**: holds no mutable internal state. Its appearance depends purely on constructor inputs (like badges, static cards, or headers).
- **`StatefulWidget`**: pairs with a `State<T>` object that stores changing data (like counters, form fields, or a dynamic list of photos).

Example `StatefulWidget` using `setState`:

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
      label: Text('Like ($_likes)'),
    );
  }
}
```

Calling `setState(...)` marks the widget dirty and schedules `build` with the updated values.

## Official Documentation

- [Introduction to Widgets](https://docs.flutter.dev/ui/widgets-intro)
- [Adding Interactivity (`StatefulWidget`)](https://docs.flutter.dev/ui/interactivity)
- [Flutter Widget Catalog](https://docs.flutter.dev/ui/widgets)
- [Dart Sound Null Safety](https://dart.dev/null-safety)

## Challenges

### Challenge 1: Add `copyWith` to `PhotoNote`

Add a `copyWith` method to `PhotoNote` so you can create an updated copy without mutating the original object.

<details>
<summary>Show solution</summary>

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

### Challenge 2: Status Toggle Widget

Build a `StatefulWidget` called `StatusToggle` showing `Status: Draft` or `Status: Published` with a button to toggle between them.

<details>
<summary>Show solution</summary>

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
        Text('Status: ${_published ? 'Published' : 'Draft'}'),
        const SizedBox(height: 12),
        FilledButton(
          onPressed: () {
            setState(() {
              _published = !_published;
            });
          },
          child: Text(_published ? 'Revert to Draft' : 'Publish'),
        ),
      ],
    );
  }
}
```

</details>

## Summary

- Dart enforces null safety: mark nullable values with `?` and provide fallbacks with `??`.
- Every Flutter UI is built as a Widget Tree.
- Use `StatelessWidget` for static views and `StatefulWidget` + `setState` for interactive views.

Next: [Layouts, Styling, and ListView in Flutter](/en/blog/flutter-dasar-03-layout-styling-list).
