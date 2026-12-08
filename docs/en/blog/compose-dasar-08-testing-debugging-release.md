---
title: "Debugging, Compose UI Testing, and Android Release Builds (APK & AAB)"
---

# Debugging, Compose UI Testing, and Android Release Builds (APK & AAB)

Before connecting our Android app to the Go backend, let's lock in engineering fundamentals: inspecting recompositions with Layout Inspector, writing unit and Compose UI tests, and producing optimized release APKs and Android App Bundles (AAB).

## Debugging with Logcat and Layout Inspector

- **Logcat**: filter logs by package (`package:mine`) or custom tag with `Log.d("TodoApp", "message")`.
- **Layout Inspector**: open **Tools -> Layout Inspector** in Android Studio to inspect the Composable tree and check **Recomposition Counts**. If a composable recomposes hundreds of times unnecessarily, check for unstable lambdas or state read too high in the tree.
- **App Inspection**: inspect live Room tables, OkHttp/Retrofit network traffic (Network Inspector), and background workers.

## Compose UI Testing (`createComposeRule`)

Compose provides semantic UI tests that verify behavior from the user's perspective (matching text, `contentDescription`, or `testTag`):

Add test dependencies in `app/build.gradle.kts`:

```kotlin
dependencies {
    androidTestImplementation(platform("androidx.compose:compose-bom:2024.12.01"))
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
```

Example `app/src/androidTest/.../AddTodoFormTest.kt`:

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

        composeRule.onNodeWithText("Save Todo").performClick()
        composeRule.onNodeWithText("Title cannot be empty").assertIsDisplayed()
    }

    @Test
    fun validInput_triggersSubmitCallback() {
        var submittedTitle = ""
        composeRule.setContent {
            AddTodoForm(onSubmit = { title, _ -> submittedTitle = title })
        }

        composeRule.onNodeWithText("Todo Title").performTextInput("Learn Compose")
        composeRule.onNodeWithText("Save Todo").performClick()

        assertEquals("Learn Compose", submittedTitle)
    }
}
```

Run local unit tests and instrumented tests via Gradle:

```bash
./gradlew testDebugUnitTest
./gradlew connectedDebugAndroidTest
```

## Release Builds (R8 Minify, APK, and App Bundle)

Enable **R8 (`isMinifyEnabled = true` and `isShrinkResources = true`)** inside `buildTypes.release` in `app/build.gradle.kts` to shrink APK size and obfuscate bytecode:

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

Build release artifacts with Gradle:

```bash
# Release APK (for direct device testing)
./gradlew assembleRelease

# Android App Bundle / AAB (required for Google Play Store)
./gradlew bundleRelease
```

Always keep release signing keystores (`.jks`) and passwords outside Git (via `local.properties` or CI/CD secrets).

## Official Documentation

- [Testing Your Compose Layout](https://developer.android.com/develop/ui/compose/testing)
- [Layout Inspector & Recomposition Counts](https://developer.android.com/studio/debug/layout-inspector)
- [Shrink, Obfuscate, and Optimize Your App (R8)](https://developer.android.com/build/shrink-code)
- [Sign and Build Your App for Release](https://developer.android.com/studio/publish/app-signing)

## Challenges

### Challenge 1: Run a Local Unit Test via Gradle

Write a unit test under `src/test/` checking that `UserProfile.initials()` (from part 02) returns `"T"` for `"tegar"` and `"?"` for blank input `"   "`, then run `./gradlew testDebugUnitTest`.

<details>
<summary>Show solution</summary>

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

Run:

```bash
./gradlew testDebugUnitTest
```

</details>

### Challenge 2: Why Care About R8 with JSON Serialization?

Explain what can break under `isMinifyEnabled = true` if reflection-based JSON libraries deserialize Go API responses in a release build.

<details>
<summary>Show solution</summary>

R8 renames model properties to short names (`a`, `b`, `c`) and strips unused reflection constructors, causing JSON deserialization to fail only in release builds. Using `kotlinx.serialization` (compile-time code generation without reflection) or adding explicit `@Keep`/`@SerializedName` + ProGuard rules prevents this.

</details>

## Summary

- Layout Inspector helps diagnose layout bugs and excessive recompositions.
- `createComposeRule()` tests Compose flows cleanly and deterministically.
- Enable R8 for release builds and generate `.aab` bundles for Play Store publishing.

Next: connect this Android app to our Go backend in [Integrating Go API: Retrofit, OkHttp, Token Storage, and Auto JWT Refresh Token](/en/blog/compose-dasar-09-retrofit-okhttp-jwt-refresh).
