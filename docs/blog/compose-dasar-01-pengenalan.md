---
title: "Pengenalan Kotlin & Jetpack Compose: Setup Android Studio dan Aplikasi Pertama"
---

# Pengenalan Kotlin & Jetpack Compose: Setup Android Studio dan Aplikasi Pertama

Jetpack Compose adalah toolkit UI deklaratif modern resmi dari Google untuk membangun aplikasi Android native menggunakan bahasa **Kotlin**. Di seri 12 bagian zero to hero ini, kita akan belajar mulai dari instalasi Android Studio, dasar Kotlin, UI Compose, MVVM + Coroutines, RoomDB, hingga mengintegrasikan aplikasi Android native ke [REST API Go Clean Architecture](/blog/golang-clean-api-01-setup-clean-arch) (Auth JWT + Refresh Token, Upload Avatar Image, dan Todo CRUD).

## Kenapa Jetpack Compose?

Dibanding pendekatan XML View tradisional, Jetpack Compose membawa perubahan besar pada produktivitas developer Android:

- **Deklaratif sepenuhnya dengan Kotlin**: tidak perlu lagi memisahkan file layout XML dan `findViewById`/`ViewBinding`.
- **UI selalu sinkron dengan state**: cukup ubah state, dan Compose otomatis memperbarui bagian UI yang terdampak (**recomposition**).
- **Material 3 bawaan**: komponen modern (`Scaffold`, `TopAppBar`, `FilterChip`, `ModalBottomSheet`) siap dipakai dengan dukungan tema gelap/terang dan Dynamic Color.
- **Interop mulus**: tetap bisa digabungkan dengan library Android ekosistem Kotlin seperti Coroutines, Flow, Room, Retrofit, dan Coil.

## Install Android Studio dan Membuat Proyek Baru

1. Unduh dan instal **Android Studio** versi terbaru dari [developer.android.com/studio](https://developer.android.com/studio).
2. Saat pertama kali dibuka, biarkan wizard mengunduh **Android SDK**, **Platform Tools**, dan membuat satu **Android Virtual Device (AVD / Emulator)**.
3. Klik **New Project** -> pilih template **Empty Activity** (berlogo Compose Material 3).
4. Isi konfigurasi proyek:
   - **Name**: `TodoComposeApp`
   - **Package name**: `com.example.todocompose`
   - **Minimum SDK**: `API 24 (Android 7.0)` atau lebih baru
   - **Build configuration language**: `Kotlin DSL (build.gradle.kts)`

## Struktur Proyek Android Modern

```text
TodoComposeApp/
├── app/
│   ├── build.gradle.kts        # Dependency app, compileSdk, Compose config
│   └── src/
│       └── main/
│           ├── AndroidManifest.xml
│           └── java/com/example/todocompose/
│               ├── MainActivity.kt
│               └── ui/theme/   # Color.kt, Theme.kt, Type.kt
├── gradle/
│   └── libs.versions.toml      # Version Catalog untuk mengelola versi library
└── settings.gradle.kts
```

Mulai Android Studio modern, versi dependency dikelola terpusat di `gradle/libs.versions.toml` memakai **Compose BOM (Bill of Materials)** agar seluruh library Compose selalu memakai versi yang saling kompatibel.

## Aplikasi Compose Pertama (`MainActivity.kt`)

```kotlin
package com.example.todocompose

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.Preview

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            MaterialTheme {
                WelcomeScreen()
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WelcomeScreen() {
    Scaffold(
        topBar = {
            TopAppBar(title = { Text("Todo Compose") })
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = "Halo, Jetpack Compose!",
                style = MaterialTheme.typography.headlineSmall
            )
        }
    }
}

@Preview(showBackground = true)
@Composable
fun WelcomeScreenPreview() {
    MaterialTheme {
        WelcomeScreen()
    }
}
```

Tekan tombol **Run** di Android Studio (atau `Shift + F10`) untuk menjalankan di emulator, atau buka panel **Split/Design** untuk melihat `@Preview` tanpa perlu menjalankan emulator.

## Referensi Dokumentasi Resmi

- [Dokumentasi Resmi Jetpack Compose](https://developer.android.com/compose)
- [Tutorial Resmi Jetpack Compose](https://developer.android.com/develop/ui/compose/tutorial)
- [Setup Android Studio](https://developer.android.com/studio)
- [Compose BOM (Bill of Materials)](https://developer.android.com/develop/ui/compose/bom)

## Challenge

### Challenge 1: Jalankan Aplikasi dan Aktifkan `@Preview`

Buat proyek baru `TodoComposeApp`, tempel `WelcomeScreen` di atas, lalu tambahkan `@Preview` kedua khusus mode gelap menggunakan `uiMode = Configuration.UI_MODE_NIGHT_YES`.

<details>
<summary>Lihat solusi</summary>

```kotlin
import android.content.res.Configuration
import androidx.compose.material3.darkColorScheme

@Preview(
    name = "Dark Mode",
    showBackground = true,
    uiMode = Configuration.UI_MODE_NIGHT_YES
)
@Composable
fun WelcomeScreenDarkPreview() {
    MaterialTheme(colorScheme = darkColorScheme()) {
        WelcomeScreen()
    }
}
```

</details>

### Challenge 2: Tambahkan Parameter Nama pada `WelcomeScreen`

Ubah `WelcomeScreen` agar menerima parameter `userName: String` (dengan nilai default `"Developer"`) dan menampilkan `"Halo, $userName!"`.

<details>
<summary>Lihat solusi</summary>

```kotlin
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WelcomeScreen(userName: String = "Developer") {
    Scaffold(
        topBar = { TopAppBar(title = { Text("Todo Compose") }) }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = "Halo, $userName!",
                style = MaterialTheme.typography.headlineSmall
            )
        }
    }
}
```

</details>

## Ringkasan

- Jetpack Compose membangun UI Android secara deklaratif langsung di Kotlin tanpa XML.
- `setContent { ... }` di `ComponentActivity` menjadi titik masuk pohon Composable.
- `@Preview` memungkinkan kamu melihat tampilan UI secara instan langsung di Android Studio.

Lanjut ke [Dasar Kotlin untuk Compose: Null Safety, Data Class, Lambda, dan @Composable](/blog/compose-dasar-02-kotlin-dasar-composable).
