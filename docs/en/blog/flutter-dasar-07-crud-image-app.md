---
title: "Zero to Hero Project: Simple CRUD Image App"
---

# Zero to Hero Project: Simple CRUD Image App

Now it is time to bring everything from parts 01 through 06 together into a complete working app: **Photo Notes Gallery**, featuring full **Create, Read, Update, and Delete (CRUD) Image** persistence on device using `sqflite`, `image_picker`, and `path_provider`.

## Architecture and Project Folder Structure

First, create the project and install all required dependencies:

```bash
flutter create crud_image_app
cd crud_image_app
flutter pub add sqflite path path_provider image_picker
```

Organize `lib/` with clear separation of concerns:

```text
lib/
├── main.dart
├── models/
│   └── photo_item.dart       # Data model (toMap, fromMap, copyWith)
├── services/
│   ├── db_helper.dart        # SQLite CRUD operations
│   └── image_storage.dart    # Save & delete local image files
└── pages/
    ├── home_page.dart        # Photo list + edit & delete actions
    └── form_page.dart        # Create & edit photo form
```

Make sure you have added `lib/models/photo_item.dart` (from part 05) and `lib/services/image_storage.dart` (from part 06).

## SQLite Database Helper (`lib/services/db_helper.dart`)

This singleton service manages the local SQLite database and exposes all four CRUD operations:

```dart
import 'package:path/path.dart' as p;
import 'package:sqflite/sqflite.dart';
import '../models/photo_item.dart';

class DbHelper {
  DbHelper._();
  static final DbHelper instance = DbHelper._();

  static Database? _database;

  Future<Database> get database async {
    if (_database != null) return _database!;
    _database = await _initDb();
    return _database!;
  }

  Future<Database> _initDb() async {
    final dbDir = await getDatabasesPath();
    final dbPath = p.join(dbDir, 'photo_notes.db');

    return openDatabase(
      dbPath,
      version: 1,
      onCreate: (db, version) async {
        await db.execute('''
          CREATE TABLE photos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            image_path TEXT NOT NULL,
            created_at TEXT NOT NULL
          )
        ''');
      },
    );
  }

  Future<int> insert(PhotoItem item) async {
    final db = await database;
    return db.insert('photos', item.toMap());
  }

  Future<List<PhotoItem>> getAll() async {
    final db = await database;
    final rows = await db.query('photos', orderBy: 'id DESC');
    return rows.map(PhotoItem.fromMap).toList();
  }

  Future<int> update(PhotoItem item) async {
    final db = await database;
    return db.update(
      'photos',
      item.toMap(),
      where: 'id = ?',
      whereArgs: [item.id],
    );
  }

  Future<int> delete(int id) async {
    final db = await database;
    return db.delete('photos', where: 'id = ?', whereArgs: [id]);
  }
}
```

## Create and Edit Form (`lib/pages/form_page.dart`)

A single form screen handles both **Create** (`item == null`) and **Update** (`item != null`). When replacing an image during edit, the new photo is persisted first and the old file is removed from disk after the SQLite update succeeds:

```dart
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../models/photo_item.dart';
import '../services/db_helper.dart';
import '../services/image_storage.dart';

class FormPage extends StatefulWidget {
  final PhotoItem? item;

  const FormPage({super.key, this.item});

  @override
  State<FormPage> createState() => _FormPageState();
}

class _FormPageState extends State<FormPage> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _titleCtrl;
  late final TextEditingController _descCtrl;

  final _picker = ImagePicker();
  XFile? _pickedFile;
  String? _existingImagePath;
  bool _isSaving = false;

  bool get _isEdit => widget.item != null;

  @override
  void initState() {
    super.initState();
    _titleCtrl = TextEditingController(text: widget.item?.title ?? '');
    _descCtrl = TextEditingController(text: widget.item?.description ?? '');
    _existingImagePath = widget.item?.imagePath;
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _descCtrl.dispose();
    super.dispose();
  }

  Future<void> _selectImage(ImageSource source) async {
    final file = await _picker.pickImage(
      source: source,
      maxWidth: 1280,
      imageQuality: 85,
    );
    if (file == null) return;
    setState(() {
      _pickedFile = file;
    });
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;

    final hasImage = _pickedFile != null ||
        (_existingImagePath != null && _existingImagePath!.isNotEmpty);
    if (!hasImage) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please select an image first.')),
      );
      return;
    }

    setState(() => _isSaving = true);

    try {
      String finalPath = _existingImagePath ?? '';
      String? oldPathToDelete;

      if (_pickedFile != null) {
        finalPath = await ImageStorage.saveImage(_pickedFile!);
        if (_isEdit && _existingImagePath != null) {
          oldPathToDelete = _existingImagePath;
        }
      }

      if (_isEdit) {
        final updated = widget.item!.copyWith(
          title: _titleCtrl.text.trim(),
          description: _descCtrl.text.trim(),
          imagePath: finalPath,
        );
        await DbHelper.instance.update(updated);
      } else {
        final created = PhotoItem(
          title: _titleCtrl.text.trim(),
          description: _descCtrl.text.trim(),
          imagePath: finalPath,
          createdAt: DateTime.now().toIso8601String(),
        );
        await DbHelper.instance.insert(created);
      }

      if (oldPathToDelete != null) {
        await ImageStorage.deleteImage(oldPathToDelete);
      }

      if (mounted) Navigator.pop(context, true);
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  Widget _buildImagePreview() {
    final previewPath = _pickedFile?.path ?? _existingImagePath;
    if (previewPath == null || previewPath.isEmpty) {
      return Container(
        height: 200,
        width: double.infinity,
        decoration: BoxDecoration(
          color: Theme.of(context).colorScheme.surfaceContainerHighest,
          borderRadius: BorderRadius.circular(12),
        ),
        alignment: Alignment.center,
        child: const Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.add_photo_alternate_outlined, size: 48),
            SizedBox(height: 8),
            Text('Pick a photo from Gallery or Camera'),
          ],
        ),
      );
    }

    return ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: Image.file(
        File(previewPath),
        height: 200,
        width: double.infinity,
        fit: BoxFit.cover,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(_isEdit ? 'Edit Photo' : 'Add Photo')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _buildImagePreview(),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: _isSaving
                          ? null
                          : () => _selectImage(ImageSource.gallery),
                      icon: const Icon(Icons.photo_library),
                      label: const Text('Gallery'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: _isSaving
                          ? null
                          : () => _selectImage(ImageSource.camera),
                      icon: const Icon(Icons.camera_alt),
                      label: const Text('Camera'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: _titleCtrl,
                decoration: const InputDecoration(
                  labelText: 'Title',
                  border: OutlineInputBorder(),
                ),
                validator: (v) => (v == null || v.trim().isEmpty)
                    ? 'Title is required'
                    : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _descCtrl,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Description',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 20),
              FilledButton(
                onPressed: _isSaving ? null : _save,
                child: Text(_isSaving
                    ? 'Saving...'
                    : (_isEdit ? 'Save Changes' : 'Save Photo')),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
```

## Home Screen (`lib/pages/home_page.dart`) and `lib/main.dart`

`HomePage` loads all saved photos from SQLite and offers create (`FloatingActionButton`), edit, and delete (cleaning up the physical file on disk):

```dart
import 'dart:io';
import 'package:flutter/material.dart';
import '../models/photo_item.dart';
import '../services/db_helper.dart';
import '../services/image_storage.dart';
import 'form_page.dart';

class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  List<PhotoItem> _items = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _loadItems();
  }

  Future<void> _loadItems() async {
    setState(() => _loading = true);
    final data = await DbHelper.instance.getAll();
    if (!mounted) return;
    setState(() {
      _items = data;
      _loading = false;
    });
  }

  Future<void> _openForm([PhotoItem? item]) async {
    final changed = await Navigator.push<bool>(
      context,
      MaterialPageRoute(builder: (_) => FormPage(item: item)),
    );
    if (changed == true) {
      await _loadItems();
    }
  }

  Future<void> _deleteItem(PhotoItem item) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete Photo?'),
        content: Text('Are you sure you want to delete "${item.title}"?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );

    if (confirmed != true || item.id == null) return;

    await DbHelper.instance.delete(item.id!);
    await ImageStorage.deleteImage(item.imagePath);
    await _loadItems();

    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Photo deleted.')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Photo Notes Gallery')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _openForm(),
        icon: const Icon(Icons.add_a_photo),
        label: const Text('Add'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _items.isEmpty
              ? const Center(child: Text('No photos yet. Tap Add to get started.'))
              : ListView.builder(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 88),
                  itemCount: _items.length,
                  itemBuilder: (context, index) {
                    final item = _items[index];
                    return Card(
                      margin: const EdgeInsets.only(bottom: 12),
                      clipBehavior: Clip.antiAlias,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Image.file(
                            File(item.imagePath),
                            height: 180,
                            width: double.infinity,
                            fit: BoxFit.cover,
                            errorBuilder: (_, __, ___) => Container(
                              height: 180,
                              color: Colors.grey.shade200,
                              alignment: Alignment.center,
                              child: const Icon(Icons.broken_image, size: 40),
                            ),
                          ),
                          ListTile(
                            title: Text(item.title),
                            subtitle: item.description.isEmpty
                                ? null
                                : Text(item.description),
                            trailing: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                IconButton(
                                  tooltip: 'Edit',
                                  icon: const Icon(Icons.edit_outlined),
                                  onPressed: () => _openForm(item),
                                ),
                                IconButton(
                                  tooltip: 'Delete',
                                  icon: const Icon(Icons.delete_outline),
                                  onPressed: () => _deleteItem(item),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    );
                  },
                ),
    );
  }
}
```

Wire it up in `lib/main.dart`:

```dart
import 'package:flutter/material.dart';
import 'pages/home_page.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const CrudImageApp());
}

class CrudImageApp extends StatelessWidget {
  const CrudImageApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'Photo Notes Gallery',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: Colors.indigo),
        useMaterial3: true,
      ),
      home: const HomePage(),
    );
  }
}
```

Run `flutter run` on an Android/iOS emulator or device and test the entire loop: add a photo, restart the app to verify persistence, edit the title or replace the photo, and delete it.

## Official Documentation

- [Guide to Flutter App Architecture](https://docs.flutter.dev/app-architecture/guide)
- [Cookbook: Persist Data with SQLite](https://docs.flutter.dev/cookbook/persistence/sqlite)
- [`image_picker` Plugin](https://pub.dev/packages/image_picker)
- [API Reference: `WidgetsFlutterBinding.ensureInitialized`](https://api.flutter.dev/flutter/widgets/WidgetsFlutterBinding/ensureInitialized.html)

## Challenges

### Challenge 1: Add Search Filtering by Title

Add a search bar to `HomePage` so users can filter photos live by title or description.

<details>
<summary>Show solution</summary>

Add `String _query = ''` to `_HomePageState` and compute `filteredItems`:

```dart
final filteredItems = _items.where((item) {
  final q = _query.trim().toLowerCase();
  if (q.isEmpty) return true;
  return item.title.toLowerCase().contains(q) ||
      item.description.toLowerCase().contains(q);
}).toList();
```

Place a `TextField` with `onChanged: (v) => setState(() => _query = v)` above `ListView.builder` wrapped in `Column` + `Expanded`.

</details>

### Challenge 2: Full-Screen Zoomable Preview

Create a `DetailPage` opened when tapping a photo card, rendering the image full-screen with pinch-to-zoom via `InteractiveViewer`.

<details>
<summary>Show solution</summary>

```dart
import 'dart:io';
import 'package:flutter/material.dart';
import '../models/photo_item.dart';

class DetailPage extends StatelessWidget {
  final PhotoItem item;

  const DetailPage({super.key, required this.item});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(item.title)),
      body: Center(
        child: InteractiveViewer(
          child: Image.file(File(item.imagePath)),
        ),
      ),
    );
  }
}
```

</details>

## Summary

- The CRUD Image app separates responsibilities into `models`, `services` (SQLite + file storage), and `pages`.
- `DbHelper` persists metadata in SQLite while `ImageStorage` keeps image files permanent and prevents orphan files.
- A single `FormPage` handles both create and edit flows cleanly with validation and user feedback.

Next: [Uploading Images to REST APIs, Debugging, Testing, and Release Build](/en/blog/flutter-dasar-08-rest-api-testing-build).
