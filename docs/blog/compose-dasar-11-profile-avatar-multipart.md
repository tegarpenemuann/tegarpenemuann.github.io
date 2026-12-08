---
title: "Update Profile dan CRUD Avatar Image ke API Go dengan Photo Picker, Coil, dan Retrofit Multipart"
---

# Update Profile dan CRUD Avatar Image ke API Go dengan Photo Picker, Coil, dan Retrofit Multipart

Di bagian ini kita membangun layar **Profil** lengkap dengan **CRUD Gambar Avatar** terhubung ke endpoint Go `PUT /api/v1/profile` (`multipart/form-data`) dan `DELETE /api/v1/profile/avatar`. Kita memakai **Android Photo Picker (`ActivityResultContracts.PickVisualMedia`)** yang modern tanpa perlu meminta izin `READ_EXTERNAL_STORAGE`, lalu merender gambar lokal maupun remote memakai **Coil 3 (`AsyncImage`)**.

## Helper Konversi `Uri` ke `MultipartBody.Part` (`data/remote/MultipartUtils.kt`)

Android Photo Picker mengembalikan `Uri` (`content://...`). Kita baca byte gambar lewat `ContentResolver` di `Dispatchers.IO`, cek ukuran maksimal 2MB, lalu bungkus menjadi `MultipartBody.Part` untuk Retrofit:

```kotlin
package com.example.todocompose.data.remote

import android.content.Context
import android.net.Uri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody

object MultipartUtils {
    private const val MAX_BYTES = 2 * 1024 * 1024

    fun textPart(value: String): RequestBody =
        value.toRequestBody("text/plain".toMediaType())

    suspend fun imagePartFromUri(
        context: Context,
        uri: Uri,
        fieldName: String = "avatar"
    ): MultipartBody.Part = withContext(Dispatchers.IO) {
        val resolver = context.contentResolver
        val mimeType = resolver.getType(uri) ?: "image/jpeg"
        val bytes = resolver.openInputStream(uri)?.use { it.readBytes() }
            ?: error("Gagal membaca file gambar")

        if (bytes.size > MAX_BYTES) {
            error("Ukuran gambar maksimal 2MB")
        }

        val ext = when (mimeType) {
            "image/png" -> "png"
            "image/webp" -> "webp"
            else -> "jpg"
        }

        val requestBody = bytes.toRequestBody(mimeType.toMediaTypeOrNull())
        MultipartBody.Part.createFormData(fieldName, "avatar.$ext", requestBody)
    }
}
```

## Profile ViewModel (`ui/profile/ProfileViewModel.kt`)

```kotlin
package com.example.todocompose.ui.profile

import android.content.Context
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.todocompose.data.remote.MultipartUtils
import com.example.todocompose.data.remote.TodoApiService
import com.example.todocompose.data.remote.dto.UserDto
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class ProfileUiState(
    val isSaving: Boolean = false,
    val message: String? = null,
    val error: String? = null
)

class ProfileViewModel(
    private val api: TodoApiService
) : ViewModel() {

    private val _uiState = MutableStateFlow(ProfileUiState())
    val uiState: StateFlow<ProfileUiState> = _uiState.asStateFlow()

    fun updateProfile(
        context: Context,
        name: String,
        avatarUri: Uri?,
        onSuccess: (UserDto) -> Unit
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSaving = true, error = null, message = null) }
            try {
                val namePart = name.trim().takeIf { it.isNotEmpty() }?.let(MultipartUtils::textPart)
                val avatarPart = avatarUri?.let { MultipartUtils.imagePartFromUri(context, it) }

                val res = api.updateProfile(name = namePart, avatar = avatarPart)
                val updated = res.data ?: error("Response profil kosong")
                onSuccess(updated)
                _uiState.update { it.copy(isSaving = false, message = "Profil berhasil diperbarui") }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(isSaving = false, error = extractApiError(e, "Gagal update profil"))
                }
            }
        }
    }

    fun deleteAvatar(onSuccess: (UserDto) -> Unit) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSaving = true, error = null, message = null) }
            try {
                val res = api.deleteAvatar()
                val updated = res.data ?: error("Response kosong")
                onSuccess(updated)
                _uiState.update { it.copy(isSaving = false, message = "Avatar berhasil dihapus") }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(isSaving = false, error = extractApiError(e, "Gagal menghapus avatar"))
                }
            }
        }
    }

    fun clearFeedback() {
        _uiState.update { it.copy(message = null, error = null) }
    }
}
```

## Layar Profil dengan Photo Picker dan Coil (`ui/profile/ProfileScreen.kt`)

```kotlin
package com.example.todocompose.ui.profile

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.example.todocompose.data.remote.NetworkConfig
import com.example.todocompose.data.remote.dto.UserDto

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProfileScreen(
    user: UserDto,
    state: ProfileUiState,
    onSave: (name: String, avatarUri: Uri?) -> Unit,
    onDeleteAvatar: () -> Unit,
    onLogout: () -> Unit,
    onBack: () -> Unit,
    onDismissFeedback: () -> Unit
) {
    var name by rememberSaveable(user.name) { mutableStateOf(user.name) }
    var pickedUri by remember { mutableStateOf<Uri?>(null) }
    val snackbarHostState = remember { SnackbarHostState() }

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) pickedUri = uri
    }

    LaunchedEffect(state.message, state.error) {
        val text = state.error ?: state.message
        if (text != null) {
            snackbarHostState.showSnackbar(text)
            if (state.message != null) pickedUri = null
            onDismissFeedback()
        }
    }

    val previewModel: Any? = pickedUri ?: NetworkConfig.resolveAsset(user.avatarUrl).ifBlank { null }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Profil Saya") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Kembali")
                    }
                },
                actions = {
                    IconButton(onClick = onLogout, enabled = !state.isSaving) {
                        Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = "Logout")
                    }
                }
            )
        },
        snackbarHost = { SnackbarHost(snackbarHostState) }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (previewModel != null) {
                AsyncImage(
                    model = previewModel,
                    contentDescription = "Foto profil",
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(112.dp)
                        .clip(CircleShape)
                )
            } else {
                Box(
                    modifier = Modifier
                        .size(112.dp)
                        .clip(CircleShape)
                        .background(MaterialTheme.colorScheme.primaryContainer),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = user.name.firstOrNull()?.uppercase() ?: "?",
                        style = MaterialTheme.typography.headlineLarge
                    )
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedButton(
                    enabled = !state.isSaving,
                    onClick = {
                        photoPicker.launch(
                            PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                        )
                    }
                ) {
                    Text("Pilih Foto")
                }

                if (user.avatarUrl.isNotBlank()) {
                    TextButton(enabled = !state.isSaving, onClick = onDeleteAvatar) {
                        Text("Hapus Avatar")
                    }
                }
            }

            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text("Nama") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            Button(
                onClick = { onSave(name, pickedUri) },
                enabled = !state.isSaving && name.isNotBlank(),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(if (state.isSaving) "Menyimpan..." else "Simpan Profil")
            }
        }
    }
}
```

## Referensi Dokumentasi Resmi

- [Android Photo Picker (`PickVisualMedia`)](https://developer.android.com/training/data-storage/shared/photopicker)
- [Dokumentasi Coil untuk Jetpack Compose](https://coil-kt.github.io/coil/compose/)
- [Retrofit `@Multipart` File Upload](https://square.github.io/retrofit/)

## Challenge

### Challenge 1: Tambah Dialog Konfirmasi Hapus Avatar

Tambahkan state `showDeleteConfirm` di `ProfileScreen` yang memunculkan `AlertDialog` sebelum memanggil `onDeleteAvatar()`.

<details>
<summary>Lihat solusi</summary>

```kotlin
var showDeleteConfirm by remember { mutableStateOf(false) }

if (showDeleteConfirm) {
    AlertDialog(
        onDismissRequest = { showDeleteConfirm = false },
        title = { Text("Hapus Avatar?") },
        text = { Text("Foto profil akan dihapus dari server.") },
        confirmButton = {
            TextButton(onClick = {
                showDeleteConfirm = false
                onDeleteAvatar()
            }) { Text("Hapus") }
        },
        dismissButton = {
            TextButton(onClick = { showDeleteConfirm = false }) { Text("Batal") }
        }
    )
}
```

</details>

### Challenge 2: Kenapa Memakai `PickVisualMedia` Lebih Baik daripada `READ_EXTERNAL_STORAGE`?

Sebutkan dua kelebihan Android Photo Picker modern dibanding meminta izin baca seluruh galeri.

<details>
<summary>Lihat solusi</summary>

1. **Privasi lebih baik**: aplikasi hanya diberi akses ke satu foto yang dipilih pengguna, bukan seluruh isi penyimpanan perangkat.
2. **Tanpa dialog runtime permission**: lebih sederhana di Android 13+ dan memenuhi kebijakan review Google Play Store yang ketat terkait izin akses media.

</details>

## Ringkasan

- `ActivityResultContracts.PickVisualMedia` memilih foto secara aman tanpa izin penyimpanan penuh.
- `MultipartUtils` membaca byte `Uri` di `Dispatchers.IO`, mengecek batas 2MB, dan mengirimkannya lewat Retrofit `@Multipart`.
- Coil `AsyncImage` langsung merender baik `Uri` preview lokal maupun URL remote `/uploads/avatars/...` dari backend Go.

Lanjut ke [Integrasi CRUD Todo API di Compose: Search, FilterChip, Pagination, dan Pull-to-Refresh](/blog/compose-dasar-12-crud-todo-api).
