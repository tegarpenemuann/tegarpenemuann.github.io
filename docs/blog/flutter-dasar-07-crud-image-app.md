---
title: "Proyek Zero to Hero: Aplikasi CRUD Image Sederhana"
---

# Proyek Zero to Hero: Aplikasi CRUD Image Sederhana

Sekarang saatnya menyatukan semua yang sudah kita pelajari dari bagian 01 sampai 06 menjadi satu aplikasi utuh: **Galeri Catatan Foto** dengan fitur lengkap **Create, Read, Update, dan Delete (CRUD) Image** yang persisten di perangkat menggunakan `sqflite`, `image_picker`, dan `path_provider`.

## Arsitektur dan Struktur Folder Proyek

Tambahkan seluruh dependency terlebih dahulu di proyek Flutter kamu:

```bash
flutter create crud_image_app
cd crud_image_app
flutter pub add sqflite path path_provider image_picker
```

Susun folder `lib/` seperti ini agar tanggung jawab tiap file jelas:

```text
lib/
├── main.dart
├── models/
│   └── photo_item.dart       # Model data (toMap, fromMap, copyWith)
├── services/
│   ├── db_helper.dart        # Operasi SQLite (create, read, update, delete)
│   └── image_storage.dart    # Simpan & hapus file gambar lokal
└── pages/
    ├── home_page.dart        # Daftar foto + aksi edit & hapus
    └── form_page.dart        # Form tambah & edit foto
```

Pastikan `lib/models/photo_item.dart` (dari part 05) dan `lib/services/image_storage.dart` (dari part 06) sudah dibuat sesuai contoh sebelumnya.

## Database Helper SQLite (`lib/services/db_helper.dart`)

File ini mengelola koneksi tunggal (singleton) ke database SQLite lokal beserta 4 operasi CRUD:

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

## Halaman Tambah dan Edit (`lib/pages/form_page.dart`)

Satu halaman form bisa dipakai untuk **Create** (jika `item == null`) sekaligus **Update** (jika `item != null`). Saat pengguna mengganti foto di mode edit, foto baru disimpan ke direktori permanen dan foto lama dihapus dari disk setelah update database berhasil:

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
        const SnackBar(content: Text('Pilih gambar terlebih dahulu.')),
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
            Text('Pilih foto dari Galeri atau Kamera'),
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
      appBar: AppBar(title: Text(_isEdit ? 'Edit Foto' : 'Tambah Foto')),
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
                      label: const Text('Galeri'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: _isSaving
                          ? null
                          : () => _selectImage(ImageSource.camera),
                      icon: const Icon(Icons.camera_alt),
                      label: const Text('Kamera'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: _titleCtrl,
                decoration: const InputDecoration(
                  labelText: 'Judul',
                  border: OutlineInputBorder(),
                ),
                validator: (v) => (v == null || v.trim().isEmpty)
                    ? 'Judul wajib diisi'
                    : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _descCtrl,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Deskripsi',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 20),
              FilledButton(
                onPressed: _isSaving ? null : _save,
                child: Text(_isSaving
                    ? 'Menyimpan...'
                    : (_isEdit ? 'Simpan Perubahan' : 'Simpan Foto')),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
```

## Halaman Utama (`lib/pages/home_page.dart`) dan `lib/main.dart`

`HomePage` menampilkan seluruh foto dari SQLite, menyediakan tombol tambah (`FloatingActionButton`), tombol edit, dan tombol hapus (beserta pembersihan file fisik di disk):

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
        title: const Text('Hapus Foto?'),
        content: Text('Yakin ingin menghapus "${item.title}"?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Batal'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Hapus'),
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
        const SnackBar(content: Text('Foto berhasil dihapus.')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Galeri Catatan Foto')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _openForm(),
        icon: const Icon(Icons.add_a_photo),
        label: const Text('Tambah'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _items.isEmpty
              ? const Center(child: Text('Belum ada foto. Tekan Tambah untuk mulai.'))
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
                                  tooltip: 'Hapus',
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

Lalu hubungkan di `lib/main.dart`:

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
      title: 'Galeri Catatan Foto',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: Colors.indigo),
        useMaterial3: true,
      ),
      home: const HomePage(),
    );
  }
}
```

Jalankan `flutter run` di emulator atau perangkat Android/iOS, lalu uji seluruh alur: tambah foto, tutup & buka ulang aplikasi (data tetap ada!), edit judul/ganti foto, dan hapus foto.

## Referensi Dokumentasi Resmi

- [Panduan Arsitektur Aplikasi Flutter](https://docs.flutter.dev/app-architecture/guide)
- [Cookbook: Persistence dengan SQLite](https://docs.flutter.dev/cookbook/persistence/sqlite)
- [Plugin `image_picker`](https://pub.dev/packages/image_picker)
- [API Reference: `WidgetsFlutterBinding.ensureInitialized`](https://api.flutter.dev/flutter/widgets/WidgetsFlutterBinding/ensureInitialized.html)

## Challenge

### Challenge 1: Tambahkan Fitur Pencarian Berdasarkan Judul

Tambahkan kolom pencarian di `HomePage` agar pengguna bisa memfilter daftar foto secara real-time berdasarkan judul atau deskripsi.

<details>
<summary>Lihat solusi</summary>

Tambahkan state `String _query = ''` di `_HomePageState`, lalu hitung `filteredItems`:

```dart
final filteredItems = _items.where((item) {
  final q = _query.trim().toLowerCase();
  if (q.isEmpty) return true;
  return item.title.toLowerCase().contains(q) ||
      item.description.toLowerCase().contains(q);
}).toList();
```

Letakkan `TextField` dengan `onChanged: (v) => setState(() => _query = v)` di atas `ListView.builder` (dibungkus `Column` + `Expanded`).

</details>

### Challenge 2: Halaman Preview Gambar Layar Penuh

Buat halaman `DetailPage` yang terbuka saat kartu foto ditekan, menampilkan gambar dalam ukuran penuh dengan dukungan zoom menggunakan widget `InteractiveViewer`.

<details>
<summary>Lihat solusi</summary>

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

## Ringkasan

- Aplikasi CRUD Image memisahkan tanggung jawab menjadi `models`, `services` (SQLite + file storage), dan `pages`.
- `DbHelper` menangani persistensi metadata di SQLite, sedangkan `ImageStorage` menjaga file fisik agar tetap permanen dan bebas file yatim.
- Satu `FormPage` menangani alur tambah dan edit secara bersih dengan validasi dan feedback pengguna.

Lanjut ke [Upload Gambar ke REST API, Debugging, Testing, dan Build Release](/blog/flutter-dasar-08-rest-api-testing-build).
