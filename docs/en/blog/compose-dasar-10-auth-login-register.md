---
title: "Auth Flow in Compose: AuthViewModel, Login, Register, Logout, and Auto-Login"
---

# Auth Flow in Compose: AuthViewModel, Login, Register, Logout, and Auto-Login

With our Retrofit + OkHttp Auto Refresh layer ready, we now build **`AuthViewModel`** to manage global session state (checking, signed out, signed in) alongside the **`LoginScreen`** and **`RegisterScreen`** composables.

## Auth State and `AuthViewModel` (`ui/auth/AuthViewModel.kt`)

```kotlin
package com.example.todocompose.ui.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.todocompose.data.local.TokenStore
import com.example.todocompose.data.remote.TodoApiService
import com.example.todocompose.data.remote.dto.LoginRequest
import com.example.todocompose.data.remote.dto.RefreshRequest
import com.example.todocompose.data.remote.dto.RegisterRequest
import com.example.todocompose.data.remote.dto.UserDto
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class AuthUiState(
    val isCheckingSession: Boolean = true,
    val isSubmitting: Boolean = false,
    val user: UserDto? = null,
    val error: String? = null
)

class AuthViewModel(
    private val api: TodoApiService,
    private val tokenStore: TokenStore
) : ViewModel() {

    private val _uiState = MutableStateFlow(AuthUiState())
    val uiState: StateFlow<AuthUiState> = _uiState.asStateFlow()

    init {
        restoreSession()
    }

    fun restoreSession() {
        viewModelScope.launch {
            _uiState.update { it.copy(isCheckingSession = true) }
            val hasToken = !tokenStore.getAccess().isNullOrBlank() ||
                !tokenStore.getRefresh().isNullOrBlank()
            if (!hasToken) {
                _uiState.update { it.copy(isCheckingSession = false, user = null) }
                return@launch
            }
            try {
                val res = api.getProfile()
                _uiState.update { it.copy(isCheckingSession = false, user = res.data) }
            } catch (_: Exception) {
                tokenStore.clear()
                _uiState.update { it.copy(isCheckingSession = false, user = null) }
            }
        }
    }

    fun login(email: String, password: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, error = null) }
            try {
                val res = api.login(LoginRequest(email.trim(), password))
                val data = res.data ?: error("Empty login response")
                tokenStore.save(data.accessToken, data.refreshToken)
                _uiState.update { it.copy(isSubmitting = false, user = data.user) }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(isSubmitting = false, error = extractApiError(e, "Login failed"))
                }
            }
        }
    }

    fun register(name: String, email: String, password: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, error = null) }
            try {
                val res = api.register(RegisterRequest(name.trim(), email.trim(), password))
                val data = res.data ?: error("Empty register response")
                tokenStore.save(data.accessToken, data.refreshToken)
                _uiState.update { it.copy(isSubmitting = false, user = data.user) }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(isSubmitting = false, error = extractApiError(e, "Registration failed"))
                }
            }
        }
    }

    fun logout() {
        viewModelScope.launch {
            val refresh = tokenStore.getRefresh()
            runCatching {
                if (!refresh.isNullOrBlank()) {
                    api.logout(RefreshRequest(refresh))
                }
            }
            tokenStore.clear()
            _uiState.update { it.copy(user = null, error = null) }
        }
    }

    fun updateUser(user: UserDto) {
        _uiState.update { it.copy(user = user) }
    }

    fun onSessionExpired() {
        _uiState.update { it.copy(user = null, error = "Session expired, please sign in again") }
    }

    fun clearError() {
        _uiState.update { it.copy(error = null) }
    }
}
```

## Login Screen (`ui/auth/LoginScreen.kt`)

```kotlin
package com.example.todocompose.ui.auth

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LoginScreen(
    state: AuthUiState,
    onLogin: (email: String, password: String) -> Unit,
    onNavigateRegister: () -> Unit,
    onDismissError: () -> Unit
) {
    var email by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(state.error) {
        state.error?.let {
            snackbarHostState.showSnackbar(it)
            onDismissError()
        }
    }

    Scaffold(
        topBar = { TopAppBar(title = { Text("Sign In") }) },
        snackbarHost = { SnackbarHost(snackbarHostState) }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("Email") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Password") },
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                modifier = Modifier.fillMaxWidth()
            )
            Button(
                onClick = { onLogin(email, password) },
                enabled = !state.isSubmitting && email.isNotBlank() && password.isNotBlank(),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(if (state.isSubmitting) "Signing in..." else "Sign In")
            }
            TextButton(
                onClick = onNavigateRegister,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("No account yet? Register")
            }
        }
    }
}
```

## Official Documentation

- [Compose UI Architecture & ViewModel](https://developer.android.com/develop/ui/compose/architecture)
- [Material 3 `SnackbarHost`](https://developer.android.com/develop/ui/compose/components/snackbar)

## Challenges

### Challenge 1: Build `RegisterScreen.kt`

Create a stateless `RegisterScreen` accepting `state: AuthUiState`, `onRegister: (name, email, password) -> Unit`, and `onBackToLogin: () -> Unit` with a minimum 8-character password check.

<details>
<summary>Show solution</summary>

```kotlin
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RegisterScreen(
    state: AuthUiState,
    onRegister: (String, String, String) -> Unit,
    onBackToLogin: () -> Unit,
    onDismissError: () -> Unit
) {
    var name by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(state.error) {
        state.error?.let {
            snackbarHostState.showSnackbar(it)
            onDismissError()
        }
    }

    Scaffold(
        topBar = { TopAppBar(title = { Text("Create Account") }) },
        snackbarHost = { SnackbarHost(snackbarHostState) }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text("Full Name") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("Email") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Password (min. 8 characters)") },
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                modifier = Modifier.fillMaxWidth()
            )
            Button(
                onClick = { onRegister(name, email, password) },
                enabled = !state.isSubmitting &&
                    name.trim().length >= 2 &&
                    email.contains("@") &&
                    password.length >= 8,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(if (state.isSubmitting) "Creating account..." else "Register")
            }
            TextButton(
                onClick = onBackToLogin,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Already have an account? Sign In")
            }
        }
    }
}
```

</details>

### Challenge 2: Why Wrap `api.logout(...)` in `runCatching`?

Explain why calling `api.logout` inside `runCatching { ... }` before `tokenStore.clear()` improves reliability.

<details>
<summary>Show solution</summary>

If the device is offline or the backend is unreachable, a network error should never trap the user inside a signed-in state; local tokens are still cleared cleanly and the user is returned to `LoginScreen`.

</details>

## Summary

- `AuthViewModel` manages startup auto-login (`restoreSession`), login, register, logout, and expired-session callbacks.
- Keeping `LoginScreen` and `RegisterScreen` stateless makes them easy to preview and test.
- `LaunchedEffect(state.error)` surfaces backend error messages via Material 3 `Snackbar`.

Next: [Profile Update and Avatar Image CRUD with Go API via Photo Picker, Coil, and Retrofit Multipart](/en/blog/compose-dasar-11-profile-avatar-multipart).
