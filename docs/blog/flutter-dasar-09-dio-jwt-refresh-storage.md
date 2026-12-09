---
title: "Integrasi API Go: Dio Client, Secure Storage, dan Auto Refresh Token JWT"
---

# Integrasi API Go: Dio Client, Secure Storage, dan Auto Refresh Token JWT

Di lanjutan seri **Belajar Flutter dari Dasar** (bagian 09 sampai 12) ini, kita menghubungkan aplikasi Flutter langsung ke backend [Go Clean Architecture REST API](/blog/golang-clean-api-01-setup-clean-arch) (Auth JWT + Refresh Token Rotation, Update Profile Avatar Image, dan Todo CRUD). Langkah pertama adalah menyiapkan `flutter_secure_storage` untuk menyimpan token secara terenkripsi dan `Dio` dengan **`QueuedInterceptorsWrapper`** agar refresh token saat `401` berjalan berurutan dan aman.

## Install Package dan Menentukan Base URL

Tambahkan `dio`, `flutter_secure_storage`, dan `image_picker`:

```bash
flutter pub add dio flutter_secure_storage image_picker
```

Buat konfigurasi Base URL di `lib/core/api_config.dart`. Perhatikan perbedaan alamat `localhost` di emulator Android vs simulator iOS:

```dart
import 'dart:io';

class ApiConfig {
  static String get baseUrl {
    const fromEnv = String.fromEnvironment('API_BASE_URL');
    if (fromEnv.isNotEmpty) return fromEnv;

    // Emulator Android mengakses host machine lewat 10.0.2.2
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

Saat pengujian di HP fisik (bukan emulator), jalankan dengan IP LAN laptop kamu:

```bash
flutter run --dart-define=API_BASE_URL=http://192.168.1.10:8080
```

## Menyimpan Token Secara Aman (`lib/core/token_storage.dart`)

Jangan simpan JWT di `SharedPreferences` biasa. Gunakan `FlutterSecureStorage` yang memanfaatkan Android Keystore dan iOS Keychain:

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

## Dio Client dengan `QueuedInterceptorsWrapper` (`lib/core/dio_client.dart`)

Keunggulan `QueuedInterceptorsWrapper` milik `Dio` adalah ia **secara otomatis mengantrekan request** ketika interceptor sedang memproses `POST /api/v1/auth/refresh`. Ini sangat cocok dengan mekanisme **Refresh Token Rotation** di backend Go kita karena mencegah dua request `401` paralel mengirim refresh token yang sama dua kali:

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
            // Pakai Dio terpisah agar tidak masuk ke interceptor yang sama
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

String extractDioError(Object error, [String fallback = 'Terjadi kesalahan']) {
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

## Referensi Dokumentasi Resmi

- [Package `dio` di pub.dev](https://pub.dev/packages/dio)
- [Package `flutter_secure_storage` di pub.dev](https://pub.dev/packages/flutter_secure_storage)
- [Android Emulator Networking (`10.0.2.2`)](https://developer.android.com/studio/run/emulator-networking)

## Challenge

### Challenge 1: Izinkan HTTP Lokal di Android saat Development

Di Android modern, trafik HTTP non-HTTPS (`http://10.0.2.2:8080`) bisa diblokir oleh kebijakan cleartext. Sebutkan atribut yang perlu ditambahkan di `android/app/src/main/AndroidManifest.xml` selama development lokal.

<details>
<summary>Lihat solusi</summary>

Tambahkan `android:usesCleartextTraffic="true"` pada tag `<application>` di `android/app/src/main/AndroidManifest.xml` (atau gunakan `network_security_config.xml` yang hanya mengizinkan `10.0.2.2` / `localhost`, lalu pastikan memakai HTTPS di produksi).

</details>

### Challenge 2: Tambahkan `LogInterceptor` Hanya di Mode Debug

Tambahkan `LogInterceptor` milik Dio ke `DioClient` tetapi aktif hanya saat `kDebugMode` bernilai `true`.

<details>
<summary>Lihat solusi</summary>

```dart
import 'package:flutter/foundation.dart';

if (kDebugMode) {
  dio.interceptors.add(
    LogInterceptor(requestBody: true, responseBody: true),
  );
}
```

</details>

## Ringkasan

- `FlutterSecureStorage` menyimpan `access_token` dan `refresh_token` secara aman di Keystore/Keychain perangkat.
- `ApiConfig` menyesuaikan Base URL otomatis untuk Android emulator (`10.0.2.2:8080`), iOS simulator (`localhost:8080`), atau `--dart-define`.
- `QueuedInterceptorsWrapper` menangani auto-refresh JWT pada `401` secara berurutan agar kompatibel dengan Refresh Token Rotation di backend Go.

Lanjut ke [Auth Flow di Flutter: AuthService, Login, Register, Logout, dan Auto-Login](/blog/flutter-dasar-10-auth-login-register).
