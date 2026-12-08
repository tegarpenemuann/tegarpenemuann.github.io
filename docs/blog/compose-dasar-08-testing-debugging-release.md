---
title: "Debugging, Compose UI Testing, dan Build Release Android (APK & AAB)"
---

# Debugging, Compose UI Testing, dan Build Release Android (APK & AAB)

Sebelum kita mengintegrasikan aplikasi dengan backend Go, mari kuasai dulu fondasi kualitas aplikasi Android: memantau recomposition dengan Layout Inspector, menulis unit test dan Compose UI test, serta membangun APK dan Android App Bundle (AAB) release yang teroptimasi.

## Debugging dengan Logcat dan Layout Inspector

- **Logcat**: filter log berdasarkan package aplikasi (`package:mine`) atau tag kustom memakai `Log.d("TodoApp", "pesan")`.
- **Layout Inspector**: buka menu **Tools -> Layout Inspector** di Android Studio untuk memeriksa hierarki Composable sekaligus melihat **Recomposition Count**. Jika satu komponen mengalami ratusan recomposition padahal datanya tidak berubah, cek apakah ada lambda tidak stabil atau state yang dibaca terlalu tinggi di pohon widget.
- **App Inspection**: pantau isi tabel Room, traffic HTTP OkHttp/Retrofit (Network Inspector), dan background worker secara real-time.

## Compose UI Testing (`createComposeRule`)

Compose menyediakan API testing semantik yang memeriksa perilaku layar dari perspektif pengguna (berdasarkan teks, `contentDescription`, atau `testTag`):

Tambahkan dependency test di `app/build.gradle.kts`:

```kotlin
dependencies {
    androidTestImplementation(platform("androidx.compose:compose-bom:2024.12.01"))
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
```

Contoh test `app/src/androidTest/.../AddTodoFormTest.kt`:

```kotlin
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

class AddTodoFormTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun emptyTitle_showsValidationError() {
        composeRule.setContent {
            AddTodoForm(onSubmit = { _, _ -> })
        }

        composeRule.onNodeWithText("Simpan Todo").performClick()
        composeRule.onNodeWithText("Judul tidak boleh kosong").assertIsDisplayed()
    }

    @Test
    fun validInput_triggersSubmitCallback() {
        var submittedTitle = ""
        composeRule.setContent {
            AddTodoForm(onSubmit = { title, _ -> submittedTitle = title })
        }

        composeRule.onNodeWithText("Judul Todo").performTextInput("Belajar Compose")
        composeRule.onNodeWithText("Simpan Todo").performClick()

        assertEquals("Belajar Compose", submittedTitle)
    }
}
```

Jalankan unit test lokal dan instrumented test lewat Gradle:

```bash
./gradlew testDebugUnitTest
./gradlew connectedDebugAndroidTest
```

## Build Release (R8 Minify, APK, dan App Bundle)

Aktifkan **R8 (`isMinifyEnabled = true` dan `isShrinkResources = true`)** di blok `buildTypes.release` pada `app/build.gradle.kts` untuk mengecilkan ukuran aplikasi sekaligus meng-obfuscate bytecode:

```kotlin
buildTypes {
    release {
        isMinifyEnabled = true
        isShrinkResources = true
        proguardFiles(
            getDefaultProguardFile("proguard-android-optimize.txt"),
            "proguard-rules.pro"
        )
    }
}
```

Bangun paket distribusi lewat Gradle:

```bash
# APK release (untuk pengujian langsung di perangkat)
./gradlew assembleRelease

# Android App Bundle / AAB (format wajib untuk Google Play Store)
./gradlew bundleRelease
```

Jangan lupa simpan file keystore signing (`.jks`) dan password-nya di luar Git (misalnya melalui `local.properties` atau environment variable CI/CD).

## Referensi Dokumentasi Resmi

- [Testing Your Compose Layout](https://developer.android.com/develop/ui/compose/testing)
- [Layout Inspector & Recomposition Counts](https://developer.android.com/studio/debug/layout-inspector)
- [Shrink, Obfuscate, and Optimize Your App (R8)](https://developer.android.com/build/shrink-code)
- [Sign and Build Your App for Release](https://developer.android.com/studio/publish/app-signing)

## Challenge

### Challenge 1: Jalankan Unit Test Gradle di Proyek Kamu

Buat unit test di `src/test/` untuk memverifikasi `UserProfile.initials()` (dari part 02) mengembalikan `"T"` untuk `"tegar"` dan `"?"` untuk string kosong `"   "`, lalu jalankan dengan `./gradlew testDebugUnitTest`.

<details>
<summary>Lihat solusi</summary>

```kotlin
import org.junit.Assert.assertEquals
import org.junit.Test

class UserProfileTest {
    @Test
    fun initials_returnsUppercaseFirstLetterOrFallback() {
        val user = UserProfile(1, "tegar", "tegar@example.com")
        val blank = UserProfile(2, "   ", "blank@example.com")

        assertEquals("T", user.initials())
        assertEquals("?", blank.initials())
    }
}
```

Jalankan:

```bash
./gradlew testDebugUnitTest
```

</details>

### Challenge 2: Kenapa Wajib Menambahkan Rule ProGuard/R8 untuk Model JSON?

Jelaskan apa yang bisa terjadi saat `isMinifyEnabled = true` jika library serialisasi JSON (seperti Gson/Moshi tanpa anotasi `@Keep` atau Kotlinx Serialization) men-deserialize response API Go di build release.

<details>
<summary>Lihat solusi</summary>

R8 dapat mengganti nama field class model menjadi huruf pendek (`a`, `b`, `c`) atau menghapus constructor yang hanya dipanggil lewat reflection, sehingga parsing JSON gagal di build release walau lancar di debug. Solusinya: gunakan `kotlinx.serialization` (code generation tanpa reflection) atau tambahkan `@SerializedName` + `@Keep` / rule di `proguard-rules.pro`.

</details>

## Ringkasan

- Layout Inspector membantu memverifikasi struktur UI dan mendeteksi recomposition berlebihan.
- `createComposeRule()` menguji alur UI secara deklaratif dan deterministik.
- Aktifkan R8 di build release dan bangun `.aab` untuk distribusi Play Store.

Lanjut ke praktik integrasi fullstack bersama backend Go di [Integrasi API Go: Retrofit, OkHttp, Token Storage, dan Auto Refresh Token JWT](/blog/compose-dasar-09-retrofit-okhttp-jwt-refresh).
