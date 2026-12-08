---
title: "Integrating Todo CRUD API in Compose: Search, FilterChip, Pagination, and Pull-to-Refresh"
---

# Integrating Todo CRUD API in Compose: Search, FilterChip, Pagination, and Pull-to-Refresh

In the final part of the **Kotlin & Jetpack Compose** series, we complete our fullstack Go integration with **`TodoViewModel`** and **`TodoListScreen`** (Coroutines debounced search, `FilterChip`, `PullToRefreshBox`, pagination, create/edit dialogs, toggle, and delete) and wire everything together in `MainActivity.kt`.

## Todo ViewModel (`ui/todo/TodoViewModel.kt`)

```kotlin
package com.example.todocompose.ui.todo

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.todocompose.data.remote.TodoApiService
import com.example.todocompose.data.remote.dto.CreateTodoRequest
import com.example.todocompose.data.remote.dto.TodoDto
import com.example.todocompose.data.remote.dto.UpdateTodoRequest
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class TodoListUiState(
    val items: List<TodoDto> = emptyList(),
    val total: Long = 0,
    val page: Int = 1,
    val completedFilter: Boolean? = null,
    val query: String = "",
    val isLoading: Boolean = false,
    val isRefreshing: Boolean = false,
    val error: String? = null
) {
    val hasMore: Boolean get() = items.size < total
}

class TodoViewModel(private val api: TodoApiService) : ViewModel() {
    private val _uiState = MutableStateFlow(TodoListUiState(isLoading = true))
    val uiState: StateFlow<TodoListUiState> = _uiState.asStateFlow()

    private var searchJob: Job? = null

    init {
        loadTodos(reset = true)
    }

    fun loadTodos(reset: Boolean = false, refreshing: Boolean = false) {
        viewModelScope.launch {
            val targetPage = if (reset) 1 else _uiState.value.page + 1
            _uiState.update {
                it.copy(
                    isLoading = reset && !refreshing,
                    isRefreshing = refreshing,
                    error = null
                )
            }
            try {
                val state = _uiState.value
                val res = api.listTodos(
                    page = targetPage,
                    limit = 10,
                    completed = state.completedFilter,
                    query = state.query.trim().ifEmpty { null }
                )
                val data = res.data
                val fetched = data?.items ?: emptyList()
                _uiState.update {
                    it.copy(
                        items = if (reset) fetched else it.items + fetched,
                        total = data?.total ?: 0,
                        page = targetPage,
                        isLoading = false,
                        isRefreshing = false
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        isRefreshing = false,
                        error = extractApiError(e, "Failed to load todos")
                    )
                }
            }
        }
    }

    fun onQueryChange(newQuery: String) {
        _uiState.update { it.copy(query = newQuery) }
        searchJob?.cancel()
        searchJob = viewModelScope.launch {
            delay(350)
            loadTodos(reset = true)
        }
    }

    fun onFilterChange(completed: Boolean?) {
        _uiState.update { it.copy(completedFilter = completed) }
        loadTodos(reset = true)
    }

    fun createTodo(title: String, description: String) {
        viewModelScope.launch {
            try {
                api.createTodo(CreateTodoRequest(title.trim(), description.trim()))
                loadTodos(reset = true)
            } catch (e: Exception) {
                _uiState.update { it.copy(error = extractApiError(e, "Failed to create todo")) }
            }
        }
    }

    fun updateTodo(id: Long, title: String, description: String, completed: Boolean) {
        viewModelScope.launch {
            try {
                val res = api.updateTodo(id, UpdateTodoRequest(title.trim(), description.trim(), completed))
                val updated = res.data ?: return@launch
                _uiState.update { state ->
                    state.copy(items = state.items.map { if (it.id == id) updated else it })
                }
            } catch (e: Exception) {
                _uiState.update { it.copy(error = extractApiError(e, "Failed to update todo")) }
            }
        }
    }

    fun deleteTodo(id: Long) {
        viewModelScope.launch {
            try {
                api.deleteTodo(id)
                loadTodos(reset = true)
            } catch (e: Exception) {
                _uiState.update { it.copy(error = extractApiError(e, "Failed to delete todo")) }
            }
        }
    }

    fun clearError() {
        _uiState.update { it.copy(error = null) }
    }
}
```

## Todo List Screen (`ui/todo/TodoListScreen.kt`)

```kotlin
package com.example.todocompose.ui.todo

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.example.todocompose.data.remote.NetworkConfig
import com.example.todocompose.data.remote.dto.TodoDto
import com.example.todocompose.data.remote.dto.UserDto

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TodoListScreen(
    user: UserDto,
    state: TodoListUiState,
    onQueryChange: (String) -> Unit,
    onFilterChange: (Boolean?) -> Unit,
    onRefresh: () -> Unit,
    onLoadMore: () -> Unit,
    onCreate: (title: String, description: String) -> Unit,
    onUpdate: (TodoDto, String, String, Boolean) -> Unit,
    onDelete: (TodoDto) -> Unit,
    onOpenProfile: () -> Unit,
    onDismissError: () -> Unit
) {
    var editingTodo by remember { mutableStateOf<TodoDto?>(null) }
    var showCreateDialog by remember { mutableStateOf(false) }
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(state.error) {
        state.error?.let {
            snackbarHostState.showSnackbar(it)
            onDismissError()
        }
    }

    val avatarUrl = NetworkConfig.resolveAsset(user.avatarUrl)

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("My Todos (${state.total})") },
                actions = {
                    Box(
                        modifier = Modifier
                            .padding(end = 12.dp)
                            .size(36.dp)
                            .clip(CircleShape)
                            .background(MaterialTheme.colorScheme.primaryContainer)
                            .clickable(onClick = onOpenProfile),
                        contentAlignment = Alignment.Center
                    ) {
                        if (avatarUrl.isNotBlank()) {
                            AsyncImage(
                                model = avatarUrl,
                                contentDescription = "Profile",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize()
                            )
                        } else {
                            Text(user.name.firstOrNull()?.uppercase() ?: "?")
                        }
                    }
                }
            )
        },
        floatingActionButton = {
            FloatingActionButton(onClick = { showCreateDialog = true }) {
                Icon(Icons.Default.Add, contentDescription = "Add todo")
            }
        },
        snackbarHost = { SnackbarHost(snackbarHostState) }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            OutlinedTextField(
                value = state.query,
                onValueChange = onQueryChange,
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                placeholder = { Text("Search todos...") },
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp)
            )

            Row(
                modifier = Modifier.padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FilterChip(
                    selected = state.completedFilter == null,
                    onClick = { onFilterChange(null) },
                    label = { Text("All") }
                )
                FilterChip(
                    selected = state.completedFilter == false,
                    onClick = { onFilterChange(false) },
                    label = { Text("Active") }
                )
                FilterChip(
                    selected = state.completedFilter == true,
                    onClick = { onFilterChange(true) },
                    label = { Text("Done") }
                )
            }

            PullToRefreshBox(
                isRefreshing = state.isRefreshing,
                onRefresh = onRefresh,
                modifier = Modifier.weight(1f)
            ) {
                when {
                    state.isLoading -> {
                        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator()
                        }
                    }
                    state.items.isEmpty() -> {
                        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            Text("No todos yet.")
                        }
                    }
                    else -> {
                        LazyColumn(
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            items(state.items, key = { it.id }) { todo ->
                                TodoRowCard(
                                    title = todo.title,
                                    description = todo.description,
                                    completed = todo.completed,
                                    onToggle = {
                                        onUpdate(todo, todo.title, todo.description, !todo.completed)
                                    },
                                    onDelete = { onDelete(todo) },
                                    modifier = Modifier.clickable { editingTodo = todo }
                                )
                            }
                            if (state.hasMore) {
                                item {
                                    OutlinedButton(
                                        onClick = onLoadMore,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text("Load More")
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateDialog || editingTodo != null) {
        TodoEditorDialog(
            initial = editingTodo,
            onDismiss = {
                showCreateDialog = false
                editingTodo = null
            },
            onConfirm = { title, desc ->
                val target = editingTodo
                if (target == null) {
                    onCreate(title, desc)
                } else {
                    onUpdate(target, title, desc, target.completed)
                }
                showCreateDialog = false
                editingTodo = null
            }
        )
    }
}

@Composable
private fun TodoEditorDialog(
    initial: TodoDto?,
    onDismiss: () -> Unit,
    onConfirm: (title: String, description: String) -> Unit
) {
    var title by remember { mutableStateOf(initial?.title ?: "") }
    var description by remember { mutableStateOf(initial?.description ?: "") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (initial == null) "Add Todo" else "Edit Todo") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Title") },
                    singleLine = true
                )
                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it },
                    label = { Text("Description") }
                )
            }
        },
        confirmButton = {
            TextButton(
                enabled = title.isNotBlank(),
                onClick = { onConfirm(title, description) }
            ) { Text("Save") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}
```

## Full App Wiring in `MainActivity.kt`

```kotlin
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        val tokenStore = TokenStore(applicationContext)
        lateinit var authVM: AuthViewModel
        val api = NetworkFactory.createApiService(
            tokenStore = tokenStore,
            onSessionExpired = { authVM.onSessionExpired() }
        )
        authVM = AuthViewModel(api, tokenStore)
        val profileVM = ProfileViewModel(api)
        val todoVM = TodoViewModel(api)

        setContent {
            MaterialTheme {
                TodoComposeRoot(authVM, profileVM, todoVM)
            }
        }
    }
}

@Composable
fun TodoComposeRoot(
    authVM: AuthViewModel,
    profileVM: ProfileViewModel,
    todoVM: TodoViewModel
) {
    val authState by authVM.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current

    if (authState.isCheckingSession) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
        }
        return
    }

    val currentUser = authState.user
    val navController = rememberNavController()

    if (currentUser == null) {
        NavHost(navController = navController, startDestination = Routes.LOGIN) {
            composable(Routes.LOGIN) {
                LoginScreen(
                    state = authState,
                    onLogin = authVM::login,
                    onNavigateRegister = { navController.navigate(Routes.REGISTER) },
                    onDismissError = authVM::clearError
                )
            }
            composable(Routes.REGISTER) {
                RegisterScreen(
                    state = authState,
                    onRegister = authVM::register,
                    onBackToLogin = { navController.popBackStack() },
                    onDismissError = authVM::clearError
                )
            }
        }
    } else {
        val todoState by todoVM.uiState.collectAsStateWithLifecycle()
        val profileState by profileVM.uiState.collectAsStateWithLifecycle()

        NavHost(navController = navController, startDestination = Routes.TODOS) {
            composable(Routes.TODOS) {
                TodoListScreen(
                    user = currentUser,
                    state = todoState,
                    onQueryChange = todoVM::onQueryChange,
                    onFilterChange = todoVM::onFilterChange,
                    onRefresh = { todoVM.loadTodos(reset = true, refreshing = true) },
                    onLoadMore = { todoVM.loadTodos(reset = false) },
                    onCreate = todoVM::createTodo,
                    onUpdate = { todo, t, d, c -> todoVM.updateTodo(todo.id, t, d, c) },
                    onDelete = { todoVM.deleteTodo(it.id) },
                    onOpenProfile = { navController.navigate(Routes.PROFILE) },
                    onDismissError = todoVM::clearError
                )
            }
            composable(Routes.PROFILE) {
                ProfileScreen(
                    user = currentUser,
                    state = profileState,
                    onSave = { name, uri ->
                        profileVM.updateProfile(context, name, uri) { updated ->
                            authVM.updateUser(updated)
                        }
                    },
                    onDeleteAvatar = {
                        profileVM.deleteAvatar { updated -> authVM.updateUser(updated) }
                    },
                    onLogout = authVM::logout,
                    onBack = { navController.popBackStack() },
                    onDismissFeedback = profileVM::clearFeedback
                )
            }
        }
    }
}
```

## Official Documentation

- [Material 3 `PullToRefreshBox`](https://developer.android.com/develop/ui/compose/components/pull-to-refresh)
- [Dependency Injection with Hilt (next step)](https://developer.android.com/training/dependency-injection/hilt-android)

## Challenges

### Challenge 1: Why Use `ViewModelProvider.Factory` or Hilt Instead of Direct Construction?

Explain why constructing `AuthViewModel`, `ProfileViewModel`, and `TodoViewModel` via `ViewModelProvider.Factory` (or `@HiltViewModel`) matters in production Android apps.

<details>
<summary>Show solution</summary>

Directly instantiating ViewModels inside `Activity.onCreate` recreates them on every configuration change (such as screen rotation), discarding in-memory state. Using `ViewModelProvider.Factory` or `@HiltViewModel` registers instances in the Android `ViewModelStore` so state survives configuration changes.

</details>

### Challenge 2: Test Multi-Client Sync (Go + ReactTS + Flutter + Jetpack Compose)

Start the Go backend with `docker compose up -d --build`, sign in with the same account on the Android Emulator (**Jetpack Compose**) and **ReactTS** web app, upload an avatar and create todos on Android, then refresh the web client to verify real-time persistence in PostgreSQL.

<details>
<summary>Show solution</summary>

1. Boot the Go backend: `docker compose up -d --build`.
2. Launch the Android app on your emulator (automatically pointing to `http://10.0.2.2:8080/`).
3. Sign in, upload a profile photo via Android Photo Picker, and add a new todo.
4. Open Swagger UI (`http://localhost:8080/swagger/index.html`) or the ReactTS/Flutter clients to verify both avatar and todos load from PostgreSQL.

</details>

## Summary

- Your native Android Kotlin + Jetpack Compose app is now fully integrated with the **Go Clean Architecture REST API**: JWT Auth + Auto Refresh Rotation (`OkHttp Authenticator`), Profile Avatar CRUD (`PickVisualMedia` + Coil + Retrofit `@Multipart`), and Todo CRUD (debounced search, `FilterChip`, `PullToRefreshBox`, pagination).
- One Go backend now powers three client platforms concurrently: Web (ReactTS), Cross-Platform Mobile (Flutter), and Native Android (Kotlin Jetpack Compose).
- Next steps: adopt Hilt DI (`@HiltViewModel`), Paging 3 for large lists, and offline-first sync with RoomDB.
