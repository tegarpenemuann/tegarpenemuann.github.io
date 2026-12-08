---
title: "Profile Update and Avatar Image CRUD with Go Backend via Dio Multipart"
---

# Profile Update and Avatar Image CRUD with Go Backend via Dio Multipart

Now we combine `image_picker` (from part 06) with `Dio` `FormData` and `MultipartFile` to integrate **Profile Update + Upload/Replace/Delete Avatar Image** directly with our Go backend (`PUT /api/v1/profile` and `DELETE /api/v1/profile/avatar`).

## Profile Service with Dio Multipart (`lib/services/profile_service.dart`)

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

## Profile Page with Preview, Upload Progress, and Avatar Deletion (`lib/pages/profile_page.dart`)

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
          const SnackBar(content: Text('Profile updated')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(extractDioError(e, 'Failed to update profile'))),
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
          const SnackBar(content: Text('Avatar removed')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(extractDioError(e, 'Failed to delete avatar'))),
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
        title: const Text('My Profile'),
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
                  label: const Text('Gallery'),
                ),
                const SizedBox(width: 12),
                OutlinedButton.icon(
                  onPressed: _saving ? null : () => _pickAvatar(ImageSource.camera),
                  icon: const Icon(Icons.camera_alt),
                  label: const Text('Camera'),
                ),
              ],
            ),
            if ((user?.avatarUrl ?? '').isNotEmpty) ...[
              const SizedBox(height: 8),
              TextButton.icon(
                onPressed: _saving ? null : _deleteAvatar,
                icon: const Icon(Icons.delete_outline),
                label: const Text('Delete Avatar'),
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
                labelText: 'Name',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: _saving ? null : _saveProfile,
              child: Text(_saving ? 'Saving...' : 'Save Profile'),
            ),
          ],
        ),
      ),
    );
  }
}
```

## Official Documentation

- [Dio `FormData` and `MultipartFile`](https://pub.dev/packages/dio#sending-formdata)
- [`image_picker` Plugin](https://pub.dev/packages/image_picker)

## Challenges

### Challenge 1: Validate Image File Size Before Uploading

Check `await file.length()` inside `_pickAvatar` and reject files larger than `2MB` with a `SnackBar`.

<details>
<summary>Show solution</summary>

```dart
final sizeInBytes = await file.length();
if (sizeInBytes > 2 * 1024 * 1024) {
  if (mounted) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Maximum image size is 2MB')),
    );
  }
  return;
}
```

</details>

### Challenge 2: Confirm Before Deleting the Avatar

Add an `AlertDialog` confirmation step to `_deleteAvatar()` to prevent accidental deletions.

<details>
<summary>Show solution</summary>

```dart
final ok = await showDialog<bool>(
  context: context,
  builder: (ctx) => AlertDialog(
    title: const Text('Delete Avatar?'),
    content: const Text('Your profile photo will be removed from the server.'),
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
if (ok != true) return;
```

</details>

## Summary

- `ProfileService` submits both `name` and `avatar` in one `PUT /api/v1/profile` request using Dio `FormData` and `MultipartFile.fromFile`.
- `onSendProgress` drives a live `LinearProgressIndicator` during uploads.
- `AuthController` updates immediately when an avatar is replaced or deleted.

Next: [Integrating Todo CRUD API in Flutter: Search, Filter, Pagination, and Pull-to-Refresh](/en/blog/flutter-dasar-12-crud-todo-api).
