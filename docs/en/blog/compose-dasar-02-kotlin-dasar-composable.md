---
title: "Kotlin Essentials for Compose: Null Safety, Data Classes, Lambdas, and @Composable"
---

# Kotlin Essentials for Compose: Null Safety, Data Classes, Lambdas, and @Composable

Jetpack Compose leans heavily on expressive **Kotlin** features such as null safety, `data class`, `sealed interface`, default parameters, and trailing lambdas. Mastering these idioms makes writing Compose UIs feel natural and concise.

## `val` vs `var` and Null Safety

Prefer `val` (read-only) over `var` (mutable). Types in Kotlin are **non-nullable** by default, eliminating most `NullPointerException` crashes at compile time:

```kotlin
val appName: String = "TodoApp"       // Read-only, non-nullable
var counter: Int = 0                  // Mutable

val avatarUrl: String? = null         // Nullable (marked with ?)
val length: Int = avatarUrl?.length ?: 0   // Safe call (?.) + Elvis operator (?:)
```

- `?.` (safe call): accesses a property/method only if non-null.
- `?:` (Elvis operator): supplies a fallback when the left expression evaluates to `null`.
- Avoid `!!` unless null is truly impossible.

## `data class` and `sealed interface`

A `data class` auto-generates `equals()`, `hashCode()`, `toString()`, and **`copy()`**, which is essential for immutable state updates in Compose:

```kotlin
data class TodoItem(
    val id: Long,
    val title: String,
    val description: String = "",
    val completed: Boolean = false
)

val first = TodoItem(id = 1, title = "Learn Compose")
val done = first.copy(completed = true) // Returns a fresh copy without mutating first
```

A `sealed interface` models mutually exclusive UI states cleanly:

```kotlin
sealed interface UiState<out T> {
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String) : UiState<Nothing>
}
```

When handled in a `when (state)` expression, the Kotlin compiler guarantees every branch is covered.

## Trailing Lambdas and Slot APIs in `@Composable`

Compose syntax (`Column { Text("Hello") }`) works thanks to Kotlin **trailing lambdas**: whenever a function's last parameter is a lambda, it can be placed outside the parentheses.

Building a reusable card wrapper using the **Slot API** pattern (`content: @Composable () -> Unit`):

```kotlin
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun SectionCard(
    title: String,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    Card(modifier = modifier) {
        Column(modifier = Modifier.padding(16.dp)) {
            Text(text = title, style = MaterialTheme.typography.titleMedium)
            content()
        }
    }
}

@Composable
fun DemoCard() {
    SectionCard(title = "Today's Summary") {
        Text("3 todos done, 2 remaining.")
    }
}
```

## Official Documentation

- [Official Kotlin Documentation](https://kotlinlang.org/docs/home.html)
- [Kotlin Null Safety](https://kotlinlang.org/docs/null-safety.html)
- [Kotlin Data Classes](https://kotlinlang.org/docs/data-classes.html)
- [Thinking in Compose](https://developer.android.com/develop/ui/compose/mental-model)

## Challenges

### Challenge 1: `UserProfile` Data Class with `initials()`

Define `data class UserProfile(val id: Long, val name: String, val email: String, val avatarUrl: String?)` with an `initials(): String` method returning the uppercase first letter of `name` (or `"?"` when blank).

<details>
<summary>Show solution</summary>

```kotlin
data class UserProfile(
    val id: Long,
    val name: String,
    val email: String,
    val avatarUrl: String? = null
) {
    fun initials(): String {
        val trimmed = name.trim()
        return if (trimmed.isEmpty()) "?" else trimmed.first().uppercase()
    }
}
```

</details>

### Challenge 2: Render `UiState<List<TodoItem>>` with `when`

Write a composable `TodoStateView(state: UiState<List<TodoItem>>)` displaying `CircularProgressIndicator()` for `Loading`, the error text for `Error`, and item count for `Success`.

<details>
<summary>Show solution</summary>

```kotlin
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable

@Composable
fun TodoStateView(state: UiState<List<TodoItem>>) {
    when (state) {
        is UiState.Loading -> CircularProgressIndicator()
        is UiState.Error -> Text("Error: ${state.message}")
        is UiState.Success -> Text("Total todos: ${state.data.size}")
    }
}
```

</details>

## Summary

- Use `val`, safe calls (`?.`), and Elvis (`?:`) for null-safe Kotlin code.
- `data class` + `.copy()` enable immutable state updates, while `sealed interface` makes UI states exhaustive at compile time.
- Trailing lambdas power Compose's Slot API (`@Composable () -> Unit`) for composable wrappers.

Next: [Layouts, Modifiers, Material 3 Styling, and Previews in Jetpack Compose](/en/blog/compose-dasar-03-layout-modifier-material3).
