---
title: "LazyColumn, LazyVerticalGrid, and Navigation Compose"
---

# LazyColumn, LazyVerticalGrid, and Navigation Compose

For scrolling collections such as todo lists or photo galleries without wasting memory, Jetpack Compose provides `LazyColumn` and `LazyVerticalGrid` (replacing `RecyclerView`). For screen-to-screen routing (`Login`, `Register`, `Todos`, `Profile`), we use **Navigation Compose**.

## Efficient Lists with `LazyColumn` and `key`

`LazyColumn` composes and lays out only visible items. Always supply `key = { it.id }` so Compose can preserve state and animate changes accurately on inserts, removals, and reorders:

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

For a 2-column gallery grid, swap in `LazyVerticalGrid(columns = GridCells.Fixed(2), ...)`.

## Screen Navigation with Navigation Compose

Add `navigation-compose` to `app/build.gradle.kts`:

```kotlin
dependencies {
    implementation("androidx.navigation:navigation-compose:2.8.5")
}
```

Define route constants in `object Routes` and wire them inside `NavHost`:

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

When transitioning after login or logout, pop the auth screen off the back stack so pressing the system Back button does not return to Login:

```kotlin
navController.navigate(Routes.TODOS) {
    popUpTo(Routes.LOGIN) { inclusive = true }
}
```

## Official Documentation

- [Lists and Grids in Jetpack Compose](https://developer.android.com/develop/ui/compose/lists)
- [Navigating with Compose](https://developer.android.com/develop/ui/compose/navigation)

## Challenges

### Challenge 1: Empty State in `TodoLazyList`

Update `TodoLazyList` to render `"No todos yet. Tap + to add one."` centered on screen when `todos.isEmpty()`.

<details>
<summary>Show solution</summary>

```kotlin
if (todos.isEmpty()) {
    Box(
        modifier = modifier.fillMaxSize(),
        contentAlignment = Alignment.Center
    ) {
        Text("No todos yet. Tap + to add one.")
    }
    return
}
```

</details>

### Challenge 2: Pass a `todoId` Route Argument

Define a `detail/{todoId}` route using `navArgument("todoId") { type = NavType.LongType }` inside `NavHost`.

<details>
<summary>Show solution</summary>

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

## Summary

- `LazyColumn` and `LazyVerticalGrid` render items lazily; always provide stable `key = { it.id }` lambdas.
- `NavHost` + `rememberNavController()` manage Compose screen stacks declaratively.
- Use `popUpTo(...) { inclusive = true }` on auth transitions so back navigation behaves properly.

Next: [MVVM Architecture: ViewModel, Kotlin Coroutines, and StateFlow](/en/blog/compose-dasar-06-viewmodel-coroutines-flow).
