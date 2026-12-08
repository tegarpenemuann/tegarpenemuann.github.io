---
title: "Auth Flow di Compose: AuthViewModel, Login, Register, Logout, dan Auto-Login"
---

# Auth Flow di Compose: AuthViewModel, Login, Register, Logout, dan Auto-Login

Dengan layer jaringan Retrofit + OkHttp Auto Refresh sudah siap, sekarang kita bangun **`AuthViewModel`** untuk mengelola status sesi global (checking, logged out, logged in) beserta halaman **`LoginScreen`** dan **`RegisterScreen`** di Jetpack Compose.

## Auth State dan `AuthViewModel` (`ui/auth/AuthViewModel.kt`)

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
                val data = res.data ?: error("Response login kosong")
                tokenStore.save(data.accessToken, data.refreshToken)
                _uiState.update { it.copy(isSubmitting = false, user = data.user) }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(isSubmitting = false, error = extractApiError(e, "Login gagal"))
                }
            }
        }
    }

    fun register(name: String, email: String, password: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, error = null) }
            try {
                val res = api.register(RegisterRequest(name.trim(), email.trim(), password))
                val data = res.data ?: error("Response register kosong")
                tokenStore.save(data.accessToken, data.refreshToken)
                _uiState.update { it.copy(isSubmitting = false, user = data.user) }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(isSubmitting = false, error = extractApiError(e, "Registrasi gagal"))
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
        _uiState.update { it.copy(user = null, error = "Sesi berakhir, silakan login ulang") }
    }

    fun clearError() {
        _uiState.update { it.copy(error = null) }
    }
}
```

## Layar Login (`ui/auth/LoginScreen.kt`)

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
        topBar = { TopAppBar(title = { Text("Masuk") }) },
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
                Text(if (state.isSubmitting) "Memproses..." else "Masuk")
            }
            TextButton(
                onClick = onNavigateRegister,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Belum punya akun? Daftar")
            }
        }
    }
}
```

## Referensi Dokumentasi Resmi

- [Compose UI Architecture & ViewModel](https://developer.android.com/develop/ui/compose/architecture)
- [Material 3 `SnackbarHost`](https://developer.android.com/develop/ui/compose/components/snackbar)

## Challenge

### Challenge 1: Buat `RegisterScreen.kt`

Buat composable `RegisterScreen` yang menerima `state: AuthUiState`, `onRegister: (name, email, password) -> Unit`, dan `onBackToLogin: () -> Unit` dengan validasi minimal 8 karakter untuk password.

<details>
<summary>Lihat solusi</summary>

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
        topBar = { TopAppBar(title = { Text("Daftar Akun") }) },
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
                label = { Text("Nama Lengkap") },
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
                label = { Text("Password (min. 8 karakter)") },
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
                Text(if (state.isSubmitting) "Mendaftar..." else "Daftar")
            }
            TextButton(
                onClick = onBackToLogin,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Sudah punya akun? Masuk")
            }
        }
    }
}
```

</details>

### Challenge 2: Pastikan Logout Tetap Bersih Saat Offline

Mengapa kita membungkus `api.logout(RefreshRequest(refresh))` di dalam `runCatching { ... }` sebelum memanggil `tokenStore.clear()`?

<details>
<summary>Lihat solusi</summary>

Agar ketika HP sedang offline atau server tidak terjangkau, error jaringan tidak memblokir pengguna untuk keluar dari aplikasinya sendiri; token lokal tetap dihapus dan user diarahkan kembali ke `LoginScreen`.

</details>

## Ringkasan

- `AuthViewModel` menangani auto-login saat startup (`restoreSession`), login, register, logout, dan callback `onSessionExpired`.
- `LoginScreen` dan `RegisterScreen` dibuat stateless sehingga mudah dipreview dan diuji.
- `LaunchedEffect(state.error)` menampilkan pesan error dari backend Go melalui `Snackbar`.

Lanjut ke [Update Profile dan CRUD Avatar Image ke API Go dengan Photo Picker, Coil, dan Retrofit Multipart](/blog/compose-dasar-11-profile-avatar-multipart).
