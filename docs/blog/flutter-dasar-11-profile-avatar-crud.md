---
title: "Update Profile dan CRUD Avatar Image ke Backend Go dengan Dio Multipart"
---

# Update Profile dan CRUD Avatar Image ke Backend Go dengan Dio Multipart

Sekarang kita gabungkan `image_picker` (yang sudah dipelajari di bagian 06) dengan `Dio` `FormData` dan `MultipartFile` untuk mengintegrasikan **Update Profile + Upload/Replace/Delete Avatar Image** ke backend Go (`PUT /api/v1/profile` dan `DELETE /api/v1/profile/avatar`).

## Profile Service dengan Dio Multipart (`lib/services/profile_service.dart`)

```dart
import 'package:dio/dio.dart';
import 'package:image_picker/image_picker.dart';
import '../models/user_model.dart';

class ProfileService {
  final Dio _dio;

  ProfileService(this._dio);

  Future<UserModel> updateProfile({
    required String name,
    XFile? avatarFile,
    void Function(int sent, int total)? onProgress,
  }) async {
    final formData = FormData.fromMap({
      if (name.trim().isNotEmpty) 'name': name.trim(),
      if (avatarFile != null)
        'avatar': await MultipartFile.fromFile(
          avatarFile.path,
          filename: avatarFile.name,
        ),
    });

    final res = await _dio.put(
      '/api/v1/profile',
      data: formData,
      onSendProgress: onProgress,
    );
    return UserModel.fromJson(res.data['data'] as Map<String, dynamic>);
  }

  Future<UserModel> deleteAvatar() async {
    final res = await _dio.delete('/api/v1/profile/avatar');
    return UserModel.fromJson(res.data['data'] as Map<String, dynamic>);
  }
}
```

## Halaman Profile dengan Preview, Upload, dan Hapus Avatar (`lib/pages/profile_page.dart`)

Halaman ini menampilkan avatar remote (`Image.network`), preview foto baru sebelum diunggah (`Image.file`), indikator progress upload, tombol hapus avatar, dan tombol logout:

```dart
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../core/api_config.dart';
import '../core/dio_client.dart';
import '../services/profile_service.dart';
import '../state/auth_controller.dart';

class ProfilePage extends StatefulWidget {
  final AuthController authController;
  final ProfileService profileService;

  const ProfilePage({
    super.key,
    required this.authController,
    required this.profileService,
  });

  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  final _picker = ImagePicker();
  late final TextEditingController _nameCtrl;

  XFile? _pickedImage;
  bool _saving = false;
  double? _uploadProgress;

  @override
  void initState() {
    super.initState();
    _nameCtrl = TextEditingController(
      text: widget.authController.user?.name ?? '',
    );
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickAvatar(ImageSource source) async {
    final file = await _picker.pickImage(
      source: source,
      maxWidth: 1024,
      imageQuality: 85,
    );
    if (file == null) return;
    setState(() => _pickedImage = file);
  }

  Future<void> _saveProfile() async {
    setState(() {
      _saving = true;
      _uploadProgress = _pickedImage != null ? 0 : null;
    });

    try {
      final updated = await widget.profileService.updateProfile(
        name: _nameCtrl.text,
        avatarFile: _pickedImage,
        onProgress: (sent, total) {
          if (total > 0 && mounted) {
            setState(() => _uploadProgress = sent / total);
          }
        },
      );
      widget.authController.updateUser(updated);
      setState(() => _pickedImage = null);

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Profil berhasil diperbarui')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(extractDioError(e, 'Gagal memperbarui profil'))),
        );
      }
    } finally {
      if (mounted) {
        setState(() {
          _saving = false;
          _uploadProgress = null;
        });
      }
    }
  }

  Future<void> _deleteAvatar() async {
    setState(() => _saving = true);
    try {
      final updated = await widget.profileService.deleteAvatar();
      widget.authController.updateUser(updated);
      setState(() => _pickedImage = null);

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Avatar dihapus')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(extractDioError(e, 'Gagal menghapus avatar'))),
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _buildAvatar() {
    final user = widget.authController.user;
    if (_pickedImage != null) {
      return CircleAvatar(
        radius: 56,
        backgroundImage: FileImage(File(_pickedImage!.path)),
      );
    }
    final remoteUrl = ApiConfig.resolveAsset(user?.avatarUrl ?? '');
    if (remoteUrl.isNotEmpty) {
      return CircleAvatar(
        radius: 56,
        backgroundImage: NetworkImage(remoteUrl),
      );
    }
    final initials = (user?.name.isNotEmpty == true)
        ? user!.name.substring(0, 1).toUpperCase()
        : '?';
    return CircleAvatar(
      radius: 56,
      child: Text(initials, style: const TextStyle(fontSize: 32)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final user = widget.authController.user;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Profil Saya'),
        actions: [
          IconButton(
            tooltip: 'Logout',
            icon: const Icon(Icons.logout),
            onPressed: _saving
                ? null
                : () async {
                    await widget.authController.logout();
                    if (context.mounted) Navigator.pop(context);
                  },
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(child: _buildAvatar()),
            const SizedBox(height: 12),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                OutlinedButton.icon(
                  onPressed: _saving ? null : () => _pickAvatar(ImageSource.gallery),
                  icon: const Icon(Icons.photo_library),
                  label: const Text('Galeri'),
                ),
                const SizedBox(width: 12),
                OutlinedButton.icon(
                  onPressed: _saving ? null : () => _pickAvatar(ImageSource.camera),
                  icon: const Icon(Icons.camera_alt),
                  label: const Text('Kamera'),
                ),
              ],
            ),
            if ((user?.avatarUrl ?? '').isNotEmpty) ...[
              const SizedBox(height: 8),
              TextButton.icon(
                onPressed: _saving ? null : _deleteAvatar,
                icon: const Icon(Icons.delete_outline),
                label: const Text('Hapus Avatar'),
              ),
            ],
            if (_uploadProgress != null) ...[
              const SizedBox(height: 12),
              LinearProgressIndicator(value: _uploadProgress),
            ],
            const SizedBox(height: 16),
            TextField(
              controller: _nameCtrl,
              decoration: const InputDecoration(
                labelText: 'Nama',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: _saving ? null : _saveProfile,
              child: Text(_saving ? 'Menyimpan...' : 'Simpan Profil'),
            ),
          ],
        ),
      ),
    );
  }
}
```

## Referensi Dokumentasi Resmi

- [Dio `FormData` dan `MultipartFile`](https://pub.dev/packages/dio#sending-formdata)
- [Plugin `image_picker`](https://pub.dev/packages/image_picker)

## Challenge

### Challenge 1: Validasi Ukuran File Sebelum Upload di Flutter

Cek ukuran file menggunakan `await file.length()` di `_pickAvatar`, dan tolak file jika ukurannya melebihi `2MB` sambil menampilkan `SnackBar`.

<details>
<summary>Lihat solusi</summary>

```dart
final sizeInBytes = await file.length();
if (sizeInBytes > 2 * 1024 * 1024) {
  if (mounted) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Ukuran gambar maksimal 2MB')),
    );
  }
  return;
}
```

</details>

### Challenge 2: Konfirmasi Sebelum Menghapus Avatar

Tambahkan `AlertDialog` konfirmasi di `_deleteAvatar()` agar pengguna tidak tidak sengaja menghapus foto profilnya.

<details>
<summary>Lihat solusi</summary>

```dart
final ok = await showDialog<bool>(
  context: context,
  builder: (ctx) => AlertDialog(
    title: const Text('Hapus Avatar?'),
    content: const Text('Foto profil akan dihapus dari server.'),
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
if (ok != true) return;
```

</details>

## Ringkasan

- `ProfileService` mengirim field `name` dan file `avatar` dalam satu request `PUT /api/v1/profile` menggunakan `FormData` dan `MultipartFile.fromFile`.
- `onSendProgress` memudahkan penampilan `LinearProgressIndicator` selama upload gambar.
- State `AuthController` langsung diperbarui setelah upload atau hapus avatar berhasil.

Lanjut ke [Integrasi CRUD Todo API di Flutter: Search, Filter, Pagination, dan Pull-to-Refresh](/blog/flutter-dasar-12-crud-todo-api).
