---
title: "Integrasi API Go: Retrofit, OkHttp, Token Storage, dan Auto Refresh Token JWT"
---

# Integrasi API Go: Retrofit, OkHttp, Token Storage, dan Auto Refresh Token JWT

Di lanjutan seri **Belajar Kotlin & Jetpack Compose** (bagian 09 sampai 12) ini, kita menghubungkan aplikasi Android native langsung ke backend [Go Clean Architecture REST API](/blog/golang-clean-api-01-setup-clean-arch) (Auth JWT + Refresh Token Rotation, Update Profile dengan CRUD Avatar Image, dan Todo CRUD). Langkah pertama adalah menyiapkan **Retrofit**, **OkHttp**, **TokenStorage**, dan **OkHttp `Authenticator`** yang otomatis merotasi JWT saat `401 Unauthorized`.

## Dependency dan Izin Internet

Tambahkan dependency networking, serialisasi JSON (`kotlinx.serialization`), dan pemuat gambar (`Coil`) di `app/build.gradle.kts`:

```kotlin
plugins {
    id("org.jetbrains.kotlin.plugin.serialization") version "2.0.21"
}

dependencies {
    implementation("com.squareup.retrofit2:retrofit:2.11.0")
    implementation("com.squareup.retrofit2:converter-kotlinx-serialization:2.11.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("com.squareup.okhttp3:logging-interceptor:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
    implementation("io.coil-kt.coil3:coil-compose:3.0.4")
    implementation("io.coil-kt.coil3:coil-network-okhttp:3.0.4")
}
```

Di `app/src/main/AndroidManifest.xml`, tambahkan izin internet dan `usesCleartextTraffic="true"` (khusus development lokal ke `http://10.0.2.2:8080`, gunakan HTTPS di produksi):

```xml
<uses-permission android:name="android.permission.INTERNET" />

<application
    android:usesCleartextTraffic="true"
    ...>
```

## DTO Response & Request (`data/remote/dto/ApiDtos.kt`)

Samakan persis dengan JSON envelope backend Go kita:

```kotlin
package com.example.todocompose.data.remote.dto

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class ApiEnvelope<T>(
    val success: Boolean,
    val message: String,
    val data: T? = null
)

@Serializable
data class UserDto(
    val id: Long,
    val name: String,
    val email: String,
    @SerialName("avatar_url") val avatarUrl: String = ""
)

@Serializable
data class AuthDataDto(
    @SerialName("access_token") val accessToken: String,
    @SerialName("refresh_token") val refreshToken: String,
    val user: UserDto
)

@Serializable
data class RegisterRequest(val name: String, val email: String, val password: String)

@Serializable
data class LoginRequest(val email: String, val password: String)

@Serializable
data class RefreshRequest(@SerialName("refresh_token") val refreshToken: String)

@Serializable
data class TodoDto(
    val id: Long,
    val title: String,
    val description: String = "",
    val completed: Boolean = false,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = ""
)

@Serializable
data class TodoListDataDto(
    val items: List<TodoDto> = emptyList(),
    val total: Long = 0,
    val page: Int = 1,
    val limit: Int = 10
)

@Serializable
data class CreateTodoRequest(val title: String, val description: String)

@Serializable
data class UpdateTodoRequest(
    val title: String,
    val description: String,
    val completed: Boolean
)
```

## Token Storage dan Retrofit API Interface

Simpan `access_token` dan `refresh_token` di Preferences DataStore (untuk produksi tingkat lanjut, enkripsi nilainya menggunakan Android Keystore / Tink):

`data/local/TokenStore.kt`:

```kotlin
package com.example.todocompose.data.local

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking

private val Context.tokenDataStore by preferencesDataStore(name = "auth_tokens")

class TokenStore(private val context: Context) {
    private val accessKey = stringPreferencesKey("access_token")
    private val refreshKey = stringPreferencesKey("refresh_token")

    suspend fun save(accessToken: String, refreshToken: String) {
        context.tokenDataStore.edit { prefs ->
            prefs[accessKey] = accessToken
            prefs[refreshKey] = refreshToken
        }
    }

    suspend fun getAccess(): String? = context.tokenDataStore.data.first()[accessKey]
    suspend fun getRefresh(): String? = context.tokenDataStore.data.first()[refreshKey]

    // Helper sinkron khusus untuk OkHttp Interceptor / Authenticator (berjalan di background thread)
    fun getAccessBlocking(): String? = runBlocking { getAccess() }
    fun getRefreshBlocking(): String? = runBlocking { getRefresh() }
    fun saveBlocking(access: String, refresh: String) = runBlocking { save(access, refresh) }

    suspend fun clear() {
        context.tokenDataStore.edit { it.clear() }
    }

    fun clearBlocking() = runBlocking { clear() }
}
```

Definisikan seluruh endpoint backend Go di `data/remote/TodoApiService.kt`:

```kotlin
package com.example.todocompose.data.remote

import com.example.todocompose.data.remote.dto.*
import okhttp3.MultipartBody
import okhttp3.RequestBody
import retrofit2.Call
import retrofit2.http.*

interface TodoApiService {
    @POST("api/v1/auth/register")
    suspend fun register(@Body body: RegisterRequest): ApiEnvelope<AuthDataDto>

    @POST("api/v1/auth/login")
    suspend fun login(@Body body: LoginRequest): ApiEnvelope<AuthDataDto>

    @POST("api/v1/auth/refresh")
    fun refreshSync(@Body body: RefreshRequest): Call<ApiEnvelope<AuthDataDto>>

    @POST("api/v1/auth/logout")
    suspend fun logout(@Body body: RefreshRequest): ApiEnvelope<Unit>

    @GET("api/v1/profile")
    suspend fun getProfile(): ApiEnvelope<UserDto>

    @Multipart
    @PUT("api/v1/profile")
    suspend fun updateProfile(
        @Part("name") name: RequestBody?,
        @Part avatar: MultipartBody.Part?
    ): ApiEnvelope<UserDto>

    @DELETE("api/v1/profile/avatar")
    suspend fun deleteAvatar(): ApiEnvelope<UserDto>

    @GET("api/v1/todos")
    suspend fun listTodos(
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 10,
        @Query("completed") completed: Boolean? = null,
        @Query("q") query: String? = null
    ): ApiEnvelope<TodoListDataDto>

    @POST("api/v1/todos")
    suspend fun createTodo(@Body body: CreateTodoRequest): ApiEnvelope<TodoDto>

    @PUT("api/v1/todos/{id}")
    suspend fun updateTodo(
        @Path("id") id: Long,
        @Body body: UpdateTodoRequest
    ): ApiEnvelope<TodoDto>

    @DELETE("api/v1/todos/{id}")
    suspend fun deleteTodo(@Path("id") id: Long): ApiEnvelope<Unit>
}
```

## OkHttp `Authenticator` Thread-Safe untuk Refresh Token Rotation

OkHttp menyediakan antarmuka **`Authenticator`** yang otomatis dipanggil ketika server mengembalikan `401 Unauthorized`. Kita menggunakan `synchronized(this)` + pengecekan apakah token sudah keburu dirotasi oleh thread lain agar **Refresh Token Rotation** di backend Go tidak pernah menerima token lama dua kali:

`data/remote/NetworkModule.kt`:

```kotlin
package com.example.todocompose.data.remote

import com.example.todocompose.data.local.TokenStore
import com.example.todocompose.data.remote.dto.RefreshRequest
import kotlinx.serialization.json.Json
import okhttp3.Authenticator
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.Route
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.util.concurrent.TimeUnit

object NetworkConfig {
    // 10.0.2.2 mengarah ke localhost host dari Android Emulator
    const val BASE_URL = "http://10.0.2.2:8080/"

    fun resolveAsset(path: String): String {
        if (path.isBlank()) return ""
        if (path.startsWith("http://") || path.startsWith("https://")) return path
        return BASE_URL.trimEnd('/') + path
    }
}

class AuthHeaderInterceptor(private val tokenStore: TokenStore) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val req = chain.request()
        if (req.url.encodedPath.contains("/api/v1/auth/")) {
            return chain.proceed(req)
        }
        val token = tokenStore.getAccessBlocking()
        val updated = if (!token.isNullOrBlank()) {
            req.newBuilder().header("Authorization", "Bearer $token").build()
        } else {
            req
        }
        return chain.proceed(updated)
    }
}

class TokenRefreshAuthenticator(
    private val tokenStore: TokenStore,
    private val refreshApi: TodoApiService,
    private val onSessionExpired: () -> Unit
) : Authenticator {

    override fun authenticate(route: Route?, response: Response): Request? {
        if (response.request.url.encodedPath.contains("/api/v1/auth/")) return null
        if (responseCount(response) >= 2) return null

        val failedToken = response.request.header("Authorization")?.removePrefix("Bearer ")

        synchronized(this) {
            // Jika thread lain sudah memperbarui token, langsung pakai token baru!
            val currentToken = tokenStore.getAccessBlocking()
            if (!currentToken.isNullOrBlank() && currentToken != failedToken) {
                return response.request.newBuilder()
                    .header("Authorization", "Bearer $currentToken")
                    .build()
            }

            val refreshToken = tokenStore.getRefreshBlocking()
            if (refreshToken.isNullOrBlank()) {
                tokenStore.clearBlocking()
                onSessionExpired()
                return null
            }

            return try {
                val res = refreshApi.refreshSync(RefreshRequest(refreshToken)).execute()
                val authData = res.body()?.data
                if (res.isSuccessful && authData != null) {
                    tokenStore.saveBlocking(authData.accessToken, authData.refreshToken)
                    response.request.newBuilder()
                        .header("Authorization", "Bearer ${authData.accessToken}")
                        .build()
                } else {
                    tokenStore.clearBlocking()
                    onSessionExpired()
                    null
                }
            } catch (_: Exception) {
                tokenStore.clearBlocking()
                onSessionExpired()
                null
            }
        }
    }

    private fun responseCount(response: Response): Int {
        var count = 1
        var prior = response.priorResponse
        while (prior != null) {
            count++
            prior = prior.priorResponse
        }
        return count
    }
}

object NetworkFactory {
    private val json = Json {
        ignoreUnknownKeys = true
        coerceInputValues = true
    }

    fun createApiService(
        tokenStore: TokenStore,
        onSessionExpired: () -> Unit
    ): TodoApiService {
        val converter = json.asConverterFactory("application/json".toMediaType())

        // Client khusus refresh tanpa Authenticator agar tidak infinite loop
        val refreshRetrofit = Retrofit.Builder()
            .baseUrl(NetworkConfig.BASE_URL)
            .addConverterFactory(converter)
            .build()
        val refreshApi = refreshRetrofit.create(TodoApiService::class.java)

        val logging = HttpLoggingInterceptor().apply {
            level = HttpLoggingInterceptor.Level.BASIC
        }

        val okHttp = OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(15, TimeUnit.SECONDS)
            .addInterceptor(AuthHeaderInterceptor(tokenStore))
            .addInterceptor(logging)
            .authenticator(TokenRefreshAuthenticator(tokenStore, refreshApi, onSessionExpired))
            .build()

        return Retrofit.Builder()
            .baseUrl(NetworkConfig.BASE_URL)
            .client(okHttp)
            .addConverterFactory(converter)
            .build()
            .create(TodoApiService::class.java)
    }
}
```

## Referensi Dokumentasi Resmi

- [Dokumentasi Retrofit](https://square.github.io/retrofit/)
- [OkHttp Interceptors & Authenticator](https://square.github.io/okhttp/features/interceptors/)
- [Kotlinx Serialization Guide](https://kotlinlang.org/docs/serialization.html)

## Challenge

### Challenge 1: Helper Parse Pesan Error dari `HttpException`

Tulis fungsi `extractApiError(e: Throwable): String` yang membaca field `message` dari JSON `errorBody()` Retrofit ketika `e is HttpException`.

<details>
<summary>Lihat solusi</summary>

```kotlin
import com.example.todocompose.data.remote.dto.ApiEnvelope
import kotlinx.serialization.json.Json
import retrofit2.HttpException

private val errJson = Json { ignoreUnknownKeys = true }

fun extractApiError(e: Throwable, fallback: String = "Terjadi kesalahan"): String {
    if (e is HttpException) {
        val raw = e.response()?.errorBody()?.string()
        if (!raw.isNullOrBlank()) {
            runCatching {
                return errJson.decodeFromString<ApiEnvelope<Unit>>(raw).message
            }
        }
    }
    return e.message ?: fallback
}
```

</details>

### Challenge 2: Kenapa `TokenRefreshAuthenticator` Memeriksa `currentToken != failedToken`?

Jelaskan peran pengecekan `if (!currentToken.isNullOrBlank() && currentToken != failedToken)` di dalam blok `synchronized(this)`.

<details>
<summary>Lihat solusi</summary>

Jika dua request paralel (`/profile` dan `/todos`) sama-sama kena `401` memakai `failedToken` yang sama, thread pertama masuk `synchronized`, merotasi refresh token, dan menyimpan `currentToken` baru. Saat thread kedua masuk `synchronized`, pengecekan itu mendeteksi bahwa token sudah diperbarui oleh thread pertama sehingga langsung mengulang request dengan `currentToken` tanpa memanggil `/auth/refresh` lagi.

</details>

## Ringkasan

- `kotlinx.serialization` + Retrofit memetakan envelope JSON backend Go tanpa bergantung pada reflection (aman dengan R8).
- `AuthHeaderInterceptor` menyisipkan `Bearer <access_token>` otomatis pada setiap request terproteksi.
- `TokenRefreshAuthenticator` dengan `synchronized` menangani rotasi refresh token secara thread-safe saat `401`.

Lanjut ke [Auth Flow di Compose: AuthViewModel, Login, Register, Logout, dan Auto-Login](/blog/compose-dasar-10-auth-login-register).
