---
title: "Arsitektur MVVM: ViewModel, Kotlin Coroutines, dan StateFlow"
---

# Arsitektur MVVM: ViewModel, Kotlin Coroutines, dan StateFlow

Menaruh logika API, database, atau business logic langsung di dalam `@Composable` membuat kode cepat berantakan dan hilang saat rotasi layar. Standar resmi Google untuk aplikasi Android modern adalah **MVVM + Unidirectional Data Flow (UDF)** menggunakan **`ViewModel`**, **Kotlin Coroutines**, dan **`StateFlow`**.

## Alur Unidirectional Data Flow (UDF)

```text
UI (@Composable)
   |-- Event (klik login, tambah todo, refresh) --> ViewModel
   |<-- State (StateFlow<UiState>) ---------------- ViewModel
                                                       |
                                              Repository / API / DB
```

- **State mengalir ke bawah** dari `ViewModel` ke UI melalui `StateFlow` read-only.
- **Event mengalir ke atas** dari interaksi user di UI ke method `ViewModel`.
- `ViewModel` bertahan melewati rotasi layar dan otomatis membatalkan coroutine di `viewModelScope` saat layar dihancurkan.

## Setup Dependency ViewModel & Lifecycle Compose

```kotlin
dependencies {
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
```

## Contoh `ViewModel` dengan `StateFlow` dan `viewModelScope`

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
                delay(400) // Simulasi I/O
                val sample = listOf(
                    TodoItem(1, "Setup Kotlin Compose", "Material 3"),
                    TodoItem(2, "Integrasi API Go", "Retrofit + OkHttp")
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

## Mengamati `StateFlow` di Compose dengan `collectAsStateWithLifecycle`

Selalu gunakan `collectAsStateWithLifecycle()` (bukan `collectAsState()` biasa) agar koleksi flow berhenti otomatis ketika aplikasi masuk background sehingga hemat baterai:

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

## Side Effect di Compose (`LaunchedEffect`)

Untuk menjalankan aksi sekali saat parameter berubah (misalnya menampilkan `Snackbar` ketika `state.error` muncul), gunakan `LaunchedEffect`:

```kotlin
LaunchedEffect(state.error) {
    state.error?.let { msg ->
        snackbarHostState.showSnackbar(msg)
    }
}
```

## Referensi Dokumentasi Resmi

- [Guide to App Architecture (Android)](https://developer.android.com/topic/architecture)
- [StateFlow dan SharedFlow di Android](https://developer.android.com/kotlin/flow/stateflow-and-sharedflow)
- [Side-Effects di Compose (`LaunchedEffect`)](https://developer.android.com/develop/ui/compose/side-effects)
- [Kotlin Coroutines di Android](https://developer.android.com/kotlin/coroutines)

## Challenge

### Challenge 1: Tambah Fungsi `addTodo` dan `deleteTodo` di `SampleTodoViewModel`

Tambahkan method `addTodo(title: String, description: String)` dan `deleteTodo(id: Long)` dengan pembaruan immutable memakai `_uiState.update { ... }`.

<details>
<summary>Lihat solusi</summary>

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

### Challenge 2: Kenapa Memakai `collectAsStateWithLifecycle()`?

Jelaskan perbedaan `collectAsStateWithLifecycle()` dibanding `collectAsState()` saat user menekan tombol Home di Android.

<details>
<summary>Lihat solusi</summary>

`collectAsStateWithLifecycle()` mengikuti lifecycle Android (`STARTED`/`STOPPED`) sehingga menghentikan koleksi Flow saat aplikasi berada di background. Ini mencegah pemborosan CPU/baterai dan pembaruan UI yang tidak perlu ketika layar tidak terlihat.

</details>

## Ringkasan

- `ViewModel` + `StateFlow` menjaga state bertahan saat rotasi layar dan memisahkan logika bisnis dari UI.
- Gunakan `_uiState.update { it.copy(...) }` agar mutasi state thread-safe dan immutable.
- Amati `StateFlow` di Composable dengan `collectAsStateWithLifecycle()` dan tangani one-shot UI effect dengan `LaunchedEffect`.

Lanjut ke [Penyimpanan Lokal Android: Room Database dan Preferences DataStore](/blog/compose-dasar-07-room-datastore-lokal).
