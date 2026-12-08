---
title: "Integrating Go API: Retrofit, OkHttp, Token Storage, and Auto JWT Refresh Token"
---

# Integrating Go API: Retrofit, OkHttp, Token Storage, and Auto JWT Refresh Token

In this continuation of **Learning Kotlin & Jetpack Compose** (parts 09 through 12), we connect our native Android app directly to our [Go Clean Architecture REST API](/en/blog/golang-clean-api-01-setup-clean-arch) (JWT Auth + Refresh Token Rotation, Profile Avatar Image CRUD, and Todo CRUD). First, we configure **Retrofit**, **OkHttp**, **TokenStore**, and a thread-safe **OkHttp `Authenticator`** that automatically rotates JWTs on `401 Unauthorized`.

## Dependencies and Internet Permission

Add networking, JSON serialization (`kotlinx.serialization`), and image loading (`Coil`) in `app/build.gradle.kts`:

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

In `app/src/main/AndroidManifest.xml`, add the `INTERNET` permission and `usesCleartextTraffic="true"` (for local development against `http://10.0.2.2:8080`; always use HTTPS in production):

```xml
<uses-permission android:name="android.permission.INTERNET" />

<application
    android:usesCleartextTraffic="true"
    ...>
```

## Request & Response DTOs (`data/remote/dto/ApiDtos.kt`)

Match our Go backend's JSON envelope verbatim:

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

## Token Store and Retrofit Service Interface

Persist `access_token` and `refresh_token` in Preferences DataStore (for hardened production apps, encrypt stored values with Android Keystore / Tink):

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

    // Synchronous helpers for OkHttp Interceptor / Authenticator (runs on background thread)
    fun getAccessBlocking(): String? = runBlocking { getAccess() }
    fun getRefreshBlocking(): String? = runBlocking { getRefresh() }
    fun saveBlocking(access: String, refresh: String) = runBlocking { save(access, refresh) }

    suspend fun clear() {
        context.tokenDataStore.edit { it.clear() }
    }

    fun clearBlocking() = runBlocking { clear() }
}
```

Define every Go backend endpoint in `data/remote/TodoApiService.kt`:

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

## Thread-Safe OkHttp `Authenticator` for Refresh Token Rotation

OkHttp invokes **`Authenticator.authenticate`** automatically on `401 Unauthorized`. Wrapping the refresh in `synchronized(this)` and checking whether another thread already rotated the token keeps our app 100% compatible with Go's single-use **Refresh Token Rotation**:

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
    // 10.0.2.2 maps to the host machine's localhost from the Android Emulator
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
            // If another thread already refreshed the token, retry immediately with the new one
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

        // Dedicated refresh client without Authenticator to avoid infinite recursion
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

## Official Documentation

- [Retrofit Documentation](https://square.github.io/retrofit/)
- [OkHttp Interceptors & Authenticator](https://square.github.io/okhttp/features/interceptors/)
- [Kotlinx Serialization Guide](https://kotlinlang.org/docs/serialization.html)

## Challenges

### Challenge 1: Parse Go Error Messages from `HttpException`

Write `extractApiError(e: Throwable): String` that decodes `message` from Retrofit's `errorBody()` JSON whenever `e is HttpException`.

<details>
<summary>Show solution</summary>

```kotlin
import com.example.todocompose.data.remote.dto.ApiEnvelope
import kotlinx.serialization.json.Json
import retrofit2.HttpException

private val errJson = Json { ignoreUnknownKeys = true }

fun extractApiError(e: Throwable, fallback: String = "Something went wrong"): String {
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

### Challenge 2: Why Does `TokenRefreshAuthenticator` Check `currentToken != failedToken`?

Explain why checking `currentToken != failedToken` inside `synchronized(this)` is critical under concurrent `401` responses.

<details>
<summary>Show solution</summary>

When two parallel calls (`/profile` and `/todos`) fail with `401` using the same expired `failedToken`, the first thread enters `synchronized`, rotates the refresh token, and saves the new `currentToken`. When the second thread enters, it detects `currentToken != failedToken` and immediately retries with the fresh access token instead of calling `/auth/refresh` a second time.

</details>

## Summary

- `kotlinx.serialization` + Retrofit parse our Go JSON envelopes with zero reflection overhead (R8-safe).
- `AuthHeaderInterceptor` injects `Bearer <access_token>` on all protected requests.
- `TokenRefreshAuthenticator` with `synchronized` performs thread-safe JWT refresh rotation on `401`.

Next: [Auth Flow in Compose: AuthViewModel, Login, Register, Logout, and Auto-Login](/en/blog/compose-dasar-10-auth-login-register).
