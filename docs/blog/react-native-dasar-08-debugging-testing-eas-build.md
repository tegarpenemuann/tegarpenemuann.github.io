---
title: "Debugging, Testing dengan Jest, dan Build Produksi APK/AAB dengan EAS Build"
---

# Debugging, Testing dengan Jest, dan Build Produksi APK/AAB dengan EAS Build

Di bagian penutup seri **React Native** ini, kita merapikan workflow produksi untuk aplikasi mobile yang terhubung ke REST API Go: debugging dengan React Native DevTools, pengujian otomatis menggunakan `jest-expo` dan React Native Testing Library, serta membangun APK/AAB/IPA siap rilis memakai **EAS Build**.

## Debugging dan Type-Checking

Sebelum build atau rilis, biasakan menjalankan pemeriksaan tipe TypeScript:

```bash
npx tsc --noEmit
```

Saat aplikasi berjalan dengan `npx expo start`, tekan tombol **`j`** di terminal untuk membuka **React Native DevTools** (debugger resmi berbasis Chrome DevTools) yang menyediakan:

- **Console & Breakpoints**: menelusuri alur refresh token dan state context secara step-by-step.
- **Network Inspector**: melihat payload JSON, multipart upload avatar, header `Authorization`, dan status `401` -> `/auth/refresh` -> retry `200 OK`.
- **React Components & Profiler**: melacak komponen yang terlalu sering re-render.

## Testing Komponen dengan `jest-expo` dan Testing Library

Pasang dependency testing:

```bash
npx expo install jest-expo jest @types/jest
npm install -D @testing-library/react-native
```

Tambahkan konfigurasi Jest di `package.json`:

```json
{
  "scripts": {
    "test": "jest",
    "typecheck": "tsc --noEmit"
  },
  "jest": {
    "preset": "jest-expo"
  }
}
```

Contoh test `components/__tests__/TodoCard.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react-native'
import { TodoCard } from '../TodoCard'

describe('TodoCard', () => {
  it('menampilkan judul dan memanggil callback onToggle saat ditekan', () => {
    const onToggle = jest.fn()
    const onDelete = jest.fn()

    render(
      <TodoCard
        title="Integrasi API Go"
        description="JWT Refresh Token"
        completed={false}
        onToggle={onToggle}
        onDelete={onDelete}
      />
    )

    fireEvent.press(screen.getByText('Integrasi API Go'))
    expect(onToggle).toHaveBeenCalledTimes(1)

    fireEvent.press(screen.getByText('Hapus'))
    expect(onDelete).toHaveBeenCalledTimes(1)
  })
})
```

Jalankan test:

```bash
npm test
```

## Build Produksi APK / AAB / IPA dengan EAS Build

Untuk distribusi nyata (uji coba APK internal maupun upload AAB ke Google Play Store dan IPA ke App Store), gunakan **EAS CLI**:

```bash
npm install -g eas-cli
eas login
eas build:configure
```

Konfigurasi `eas.json` dengan dua profile (`preview` menghasilkan `.apk` untuk testing langsung di HP, dan `production` menghasilkan `.aab` untuk Play Store + `EXPO_PUBLIC_API_BASE_URL` HTTPS produksi):

```json
{
  "cli": { "version": ">= 12.0.0" },
  "build": {
    "preview": {
      "distribution": "internal",
      "android": { "buildType": "apk" },
      "env": {
        "EXPO_PUBLIC_API_BASE_URL": "https://api-staging.domainkamu.com"
      }
    },
    "production": {
      "android": { "buildType": "app-bundle" },
      "env": {
        "EXPO_PUBLIC_API_BASE_URL": "https://api.domainkamu.com"
      }
    }
  }
}
```

Jalankan build:

```bash
# APK untuk uji coba di HP Android
eas build --platform android --profile preview

# App Bundle (.aab) untuk Google Play Store
eas build --platform android --profile production
```

Jika ingin build Android secara lokal tanpa cloud, kamu juga bisa memakai `npx expo prebuild` lalu `./gradlew assembleRelease` (atau `eas build --local`).

## Checklist Rilis Bersama Backend Go

- Pastikan `EXPO_PUBLIC_API_BASE_URL` di profile produksi memakai **HTTPS** (bukan `http://10.0.2.2` atau IP LAN).
- Pastikan `bundleIdentifier` (iOS) dan `package` (Android) di `app.json` unik.
- Pastikan backend Go sudah memasang TLS, rate limiting pada `/auth/login`, dan penyimpanan avatar persisten (volume atau S3/MinIO).
- Jalankan `npm run typecheck` dan `npm test` di CI sebelum memicu build release.

## Referensi Dokumentasi Resmi

- [Expo Unit Testing dengan Jest](https://docs.expo.dev/develop/unit-testing/)
- [EAS Build Documentation](https://docs.expo.dev/build/introduction/)
- [React Native DevTools](https://reactnative.dev/docs/react-native-devtools)

## Challenge

### Challenge 1: Jalankan Audit `typecheck` dan `test`

Jalankan `npm run typecheck` dan `npm test` pada proyek React Native kamu dan pastikan keduanya lulus tanpa error.

<details>
<summary>Lihat solusi</summary>

```bash
npm run typecheck
npm test
```

Pastikan exit code `0` untuk kedua perintah.

</details>

### Challenge 2: Uji Lintas Platform (Go + ReactTS + Flutter + Kotlin Compose + React Native)

Login menggunakan akun yang sama di **React Native** dan salah satu client lain (web ReactTS / Flutter / Kotlin Compose) yang sama-sama terhubung ke backend Go Docker. Uji upload avatar dan buat todo di React Native, lalu pastikan langsung tampil di client lain!

<details>
<summary>Lihat solusi</summary>

1. Pastikan backend Go berjalan lewat `docker compose up -d --build`.
2. Jalankan React Native dengan `npx expo start` dan pilih Android Emulator (`a`) atau iOS Simulator (`i`).
3. Login, unggah foto profil baru di `Profile`, dan tambah todo di `Todos`.
4. Cek langsung dari Swagger UI (`http://localhost:8080/swagger/index.html`) atau client web/mobile lain untuk memverifikasi seluruh data tersinkronisasi dari PostgreSQL.

</details>

## Ringkasan

- React Native DevTools memudahkan inspeksi request multipart, JWT refresh rotation, dan profiling render.
- `jest-expo` + `@testing-library/react-native` memverifikasi perilaku komponen secara cepat.
- EAS Build (`eas.json`) mengelola environment URL produksi (HTTPS) serta build `.apk`, `.aab`, dan `.ipa` secara reproducible.
- Dengan selesainya seri ini, satu **Go Clean Architecture REST API** kini bisa diimplementasikan secara penuh di 4 ekosistem client: **ReactTS (Web)**, **Flutter**, **Kotlin Jetpack Compose**, dan **React Native (Expo)**.
