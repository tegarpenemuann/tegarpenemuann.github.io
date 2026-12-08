---
title: "Auth Flow di Flutter: AuthService, Login, Register, Logout, dan Auto-Login"
---

# Auth Flow di Flutter: AuthService, Login, Register, Logout, dan Auto-Login

Setelah `DioClient` dan `TokenStorage` siap, sekarang kita membangun model `UserModel`, `AuthService`, state manager `AuthController` (memakai `ChangeNotifier` bawaan Flutter) untuk mendukung auto-login saat aplikasi dibuka, serta layar `LoginPage` dan `RegisterPage`.

## Model User dan Auth (`lib/models/user_model.dart`)

```dart
class UserModel {
  final int id;
  final String name;
  final String email;
  final String avatarUrl;

  const UserModel({
    required this.id,
    required this.name,
    required this.email,
    required this.avatarUrl,
  });

  factory UserModel.fromJson(Map<String, dynamic> json) {
    return UserModel(
      id: (json['id'] as num).toInt(),
      name: json['name'] as String,
      email: json['email'] as String,
      avatarUrl: (json['avatar_url'] as String?) ?? '',
    );
  }
}

class AuthResult {
  final String accessToken;
  final String refreshToken;
  final UserModel user;

  const AuthResult({
    required this.accessToken,
    required this.refreshToken,
    required this.user,
  });

  factory AuthResult.fromJson(Map<String, dynamic> json) {
    return AuthResult(
      accessToken: json['access_token'] as String,
      refreshToken: json['refresh_token'] as String,
      user: UserModel.fromJson(json['user'] as Map<String, dynamic>),
    );
  }
}
```

## Auth Service (`lib/services/auth_service.dart`)

```dart
import 'package:dio/dio.dart';
import '../models/user_model.dart';

class AuthService {
  final Dio _dio;

  AuthService(this._dio);

  Future<AuthResult> register({
    required String name,
    required String email,
    required String password,
  }) async {
    final res = await _dio.post('/api/v1/auth/register', data: {
      'name': name,
      'email': email,
      'password': password,
    });
    return AuthResult.fromJson(res.data['data'] as Map<String, dynamic>);
  }

  Future<AuthResult> login({
    required String email,
    required String password,
  }) async {
    final res = await _dio.post('/api/v1/auth/login', data: {
      'email': email,
      'password': password,
    });
    return AuthResult.fromJson(res.data['data'] as Map<String, dynamic>);
  }

  Future<void> logout(String refreshToken) async {
    await _dio.post('/api/v1/auth/logout', data: {
      'refresh_token': refreshToken,
    });
  }

  Future<UserModel> getProfile() async {
    final res = await _dio.get('/api/v1/profile');
    return UserModel.fromJson(res.data['data'] as Map<String, dynamic>);
  }
}
```

## Auth Controller dengan Auto-Login (`lib/state/auth_controller.dart`)

`AuthController` mewarisi `ChangeNotifier` sehingga bisa langsung dipantau oleh `ListenableBuilder` di root aplikasi tanpa perlu package tambahan:

```dart
import 'package:flutter/foundation.dart';
import '../core/token_storage.dart';
import '../models/user_model.dart';
import '../services/auth_service.dart';

class AuthController extends ChangeNotifier {
  final AuthService _authService;
  final TokenStorage _tokenStorage;

  UserModel? _user;
  bool _checking = true;

  AuthController(this._authService, this._tokenStorage);

  UserModel? get user => _user;
  bool get isChecking => _checking;
  bool get isLoggedIn => _user != null;

  Future<void> restoreSession() async {
    _checking = true;
    notifyListeners();

    final access = await _tokenStorage.getAccessToken();
    final refresh = await _tokenStorage.getRefreshToken();
    if (access == null && refresh == null) {
      _checking = false;
      notifyListeners();
      return;
    }

    try {
      _user = await _authService.getProfile();
    } catch (_) {
      await _tokenStorage.clear();
      _user = null;
    } finally {
      _checking = false;
      notifyListeners();
    }
  }

  Future<void> login(String email, String password) async {
    final res = await _authService.login(email: email, password: password);
    await _tokenStorage.saveTokens(
      accessToken: res.accessToken,
      refreshToken: res.refreshToken,
    );
    _user = res.user;
    notifyListeners();
  }

  Future<void> register(String name, String email, String password) async {
    final res = await _authService.register(
      name: name,
      email: email,
      password: password,
    );
    await _tokenStorage.saveTokens(
      accessToken: res.accessToken,
      refreshToken: res.refreshToken,
    );
    _user = res.user;
    notifyListeners();
  }

  Future<void> logout() async {
    final refresh = await _tokenStorage.getRefreshToken();
    try {
      if (refresh != null && refresh.isNotEmpty) {
        await _authService.logout(refresh);
      }
    } catch (_) {
      // Tetap lanjut bersihkan sesi lokal walau jaringan offline
    } finally {
      await _tokenStorage.clear();
      _user = null;
      notifyListeners();
    }
  }

  void updateUser(UserModel updated) {
    _user = updated;
    notifyListeners();
  }

  void handleSessionExpired() {
    _user = null;
    notifyListeners();
  }
}
```

## Halaman Login (`lib/pages/login_page.dart`)

```dart
import 'package:flutter/material.dart';
import '../core/dio_client.dart';
import '../state/auth_controller.dart';
import 'register_page.dart';

class LoginPage extends StatefulWidget {
  final AuthController authController;

  const LoginPage({super.key, required this.authController});

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final _formKey = GlobalKey<FormState>();
  final _emailCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  bool _submitting = false;

  @override
  void dispose() {
    _emailCtrl.dispose();
    _passCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _submitting = true);

    try {
      await widget.authController.login(
        _emailCtrl.text.trim(),
        _passCtrl.text,
      );
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(extractDioError(e, 'Login gagal'))),
        );
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Masuk')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextFormField(
                controller: _emailCtrl,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(
                  labelText: 'Email',
                  border: OutlineInputBorder(),
                ),
                validator: (v) =>
                    (v == null || !v.contains('@')) ? 'Email tidak valid' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _passCtrl,
                obscureText: true,
                decoration: const InputDecoration(
                  labelText: 'Password',
                  border: OutlineInputBorder(),
                ),
                validator: (v) =>
                    (v == null || v.isEmpty) ? 'Password wajib diisi' : null,
              ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _submitting ? null : _submit,
                child: Text(_submitting ? 'Memproses...' : 'Masuk'),
              ),
              TextButton(
                onPressed: () {
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) =>
                          RegisterPage(authController: widget.authController),
                    ),
                  );
                },
                child: const Text('Belum punya akun? Daftar'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
```

Di root widget, `ListenableBuilder(listenable: authController, ...)` otomatis berpindah antara tampilan loading (`isChecking`), `LoginPage`, dan `TodoListPage` begitu `authController.isLoggedIn` berubah!

## Referensi Dokumentasi Resmi

- [API Reference: `ChangeNotifier`](https://api.flutter.dev/flutter/foundation/ChangeNotifier-class.html)
- [API Reference: `ListenableBuilder`](https://api.flutter.dev/flutter/widgets/ListenableBuilder-class.html)

## Challenge

### Challenge 1: Lengkapi `RegisterPage`

Buat `lib/pages/register_page.dart` dengan field `Nama`, `Email`, dan `Password` (minimal 8 karakter), lalu tutup halaman (`Navigator.pop(context)`) setelah `authController.register(...)` berhasil.

<details>
<summary>Lihat solusi</summary>

```dart
import 'package:flutter/material.dart';
import '../core/dio_client.dart';
import '../state/auth_controller.dart';

class RegisterPage extends StatefulWidget {
  final AuthController authController;

  const RegisterPage({super.key, required this.authController});

  @override
  State<RegisterPage> createState() => _RegisterPageState();
}

class _RegisterPageState extends State<RegisterPage> {
  final _formKey = GlobalKey<FormState>();
  final _nameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  bool _submitting = false;

  @override
  void dispose() {
    _nameCtrl.dispose();
    _emailCtrl.dispose();
    _passCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _submitting = true);

    try {
      await widget.authController.register(
        _nameCtrl.text.trim(),
        _emailCtrl.text.trim(),
        _passCtrl.text,
      );
      if (mounted) Navigator.pop(context);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(extractDioError(e, 'Registrasi gagal'))),
        );
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Daftar Akun')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextFormField(
                controller: _nameCtrl,
                decoration: const InputDecoration(
                  labelText: 'Nama Lengkap',
                  border: OutlineInputBorder(),
                ),
                validator: (v) =>
                    (v == null || v.trim().length < 2) ? 'Minimal 2 karakter' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _emailCtrl,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(
                  labelText: 'Email',
                  border: OutlineInputBorder(),
                ),
                validator: (v) =>
                    (v == null || !v.contains('@')) ? 'Email tidak valid' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _passCtrl,
                obscureText: true,
                decoration: const InputDecoration(
                  labelText: 'Password',
                  border: OutlineInputBorder(),
                ),
                validator: (v) =>
                    (v == null || v.length < 8) ? 'Minimal 8 karakter' : null,
              ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _submitting ? null : _submit,
                child: Text(_submitting ? 'Mendaftar...' : 'Daftar'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
```

</details>

### Challenge 2: Tombol Tampilkan/Sembunyikan Password

Tambahkan state `bool _obscure = true` dan `suffixIcon` pada `TextFormField` password di `LoginPage`.

<details>
<summary>Lihat solusi</summary>

```dart
TextFormField(
  controller: _passCtrl,
  obscureText: _obscure,
  decoration: InputDecoration(
    labelText: 'Password',
    border: const OutlineInputBorder(),
    suffixIcon: IconButton(
      icon: Icon(_obscure ? Icons.visibility : Icons.visibility_off),
      onPressed: () => setState(() => _obscure = !_obscure),
    ),
  ),
)
```

</details>

## Ringkasan

- `AuthService` memetakan endpoint register, login, logout, dan profile dari backend Go ke model Dart bertipe kuat.
- `AuthController` (`ChangeNotifier`) menangani auto-login saat startup dan sinkronisasi saat sesi kedaluwarsa.
- `ListenableBuilder` otomatis memindahkan user antara layar autentikasi dan beranda aplikasi.

Lanjut ke [Update Profile dan CRUD Avatar Image ke Backend Go dengan Dio Multipart](/blog/flutter-dasar-11-profile-avatar-crud).
