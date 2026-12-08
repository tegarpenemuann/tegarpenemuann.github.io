---
title: "MVVM Architecture: ViewModel, Kotlin Coroutines, and StateFlow"
---

# MVVM Architecture: ViewModel, Kotlin Coroutines, and StateFlow

Placing networking, database queries, or business logic directly inside `@Composable` functions causes brittle code that breaks on screen rotation. Google's recommended Android architecture is **MVVM + Unidirectional Data Flow (UDF)** powered by **`ViewModel`**, **Kotlin Coroutines**, and **`StateFlow`**.

## Unidirectional Data Flow (UDF)

```text
UI (@Composable)
   |-- Events (login, add todo, refresh) --> ViewModel
   |<-- State (StateFlow<UiState>) --------- ViewModel
                                                |
                                       Repository / API / DB
```

- **State flows down** from `ViewModel` to UI via read-only `StateFlow`.
- **Events flow up** from user actions to `ViewModel` methods.
- `ViewModel` survives configuration changes and automatically cancels coroutines in `viewModelScope` when cleared.

## Setting Up ViewModel & Lifecycle Compose Dependencies

```kotlin
dependencies {
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
```

## Example `ViewModel` with `StateFlow` and `viewModelScope`

```kotlin
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class SampleTodoUiState(
    val items: List<TodoItem> = emptyList(),
    val isLoading: Boolean = false,
    val error: String? = null
)

class SampleTodoViewModel : ViewModel() {
    private val _uiState = MutableStateFlow(SampleTodoUiState())
    val uiState: StateFlow<SampleTodoUiState> = _uiState.asStateFlow()

    init {
        loadTodos()
    }

    fun loadTodos() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }
            try {
                delay(400) // Simulated I/O
                val sample = listOf(
                    TodoItem(1, "Set up Kotlin Compose", "Material 3"),
                    TodoItem(2, "Integrate Go API", "Retrofit + OkHttp")
                )
                _uiState.update { it.copy(items = sample, isLoading = false) }
            } catch (e: Exception) {
                _uiState.update { it.copy(isLoading = false, error = e.message) }
            }
        }
    }

    fun toggleCompleted(id: Long) {
        _uiState.update { state ->
            state.copy(
                items = state.items.map { item ->
                    if (item.id == id) item.copy(completed = !item.completed) else item
                }
            )
        }
    }
}
```

## Collecting `StateFlow` Safely with `collectAsStateWithLifecycle`

Always prefer `collectAsStateWithLifecycle()` over `collectAsState()` so flow collection pauses automatically when the app moves to the background:

```kotlin
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel

@Composable
fun SampleTodoRoute(vm: SampleTodoViewModel = viewModel()) {
    val state by vm.uiState.collectAsStateWithLifecycle()

    if (state.isLoading) {
        CircularProgressIndicator()
    } else {
        TodoLazyList(
            todos = state.items,
            onToggle = { vm.toggleCompleted(it.id) },
            onDelete = { /* ... */ }
        )
    }
}
```

## Side Effects in Compose (`LaunchedEffect`)

Use `LaunchedEffect` to run suspending one-shot effects whenever a key changes (such as displaying a `Snackbar` when `state.error` becomes non-null):

```kotlin
LaunchedEffect(state.error) {
    state.error?.let { msg ->
        snackbarHostState.showSnackbar(msg)
    }
}
```

## Official Documentation

- [Guide to App Architecture (Android)](https://developer.android.com/topic/architecture)
- [StateFlow and SharedFlow on Android](https://developer.android.com/kotlin/flow/stateflow-and-sharedflow)
- [Side-Effects in Compose (`LaunchedEffect`)](https://developer.android.com/develop/ui/compose/side-effects)
- [Kotlin Coroutines on Android](https://developer.android.com/kotlin/coroutines)

## Challenges

### Challenge 1: Add `addTodo` and `deleteTodo` to `SampleTodoViewModel`

Implement `addTodo(title: String, description: String)` and `deleteTodo(id: Long)` using immutable `_uiState.update { ... }`.

<details>
<summary>Show solution</summary>

```kotlin
fun addTodo(title: String, description: String) {
    val nextId = (_uiState.value.items.maxOfOrNull { it.id } ?: 0L) + 1L
    val newItem = TodoItem(id = nextId, title = title, description = description)
    _uiState.update { it.copy(items = listOf(newItem) + it.items) }
}

fun deleteTodo(id: Long) {
    _uiState.update { state ->
        state.copy(items = state.items.filterNot { it.id == id })
    }
}
```

</details>

### Challenge 2: Why Prefer `collectAsStateWithLifecycle()`?

Explain what happens when the user backgrounds the app with `collectAsStateWithLifecycle()` vs `collectAsState()`.

<details>
<summary>Show solution</summary>

`collectAsStateWithLifecycle()` respects the Android lifecycle (`STARTED`/`STOPPED`) and stops collecting while the app is backgrounded, avoiding unnecessary CPU, battery, and UI work while the screen is invisible.

</details>

## Summary

- `ViewModel` + `StateFlow` survive configuration changes and cleanly separate business logic from UI.
- `_uiState.update { it.copy(...) }` ensures atomic, immutable state updates.
- Collect flows with `collectAsStateWithLifecycle()` and trigger one-shot UI effects with `LaunchedEffect`.

Next: [Android Local Persistence: Room Database and Preferences DataStore](/en/blog/compose-dasar-07-room-datastore-lokal).
