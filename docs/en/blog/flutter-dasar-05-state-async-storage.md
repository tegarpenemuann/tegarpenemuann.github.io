---
title: "Async Programming, Basic State Management, and Local Storage"
---

# Async Programming, Basic State Management, and Local Storage

Real apps persist user data across restarts. Because reading files, querying databases, and calling APIs all run asynchronously, you need a solid grasp of `Future`, `async`/`await`, and local persistence with **SQLite (`sqflite`)** before assembling our CRUD Image application.

## `Future`, `async`/`await`, and `FutureBuilder`

Operations that take time (disk I/O, SQLite queries, HTTP calls) return a `Future<T>`:

```dart
Future<List<String>> loadSampleTitles() async {
  await Future.delayed(const Duration(milliseconds: 500));
  return ['Beach Sunset', 'Morning Coffee', 'Desk Setup'];
}
```

To render loading, error, and loaded states directly from a `Future`, use `FutureBuilder<T>`:

```dart
FutureBuilder<List<String>>(
  future: _titlesFuture,
  builder: (context, snapshot) {
    if (snapshot.connectionState == ConnectionState.waiting) {
      return const Center(child: CircularProgressIndicator());
    }
    if (snapshot.hasError) {
      return Center(child: Text('Failed to load: ${snapshot.error}'));
    }
    final items = snapshot.data ?? [];
    return ListView.builder(
      itemCount: items.length,
      itemBuilder: (context, i) => ListTile(title: Text(items[i])),
    );
  },
)
```

**Important:** store the `Future` in a state variable (for example inside `initState`), rather than calling `loadSampleTitles()` directly inside `build()`, so widget rebuilds do not re-trigger the work.

## Choosing Local Storage in Flutter

Pick your storage layer based on the shape of your data:

| Use Case | Recommended Package | Examples |
|---|---|---|
| Small settings (key-value) | [`shared_preferences`](https://pub.dev/packages/shared_preferences) | Dark mode toggle, non-sensitive flags |
| Structured relational data (CRUD) | [`sqflite`](https://pub.dev/packages/sqflite) | Notes, products, image metadata |
| Binary files (photos, PDFs) | [`path_provider`](https://pub.dev/packages/path_provider) + `dart:io` | Storing permanent image files on disk |

For a CRUD Image app, the best mobile pattern is **storing physical image files in the app's documents directory** and **storing the file path plus title and description in SQLite**, rather than stuffing large raw image BLOBs inside the database.

## Setting Up `sqflite` and Building a Data Model

Add the required dependencies from the terminal:

```bash
flutter pub add sqflite path path_provider
```

Create the `PhotoItem` model in `lib/models/photo_item.dart`:

```dart
class PhotoItem {
  final int? id;
  final String title;
  final String description;
  final String imagePath;
  final String createdAt;

  const PhotoItem({
    this.id,
    required this.title,
    required this.description,
    required this.imagePath,
    required this.createdAt,
  });

  Map<String, Object?> toMap() {
    return {
      'id': id,
      'title': title,
      'description': description,
      'image_path': imagePath,
      'created_at': createdAt,
    };
  }

  factory PhotoItem.fromMap(Map<String, Object?> map) {
    return PhotoItem(
      id: map['id'] as int?,
      title: map['title'] as String,
      description: map['description'] as String,
      imagePath: map['image_path'] as String,
      createdAt: map['created_at'] as String,
    );
  }

  PhotoItem copyWith({
    int? id,
    String? title,
    String? description,
    String? imagePath,
    String? createdAt,
  }) {
    return PhotoItem(
      id: id ?? this.id,
      title: title ?? this.title,
      description: description ?? this.description,
      imagePath: imagePath ?? this.imagePath,
      createdAt: createdAt ?? this.createdAt,
    );
  }
}
```

`toMap()` and `fromMap()` cleanly map Dart objects to and from SQLite rows.

## Basic State Management with `ChangeNotifier`

For small to medium apps, built-in `setState` and `ChangeNotifier` / `ValueNotifier` work well. As complexity grows, you can adopt [`provider`](https://pub.dev/packages/provider), [`riverpod`](https://pub.dev/packages/flutter_riverpod), or [`flutter_bloc`](https://pub.dev/packages/flutter_bloc).

Lightweight reactive state without extra packages:

```dart
final ValueNotifier<bool> isLoading = ValueNotifier<bool>(false);

ValueListenableBuilder<bool>(
  valueListenable: isLoading,
  builder: (context, loading, child) {
    return loading ? const CircularProgressIndicator() : const Text('Ready');
  },
)
```

## Official Documentation

- [Dart Asynchronous Programming (`async`/`await`)](https://dart.dev/libraries/async/async-await)
- [Cookbook: Persist Data with SQLite (`sqflite`)](https://docs.flutter.dev/cookbook/persistence/sqlite)
- [Flutter Simple App State Management](https://docs.flutter.dev/data-and-backend/state-mgmt/simple)
- [`sqflite` on pub.dev](https://pub.dev/packages/sqflite)
- [`path_provider` on pub.dev](https://pub.dev/packages/path_provider)

## Challenges

### Challenge 1: Round-Trip `PhotoItem` Serialization

Write a small `main()` function (or unit test) that creates a `PhotoItem`, converts it via `toMap()`, reconstructs it with `PhotoItem.fromMap(...)`, and asserts the fields match.

<details>
<summary>Show solution</summary>

```dart
void main() {
  const original = PhotoItem(
    id: 1,
    title: 'Work Desk',
    description: 'Daily coding setup',
    imagePath: '/docs/photos/desk.jpg',
    createdAt: '2026-12-08T09:00:00Z',
  );

  final map = original.toMap();
  final restored = PhotoItem.fromMap(map);

  assert(restored.id == original.id);
  assert(restored.title == original.title);
  assert(restored.imagePath == original.imagePath);
  print('Success: ${restored.title}');
}
```

</details>

### Challenge 2: Why Avoid Storing Large Images as SQLite BLOBs?

Name two practical reasons to store image file paths in SQLite instead of raw image bytes (BLOBs).

<details>
<summary>Show solution</summary>

1. **Database size and speed**: keeping binary files out of SQLite keeps queries, migrations, and backups fast and small.
2. **Native Flutter widget integration**: `Image.file(File(path))` reads directly from disk with Flutter's built-in image caching without loading raw bytes into memory during list queries.

</details>

## Summary

- Use `Future` and `async`/`await` for I/O work, and store futures in state so rebuilds do not repeat calls.
- Save image files on disk and keep metadata + `image_path` in SQLite (`sqflite`).
- Adding `toMap()`, `fromMap()`, and `copyWith()` keeps CRUD code clean and predictable.

Next: [Picking and Saving Images with image_picker and path_provider](/en/blog/flutter-dasar-06-image-picker-file).
