---
title: "Auth Flow in Flutter: AuthService, Login, Register, Logout, and Auto-Login"
---

# Auth Flow in Flutter: AuthService, Login, Register, Logout, and Auto-Login

With `DioClient` and `TokenStorage` in place, we now build `UserModel`, `AuthService`, a `ChangeNotifier`-based `AuthController` supporting automatic session restoration on launch, plus `LoginPage` and `RegisterPage`.

## User and Auth Models (`lib/models/user_model.dart`)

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

## Auth Controller with Auto-Login (`lib/state/auth_controller.dart`)

`AuthController` extends `ChangeNotifier` so `ListenableBuilder` at the app root reacts immediately without requiring third-party state packages:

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
      // Clear local session even if the network is unreachable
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

## Login Page (`lib/pages/login_page.dart`)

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
          SnackBar(content: Text(extractDioError(e, 'Login failed'))),
        );
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Sign In')),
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
                    (v == null || !v.contains('@')) ? 'Invalid email' : null,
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
                    (v == null || v.isEmpty) ? 'Password is required' : null,
              ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _submitting ? null : _submit,
                child: Text(_submitting ? 'Signing in...' : 'Sign In'),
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
                child: const Text('No account yet? Register'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
```

At the app root, `ListenableBuilder(listenable: authController, ...)` automatically switches between the loading screen (`isChecking`), `LoginPage`, and `TodoListPage` whenever `authController.isLoggedIn` changes.

## Official Documentation

- [API Reference: `ChangeNotifier`](https://api.flutter.dev/flutter/foundation/ChangeNotifier-class.html)
- [API Reference: `ListenableBuilder`](https://api.flutter.dev/flutter/widgets/ListenableBuilder-class.html)

## Challenges

### Challenge 1: Build `RegisterPage`

Create `lib/pages/register_page.dart` with `Name`, `Email`, and `Password` (min 8 chars) fields, closing the route (`Navigator.pop(context)`) once `authController.register(...)` succeeds.

<details>
<summary>Show solution</summary>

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
          SnackBar(content: Text(extractDioError(e, 'Registration failed'))),
        );
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Create Account')),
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
                  labelText: 'Full Name',
                  border: OutlineInputBorder(),
                ),
                validator: (v) =>
                    (v == null || v.trim().length < 2) ? 'Minimum 2 characters' : null,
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
                    (v == null || !v.contains('@')) ? 'Invalid email' : null,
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
                    (v == null || v.length < 8) ? 'Minimum 8 characters' : null,
              ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _submitting ? null : _submit,
                child: Text(_submitting ? 'Creating account...' : 'Register'),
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

### Challenge 2: Show/Hide Password Toggle

Add `bool _obscure = true` state and a `suffixIcon` button to the password `TextFormField` in `LoginPage`.

<details>
<summary>Show solution</summary>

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

## Summary

- `AuthService` maps Go backend register, login, logout, and profile endpoints into typed Dart models.
- `AuthController` (`ChangeNotifier`) handles startup auto-login and expired-session sign-outs.
- `ListenableBuilder` seamlessly transitions between authentication screens and the main app.

Next: [Profile Update and Avatar Image CRUD with Go Backend via Dio Multipart](/en/blog/flutter-dasar-11-profile-avatar-crud).
