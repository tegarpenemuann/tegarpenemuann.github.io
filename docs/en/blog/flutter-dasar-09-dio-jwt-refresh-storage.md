---
title: "Integrating Go API: Dio Client, Secure Storage, and Auto JWT Refresh Token"
---

# Integrating Go API: Dio Client, Secure Storage, and Auto JWT Refresh Token

In this continuation of **Learning Flutter from Scratch** (parts 09 through 12), we connect our Flutter app directly to the [Go Clean Architecture REST API](/en/blog/golang-clean-api-01-setup-clean-arch) (JWT Auth + Refresh Token Rotation, Profile Avatar Image CRUD, and Todo CRUD). First, we set up `flutter_secure_storage` for encrypted token storage and `Dio` with **`QueuedInterceptorsWrapper`** so `401` token refreshes execute sequentially and safely.

## Installing Packages and Configuring Base URL

Add `dio`, `flutter_secure_storage`, and `image_picker`:

```bash
flutter pub add dio flutter_secure_storage image_picker
```

Create `lib/core/api_config.dart`, handling the Android emulator `localhost` difference automatically:

```dart
import 'dart:io';

class ApiConfig {
  static String get baseUrl {
    const fromEnv = String.fromEnvironment('API_BASE_URL');
    if (fromEnv.isNotEmpty) return fromEnv;

    // Android emulators reach the host machine via 10.0.2.2
    if (Platform.isAndroid) {
      return 'http://10.0.2.2:8080';
    }
    return 'http://localhost:8080';
  }

  static String resolveAsset(String path) {
    if (path.isEmpty) return '';
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    return '$baseUrl$path';
  }
}
```

When running on a physical device, pass your laptop's LAN IP via `--dart-define`:

```bash
flutter run --dart-define=API_BASE_URL=http://192.168.1.10:8080
```

## Storing Tokens Securely (`lib/core/token_storage.dart`)

Never store JWTs in plain `SharedPreferences`. Use `FlutterSecureStorage`, backed by Android Keystore and iOS Keychain:

```dart
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class TokenStorage {
  static const _storage = FlutterSecureStorage();
  static const _accessKey = 'access_token';
  static const _refreshKey = 'refresh_token';

  Future<String?> getAccessToken() => _storage.read(key: _accessKey);

  Future<String?> getRefreshToken() => _storage.read(key: _refreshKey);

  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    await _storage.write(key: _accessKey, value: accessToken);
    await _storage.write(key: _refreshKey, value: refreshToken);
  }

  Future<void> clear() async {
    await _storage.delete(key: _accessKey);
    await _storage.delete(key: _refreshKey);
  }
}
```

## Dio Client with `QueuedInterceptorsWrapper` (`lib/core/dio_client.dart`)

Dio's `QueuedInterceptorsWrapper` **queues incoming requests and errors sequentially** while a token refresh is in progress. That pairs cleanly with our Go backend's **Refresh Token Rotation**, preventing parallel `401` errors from submitting the same refresh token twice:

```dart
import 'package:dio/dio.dart';
import 'api_config.dart';
import 'token_storage.dart';

class DioClient {
  final TokenStorage tokenStorage;
  final void Function()? onSessionExpired;
  late final Dio dio;

  DioClient({
    required this.tokenStorage,
    this.onSessionExpired,
  }) {
    dio = Dio(
      BaseOptions(
        baseUrl: ApiConfig.baseUrl,
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 15),
        headers: {'Accept': 'application/json'},
      ),
    );

    dio.interceptors.add(
      QueuedInterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await tokenStorage.getAccessToken();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
        onError: (err, handler) async {
          final status = err.response?.statusCode;
          final path = err.requestOptions.path;
          final alreadyRetried = err.requestOptions.extra['retried'] == true;

          if (status != 401 || alreadyRetried || path.contains('/api/v1/auth/')) {
            return handler.next(err);
          }

          final refreshToken = await tokenStorage.getRefreshToken();
          if (refreshToken == null || refreshToken.isEmpty) {
            await tokenStorage.clear();
            onSessionExpired?.call();
            return handler.next(err);
          }

          try {
            // Use a separate Dio instance to avoid re-entering this interceptor
            final refreshDio = Dio(BaseOptions(baseUrl: ApiConfig.baseUrl));
            final res = await refreshDio.post(
              '/api/v1/auth/refresh',
              data: {'refresh_token': refreshToken},
            );

            final data = res.data['data'] as Map<String, dynamic>;
            final newAccess = data['access_token'] as String;
            final newRefresh = data['refresh_token'] as String;

            await tokenStorage.saveTokens(
              accessToken: newAccess,
              refreshToken: newRefresh,
            );

            final reqOptions = err.requestOptions;
            reqOptions.extra['retried'] = true;
            reqOptions.headers['Authorization'] = 'Bearer $newAccess';

            final retriedResponse = await dio.fetch(reqOptions);
            return handler.resolve(retriedResponse);
          } catch (_) {
            await tokenStorage.clear();
            onSessionExpired?.call();
            return handler.next(err);
          }
        },
      ),
    );
  }
}

String extractDioError(Object error, [String fallback = 'Something went wrong']) {
  if (error is DioException) {
    final body = error.response?.data;
    if (body is Map<String, dynamic> && body['message'] is String) {
      return body['message'] as String;
    }
    return error.message ?? fallback;
  }
  return error.toString();
}
```

## Official Documentation

- [`dio` Package on pub.dev](https://pub.dev/packages/dio)
- [`flutter_secure_storage` on pub.dev](https://pub.dev/packages/flutter_secure_storage)
- [Android Emulator Networking (`10.0.2.2`)](https://developer.android.com/studio/run/emulator-networking)

## Challenges

### Challenge 1: Allow Local HTTP Traffic on Android During Development

Modern Android blocks cleartext HTTP (`http://10.0.2.2:8080`) by default. Identify the attribute needed in `android/app/src/main/AndroidManifest.xml` for local development.

<details>
<summary>Show solution</summary>

Add `android:usesCleartextTraffic="true"` on the `<application>` tag in `android/app/src/main/AndroidManifest.xml` (or configure `network_security_config.xml` scoped to `10.0.2.2`/`localhost`, and always use HTTPS in production).

</details>

### Challenge 2: Add `LogInterceptor` Only in Debug Mode

Attach Dio's `LogInterceptor` inside `DioClient` only when `kDebugMode` is `true`.

<details>
<summary>Show solution</summary>

```dart
import 'package:flutter/foundation.dart';

if (kDebugMode) {
  dio.interceptors.add(
    LogInterceptor(requestBody: true, responseBody: true),
  );
}
```

</details>

## Summary

- `FlutterSecureStorage` persists `access_token` and `refresh_token` safely in Keystore/Keychain.
- `ApiConfig` adapts the Base URL for Android emulators (`10.0.2.2:8080`), iOS simulators (`localhost:8080`), and `--dart-define`.
- `QueuedInterceptorsWrapper` serializes `401` token refreshes cleanly to stay compatible with Go Refresh Token Rotation.

Next: [Auth Flow in Flutter: AuthService, Login, Register, Logout, and Auto-Login](/en/blog/flutter-dasar-10-auth-login-register).
