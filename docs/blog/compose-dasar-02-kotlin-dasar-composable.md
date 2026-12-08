---
title: "Dasar Kotlin untuk Compose: Null Safety, Data Class, Lambda, dan @Composable"
---

# Dasar Kotlin untuk Compose: Null Safety, Data Class, Lambda, dan @Composable

Jetpack Compose memanfaatkan fitur-fitur ekspresif bahasa **Kotlin** seperti null safety, `data class`, `sealed interface`, default parameter, dan trailing lambda. Memahami pola Kotlin ini akan membuat kode Compose kamu terasa jauh lebih natural dan mudah dibaca.

## `val` vs `var` dan Null Safety

Di Kotlin, biasakan selalu memilih `val` (read-only/immutable) sebelum `var` (mutable). Tipe data secara default bersifat **non-nullable** untuk mencegah `NullPointerException`:

```kotlin
val appName: String = "TodoApp"       // Tidak bisa diubah, tidak boleh null
var counter: Int = 0                  // Bisa diubah

val avatarUrl: String? = null         // Boleh null (ditandai ?)
val length: Int = avatarUrl?.length ?: 0   // Safe call (?.) + Elvis operator (?:)
```

- `?.` (safe call): memanggil properti/method hanya jika tidak `null`.
- `?:` (Elvis operator): memberi nilai cadangan saat sisi kiri bernilai `null`.
- Hindari `!!` (not-null assertion) kecuali kamu 100% yakin nilai tidak mungkin `null`.

## `data class` dan `sealed interface`

`data class` otomatis menghasilkan `equals()`, `hashCode()`, `toString()`, dan **`copy()`** (sangat penting di Compose untuk memperbarui state secara immutable):

```kotlin
data class TodoItem(
    val id: Long,
    val title: String,
    val description: String = "",
    val completed: Boolean = false
)

val first = TodoItem(id = 1, title = "Belajar Compose")
val done = first.copy(completed = true) // Membuat salinan baru, objek lama tetap utuh
```

Sedangkan `sealed interface` sangat ideal untuk memodelkan state UI yang saling eksklusif (loading, sukses, error):

```kotlin
sealed interface UiState<out T> {
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String) : UiState<Nothing>
}
```

Ketika dipakai di ekspresi `when (state)`, compiler Kotlin memastikan semua kemungkinan state sudah ditangani.

## Trailing Lambda dan Slot API di `@Composable`

Kenapa kode Compose terlihat seperti DSL (`Column { Text("Halo") }`)? Itu berkat fitur **trailing lambda** di Kotlin: jika parameter terakhir sebuah fungsi adalah lambda, kamu bisa menuliskannya di luar tanda kurung `(...)`.

Contoh membuat komponen pembungkus kartu dengan **Slot API** (`content: @Composable () -> Unit`):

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

// Cara memanggilnya (trailing lambda):
@Composable
fun DemoCard() {
    SectionCard(title = "Ringkasan Hari Ini") {
        Text("3 todo selesai, 2 tersisa.")
    }
}
```

## Referensi Dokumentasi Resmi

- [Dokumentasi Resmi Bahasa Kotlin](https://kotlinlang.org/docs/home.html)
- [Kotlin Null Safety](https://kotlinlang.org/docs/null-safety.html)
- [Kotlin Data Classes](https://kotlinlang.org/docs/data-classes.html)
- [Thinking in Compose](https://developer.android.com/develop/ui/compose/mental-model)

## Challenge

### Challenge 1: Model `UserProfile` dan Fungsi Inisial

Buat `data class UserProfile(val id: Long, val name: String, val email: String, val avatarUrl: String?)` dan fungsi `initials(): String` yang mengembalikan 1 huruf kapital awal nama (atau `"?"` jika nama kosong).

<details>
<summary>Lihat solusi</summary>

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

### Challenge 2: Render `UiState<List<TodoItem>>` dengan `when`

Tulis `@Composable` bernama `TodoStateView(state: UiState<List<TodoItem>>)` yang menampilkan `CircularProgressIndicator()` saat `Loading`, pesan error saat `Error`, dan jumlah item saat `Success`.

<details>
<summary>Lihat solusi</summary>

```kotlin
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable

@Composable
fun TodoStateView(state: UiState<List<TodoItem>>) {
    when (state) {
        is UiState.Loading -> CircularProgressIndicator()
        is UiState.Error -> Text("Error: ${state.message}")
        is UiState.Success -> Text("Total todo: ${state.data.size}")
    }
}
```

</details>

## Ringkasan

- Gunakan `val`, safe call `?.`, dan Elvis operator `?:` untuk menulis kode Kotlin yang aman dari `null`.
- `data class` dengan `.copy()` menjaga pembaruan state tetap immutable, dan `sealed interface` membuat state UI lebih aman saat compile time.
- Trailing lambda memungkinkan pola Slot API (`@Composable () -> Unit`) yang menjadi dasar seluruh komponen Jetpack Compose.

Lanjut ke [Layout, Modifier, Styling Material 3, dan Preview di Jetpack Compose](/blog/compose-dasar-03-layout-modifier-material3).
