---
title: "Getting Started with Kotlin & Jetpack Compose: Android Studio Setup and Your First App"
---

# Getting Started with Kotlin & Jetpack Compose: Android Studio Setup and Your First App

Jetpack Compose is Google's modern declarative UI toolkit for building native Android applications with **Kotlin**. In this twelve-part zero-to-hero series, you will go from Android Studio setup, Kotlin essentials, Compose layouts, MVVM + Coroutines, and RoomDB all the way to integrating a native Android app with our [Go Clean Architecture REST API](/en/blog/golang-clean-api-01-setup-clean-arch) (JWT Auth + Refresh Tokens, Avatar Image CRUD, and Todo CRUD).

## Why Jetpack Compose?

Compared to traditional XML Views, Jetpack Compose modernizes Android development:

- **100% declarative Kotlin**: no more juggling XML layout files alongside `findViewById` or `ViewBinding`.
- **UI always reflects state**: update state and Compose automatically updates only the affected UI nodes (**recomposition**).
- **Material 3 out of the box**: modern components (`Scaffold`, `TopAppBar`, `FilterChip`, `ModalBottomSheet`) with built-in dark theme and Dynamic Color support.
- **Seamless ecosystem interop**: works naturally with Kotlin Coroutines, Flow, Room, Retrofit, and Coil.

## Installing Android Studio and Creating a Project

1. Download and install the latest **Android Studio** from [developer.android.com/studio](https://developer.android.com/studio).
2. Let the setup wizard install the **Android SDK**, **Platform Tools**, and create an **Android Virtual Device (AVD / Emulator)**.
3. Click **New Project** -> choose **Empty Activity** (Material 3 Compose template).
4. Configure the project:
   - **Name**: `TodoComposeApp`
   - **Package name**: `com.example.todocompose`
   - **Minimum SDK**: `API 24 (Android 7.0)` or higher
   - **Build configuration language**: `Kotlin DSL (build.gradle.kts)`

## Modern Android Project Layout

```text
TodoComposeApp/
├── app/
│   ├── build.gradle.kts        # App dependencies, compileSdk, Compose settings
│   └── src/
│       └── main/
│           ├── AndroidManifest.xml
│           └── java/com/example/todocompose/
│               ├── MainActivity.kt
│               └── ui/theme/   # Color.kt, Theme.kt, Type.kt
├── gradle/
│   └── libs.versions.toml      # Version Catalog managing library versions
└── settings.gradle.kts
```

Modern Android Studio templates centralize dependency versions in `gradle/libs.versions.toml` using the **Compose BOM (Bill of Materials)** so all Compose artifacts stay version-aligned.

## Your First Compose App (`MainActivity.kt`)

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
                text = "Hello, Jetpack Compose!",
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

Click **Run** (`Shift + F10`) to launch on your emulator, or open the **Split/Design** pane to inspect `@Preview` without booting an emulator.

## Official Documentation

- [Jetpack Compose Overview](https://developer.android.com/compose)
- [Official Jetpack Compose Tutorial](https://developer.android.com/develop/ui/compose/tutorial)
- [Android Studio Download & Setup](https://developer.android.com/studio)
- [Compose BOM (Bill of Materials)](https://developer.android.com/develop/ui/compose/bom)

## Challenges

### Challenge 1: Run the App and Add a Dark Mode `@Preview`

Create `TodoComposeApp`, add `WelcomeScreen`, and create a second `@Preview` annotated with `uiMode = Configuration.UI_MODE_NIGHT_YES`.

<details>
<summary>Show solution</summary>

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

### Challenge 2: Parameterize `WelcomeScreen`

Update `WelcomeScreen` to accept `userName: String = "Developer"` and display `"Hello, $userName!"`.

<details>
<summary>Show solution</summary>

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
                text = "Hello, $userName!",
                style = MaterialTheme.typography.headlineSmall
            )
        }
    }
}
```

</details>

## Summary

- Jetpack Compose builds Android UIs declaratively in pure Kotlin with no XML layouts.
- `setContent { ... }` inside `ComponentActivity` is the entry point for your Composable tree.
- `@Preview` lets you verify light and dark layouts directly inside Android Studio.

Next: [Kotlin Essentials for Compose: Null Safety, Data Classes, Lambdas, and @Composable](/en/blog/compose-dasar-02-kotlin-dasar-composable).
