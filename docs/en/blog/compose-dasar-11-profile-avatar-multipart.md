---
title: "Profile Update and Avatar Image CRUD with Go API via Photo Picker, Coil, and Retrofit Multipart"
---

# Profile Update and Avatar Image CRUD with Go API via Photo Picker, Coil, and Retrofit Multipart

In this part we build the **Profile** screen with full **Avatar Image CRUD** connected to our Go backend (`PUT /api/v1/profile` via `multipart/form-data` and `DELETE /api/v1/profile/avatar`). We use the modern **Android Photo Picker (`ActivityResultContracts.PickVisualMedia`)** without needing `READ_EXTERNAL_STORAGE`, and render both local previews and remote images using **Coil 3 (`AsyncImage`)**.

## Converting `Uri` to `MultipartBody.Part` (`data/remote/MultipartUtils.kt`)

Android Photo Picker returns a `content://` `Uri`. We read its bytes via `ContentResolver` on `Dispatchers.IO`, enforce the 2MB cap, and wrap it into a Retrofit `MultipartBody.Part`:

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
            ?: error("Failed to read image file")

        if (bytes.size > MAX_BYTES) {
            error("Maximum image size is 2MB")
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
                val updated = res.data ?: error("Empty profile response")
                onSuccess(updated)
                _uiState.update { it.copy(isSaving = false, message = "Profile updated") }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(isSaving = false, error = extractApiError(e, "Failed to update profile"))
                }
            }
        }
    }

    fun deleteAvatar(onSuccess: (UserDto) -> Unit) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSaving = true, error = null, message = null) }
            try {
                val res = api.deleteAvatar()
                val updated = res.data ?: error("Empty response")
                onSuccess(updated)
                _uiState.update { it.copy(isSaving = false, message = "Avatar removed") }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(isSaving = false, error = extractApiError(e, "Failed to delete avatar"))
                }
            }
        }
    }

    fun clearFeedback() {
        _uiState.update { it.copy(message = null, error = null) }
    }
}
```

## Profile Screen with Photo Picker and Coil (`ui/profile/ProfileScreen.kt`)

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
                title = { Text("My Profile") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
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
                    contentDescription = "Profile photo",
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
                    Text("Choose Photo")
                }

                if (user.avatarUrl.isNotBlank()) {
                    TextButton(enabled = !state.isSaving, onClick = onDeleteAvatar) {
                        Text("Delete Avatar")
                    }
                }
            }

            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text("Name") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            Button(
                onClick = { onSave(name, pickedUri) },
                enabled = !state.isSaving && name.isNotBlank(),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(if (state.isSaving) "Saving..." else "Save Profile")
            }
        }
    }
}
```

## Official Documentation

- [Android Photo Picker (`PickVisualMedia`)](https://developer.android.com/training/data-storage/shared/photopicker)
- [Coil for Jetpack Compose](https://coil-kt.github.io/coil/compose/)
- [Retrofit `@Multipart` File Upload](https://square.github.io/retrofit/)

## Challenges

### Challenge 1: Confirm Avatar Deletion with `AlertDialog`

Add `showDeleteConfirm` state to `ProfileScreen` to display a confirmation `AlertDialog` before invoking `onDeleteAvatar()`.

<details>
<summary>Show solution</summary>

```kotlin
var showDeleteConfirm by remember { mutableStateOf(false) }

if (showDeleteConfirm) {
    AlertDialog(
        onDismissRequest = { showDeleteConfirm = false },
        title = { Text("Delete Avatar?") },
        text = { Text("Your profile photo will be removed from the server.") },
        confirmButton = {
            TextButton(onClick = {
                showDeleteConfirm = false
                onDeleteAvatar()
            }) { Text("Delete") }
        },
        dismissButton = {
            TextButton(onClick = { showDeleteConfirm = false }) { Text("Cancel") }
        }
    )
}
```

</details>

### Challenge 2: Why Prefer `PickVisualMedia` Over `READ_EXTERNAL_STORAGE`?

List two benefits of Android's Photo Picker compared to requesting broad storage permissions.

<details>
<summary>Show solution</summary>

1. **Better user privacy**: the app receives access only to the specific image chosen by the user, not the entire media library.
2. **No runtime storage permission prompts**: simpler UX on Android 13+ and full compliance with Google Play's photo/video permissions policy.

</details>

## Summary

- `ActivityResultContracts.PickVisualMedia` lets users pick images safely without broad storage permissions.
- `MultipartUtils` reads `Uri` bytes on `Dispatchers.IO`, enforces the 2MB limit, and uploads via Retrofit `@Multipart`.
- Coil `AsyncImage` seamlessly renders both local `Uri` previews and remote `/uploads/avatars/...` URLs from Go.

Next: [Integrating Todo CRUD API in Compose: Search, FilterChip, Pagination, and Pull-to-Refresh](/en/blog/compose-dasar-12-crud-todo-api).
