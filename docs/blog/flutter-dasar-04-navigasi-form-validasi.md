---
title: "Navigasi Antar Halaman, Form, dan Validasi Input"
---

# Navigasi Antar Halaman, Form, dan Validasi Input

Di aplikasi CRUD, pengguna pasti berpindah dari halaman daftar ke halaman tambah/edit, mengisi form, memvalidasi input, lalu kembali membawa data terbaru. Di bagian ini kita pelajari `Navigator`, `Form` + `TextFormField`, `TextEditingController`, serta dialog konfirmasi dan `SnackBar`.

## Navigasi dan Mengembalikan Data Antar Halaman

Flutter mengelola halaman seperti tumpukan (stack) melalui `Navigator`:

- `Navigator.push(...)`: membuka halaman baru di atas halaman sekarang.
- `Navigator.pop(context, result)`: menutup halaman sekarang dan opsional mengirim nilai `result` kembali ke halaman pemanggil.

```dart
// Membuka halaman form dan menunggu hasil bertipe String?
final result = await Navigator.push<String>(
  context,
  MaterialPageRoute(builder: (_) => const AddTitlePage()),
);

if (result != null && context.mounted) {
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(content: Text('Tersimpan: $result')),
  );
}
```

Selalu cek `mounted` (atau `context.mounted`) sebelum memakai `BuildContext` setelah `await` agar tidak memicu error jika halaman sudah ditutup.

Untuk aplikasi besar dengan deep link dan URL web, Flutter juga merekomendasikan package resmi [`go_router`](https://pub.dev/packages/go_router).

## Form, `TextEditingController`, dan Validasi

Gunakan `Form` dengan `GlobalKey<FormState>` untuk memvalidasi beberapa input sekaligus, dan `TextEditingController` untuk membaca atau mengisi nilai awal (sangat berguna saat mode edit):

```dart
import 'package:flutter/material.dart';

class AddTitlePage extends StatefulWidget {
  final String? initialTitle;

  const AddTitlePage({super.key, this.initialTitle});

  @override
  State<AddTitlePage> createState() => _AddTitlePageState();
}

class _AddTitlePageState extends State<AddTitlePage> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _titleController;

  @override
  void initState() {
    super.initState();
    _titleController = TextEditingController(text: widget.initialTitle ?? '');
  }

  @override
  void dispose() {
    _titleController.dispose();
    super.dispose();
  }

  void _submit() {
    if (!_formKey.currentState!.validate()) return;
    Navigator.pop(context, _titleController.text.trim());
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Form Judul')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Form(
          key: _formKey,
          child: Column(
            children: [
              TextFormField(
                controller: _titleController,
                decoration: const InputDecoration(
                  labelText: 'Judul Foto',
                  border: OutlineInputBorder(),
                ),
                validator: (value) {
                  if (value == null || value.trim().isEmpty) {
                    return 'Judul tidak boleh kosong';
                  }
                  if (value.trim().length < 3) {
                    return 'Judul minimal 3 karakter';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: _submit,
                  child: const Text('Simpan'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
```

Jangan lupa memanggil `_titleController.dispose()` di `dispose()` untuk mencegah memory leak.

## Dialog Konfirmasi dan `SnackBar`

Sebelum menghapus data atau gambar, selalu tampilkan dialog konfirmasi dengan `showDialog<bool>`:

```dart
Future<bool> confirmDelete(BuildContext context, String title) async {
  final confirmed = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: const Text('Hapus Data?'),
      content: Text('Item "$title" beserta fotonya akan dihapus permanen.'),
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
  return confirmed ?? false;
}
```

## Referensi Dokumentasi Resmi

- [Navigasi dan Routing di Flutter](https://docs.flutter.dev/ui/navigation)
- [Cookbook: Mengembalikan Data dari Screen](https://docs.flutter.dev/cookbook/navigation/returning-data)
- [Cookbook: Membangun Form dengan Validasi](https://docs.flutter.dev/cookbook/forms/validation)
- [Cookbook: Menampilkan SnackBar](https://docs.flutter.dev/cookbook/design/snackbars)

## Challenge

### Challenge 1: Form Judul dan Deskripsi

Perluas `AddTitlePage` agar memiliki dua field: `Judul` (wajib, minimal 3 karakter) dan `Deskripsi` (opsional, maksimal 150 karakter), lalu kembalikan `Map<String, String>` lewat `Navigator.pop`.

<details>
<summary>Lihat solusi</summary>

```dart
import 'package:flutter/material.dart';

class NoteFormPage extends StatefulWidget {
  const NoteFormPage({super.key});

  @override
  State<NoteFormPage> createState() => _NoteFormPageState();
}

class _NoteFormPageState extends State<NoteFormPage> {
  final _formKey = GlobalKey<FormState>();
  final _titleCtrl = TextEditingController();
  final _descCtrl = TextEditingController();

  @override
  void dispose() {
    _titleCtrl.dispose();
    _descCtrl.dispose();
    super.dispose();
  }

  void _save() {
    if (!_formKey.currentState!.validate()) return;
    Navigator.pop(context, {
      'title': _titleCtrl.text.trim(),
      'description': _descCtrl.text.trim(),
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Tambah Catatan')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Form(
          key: _formKey,
          child: Column(
            children: [
              TextFormField(
                controller: _titleCtrl,
                decoration: const InputDecoration(labelText: 'Judul'),
                validator: (v) =>
                    (v == null || v.trim().length < 3) ? 'Minimal 3 karakter' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _descCtrl,
                maxLines: 3,
                decoration: const InputDecoration(labelText: 'Deskripsi'),
                validator: (v) =>
                    (v != null && v.trim().length > 150) ? 'Maksimal 150 karakter' : null,
              ),
              const SizedBox(height: 16),
              FilledButton(onPressed: _save, child: const Text('Simpan')),
            ],
          ),
        ),
      ),
    );
  }
}
```

</details>

### Challenge 2: Konfirmasi Sebelum Menghapus Item

Buat tombol `IconButton(icon: Icon(Icons.delete))` yang memanggil `confirmDelete`, lalu tampilkan `SnackBar('Item dihapus')` hanya jika pengguna menekan tombol `Hapus`.

<details>
<summary>Lihat solusi</summary>

```dart
IconButton(
  icon: const Icon(Icons.delete),
  onPressed: () async {
    final ok = await confirmDelete(context, 'Foto Liburan');
    if (ok && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Item dihapus')),
      );
    }
  },
)
```

</details>

## Ringkasan

- `Navigator.push` dan `Navigator.pop` memungkinkan halaman saling bertukar data.
- `Form` + `GlobalKey<FormState>` + `TextFormField` menyederhanakan validasi input.
- Selalu panggil `dispose()` untuk `TextEditingController` dan cek `context.mounted` setelah `await`.
- Gunakan `AlertDialog` untuk aksi destruktif seperti hapus data.

Lanjut ke [Async Programming, State Management Dasar, dan Penyimpanan Lokal](/blog/flutter-dasar-05-state-async-storage).
