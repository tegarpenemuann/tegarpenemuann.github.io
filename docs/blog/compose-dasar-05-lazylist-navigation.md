---
title: "LazyColumn, LazyVerticalGrid, dan Navigation Compose"
---

# LazyColumn, LazyVerticalGrid, dan Navigation Compose

Untuk menampilkan daftar panjang seperti daftar Todo atau galeri foto tanpa menguras memori, Jetpack Compose menyediakan `LazyColumn` dan `LazyVerticalGrid` (pengganti `RecyclerView`). Sedangkan untuk berpindah antar layar (`Login`, `Register`, `Todos`, `Profile`), kita memakai **Navigation Compose**.

## Daftar Efisien dengan `LazyColumn` dan `key`

`LazyColumn` hanya merender item yang sedang terlihat di viewport layar. Selalu berikan parameter `key = { it.id }` agar Compose bisa melacak item saat ada penghapusan, penyisipan, atau pengurutan ulang:

```kotlin
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun TodoLazyList(
    todos: List<TodoItem>,
    onToggle: (TodoItem) -> Unit,
    onDelete: (TodoItem) -> Unit,
    modifier: Modifier = Modifier
) {
    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        items(items = todos, key = { it.id }) { todo ->
            TodoRowCard(
                title = todo.title,
                description = todo.description,
                completed = todo.completed,
                onToggle = { onToggle(todo) },
                onDelete = { onDelete(todo) }
            )
        }
    }
}
```

Untuk tampilan grid 2 kolom (seperti galeri foto), ganti dengan `LazyVerticalGrid(columns = GridCells.Fixed(2), ...)`.

## Navigasi Antar Layar dengan Navigation Compose

Tambahkan dependency `navigation-compose` di `app/build.gradle.kts`:

```kotlin
dependencies {
    implementation("androidx.navigation:navigation-compose:2.8.5")
}
```

Definisikan nama rute yang konsisten dalam `object Routes`, lalu rangkai dengan `NavHost` dan `rememberNavController()`:

```kotlin
import androidx.compose.runtime.Composable
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController

object Routes {
    const val LOGIN = "login"
    const val REGISTER = "register"
    const val TODOS = "todos"
    const val PROFILE = "profile"
}

@Composable
fun AppNavGraph(startDestination: String) {
    val navController = rememberNavController()

    NavHost(
        navController = navController,
        startDestination = startDestination
    ) {
        composable(Routes.LOGIN) {
            // LoginScreen(...)
        }
        composable(Routes.REGISTER) {
            // RegisterScreen(...)
        }
        composable(Routes.TODOS) {
            // TodosScreen(onOpenProfile = { navController.navigate(Routes.PROFILE) })
        }
        composable(Routes.PROFILE) {
            // ProfileScreen(onBack = { navController.popBackStack() })
        }
    }
}
```

Tips penting saat berpindah setelah login atau logout: bersihkan back stack agar tombol **Back** Android tidak mengembalikan user ke layar Login setelah sukses masuk:

```kotlin
navController.navigate(Routes.TODOS) {
    popUpTo(Routes.LOGIN) { inclusive = true }
}
```

## Referensi Dokumentasi Resmi

- [Lists and Grids di Jetpack Compose](https://developer.android.com/develop/ui/compose/lists)
- [Navigating with Compose](https://developer.android.com/develop/ui/compose/navigation)

## Challenge

### Challenge 1: Empty State di `TodoLazyList`

Perbarui `TodoLazyList` agar menampilkan teks `"Belum ada todo. Tekan + untuk menambah."` di tengah layar ketika `todos.isEmpty()`.

<details>
<summary>Lihat solusi</summary>

```kotlin
if (todos.isEmpty()) {
    Box(
        modifier = modifier.fillMaxSize(),
        contentAlignment = Alignment.Center
    ) {
        Text("Belum ada todo. Tekan + untuk menambah.")
    }
    return
}
```

</details>

### Challenge 2: Kirim Argumen `todoId` ke Halaman Detail

Tulis definisi rute `detail/{todoId}` menggunakan `navArgument("todoId") { type = NavType.LongType }` di dalam `NavHost`.

<details>
<summary>Lihat solusi</summary>

```kotlin
composable(
    route = "detail/{todoId}",
    arguments = listOf(navArgument("todoId") { type = NavType.LongType })
) { backStackEntry ->
    val todoId = backStackEntry.arguments?.getLong("todoId") ?: 0L
    TodoDetailScreen(todoId = todoId)
}
```

</details>

## Ringkasan

- `LazyColumn` dan `LazyVerticalGrid` merender item secara lazy; selalu sertakan `key = { it.id }`.
- `NavHost` + `rememberNavController()` mengelola tumpukan layar secara deklaratif.
- Gunakan `popUpTo(...) { inclusive = true }` saat berpindah dari alur Login ke Home atau saat Logout.

Lanjut ke [Arsitektur MVVM: ViewModel, Kotlin Coroutines, dan StateFlow](/blog/compose-dasar-06-viewmodel-coroutines-flow).
