---
title: "State, Recomposition, State Hoisting, dan Form Input di Compose"
---

# State, Recomposition, State Hoisting, dan Form Input di Compose

Di Jetpack Compose, UI adalah fungsi dari state (`UI = f(State)`). Saat nilai state berubah, Compose menjalankan ulang (**recompose**) hanya bagian fungsi `@Composable` yang membaca state tersebut. Di bagian ini kita pelajari `remember`, `rememberSaveable`, **State Hoisting**, dan form input dengan validasi.

## `remember` vs `rememberSaveable`

- **`remember { mutableStateOf(...) }`**: mempertahankan nilai lintas recomposition, tetapi nilainya hilang jika layar diputar (configuration change).
- **`rememberSaveable { mutableStateOf(...) }`**: mempertahankan nilai melintasi recomposition **sekaligus rotasi layar** (untuk tipe primitif atau `Parcelable`).

```kotlin
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.dp

@Composable
fun CounterSection() {
    var count by rememberSaveable { mutableIntStateOf(0) }

    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Button(onClick = { if (count > 0) count-- }) { Text("-") }
        Text("Hitungan: $count")
        Button(onClick = { count++ }) { Text("+") }
    }
}
```

## State Hoisting (Mengangkat State ke Induk)

Pola terbaik di Compose adalah membuat komponen UI menjadi **stateless** dengan menerima `value` dan callback `onValueChange`:

```kotlin
@Composable
fun ValidatedTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    errorMessage: String? = null,
    modifier: Modifier = Modifier
) {
    Column(modifier = modifier) {
        OutlinedTextField(
            value = value,
            onValueChange = onValueChange,
            label = { Text(label) },
            isError = errorMessage != null,
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        if (errorMessage != null) {
            Text(
                text = errorMessage,
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodySmall
            )
        }
    }
}
```

Dengan State Hoisting, komponen `ValidatedTextField` bisa dipakai ulang di layar Login, Register, Profile, maupun Form Todo, dan sangat mudah diuji dengan UI test.

## Form Input Lengkap dengan Validasi

Contoh form tambah todo sederhana menggunakan `rememberSaveable`:

```kotlin
@Composable
fun AddTodoForm(
    onSubmit: (title: String, description: String) -> Unit,
    modifier: Modifier = Modifier
) {
    var title by rememberSaveable { mutableStateOf("") }
    var description by rememberSaveable { mutableStateOf("") }
    var titleError by rememberSaveable { mutableStateOf<String?>(null) }

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        ValidatedTextField(
            value = title,
            onValueChange = {
                title = it
                if (titleError != null) titleError = null
            },
            label = "Judul Todo",
            errorMessage = titleError
        )
        OutlinedTextField(
            value = description,
            onValueChange = { description = it },
            label = { Text("Deskripsi (opsional)") },
            minLines = 2,
            modifier = Modifier.fillMaxWidth()
        )
        Button(
            onClick = {
                val cleanTitle = title.trim()
                if (cleanTitle.isEmpty()) {
                    titleError = "Judul tidak boleh kosong"
                    return@Button
                }
                onSubmit(cleanTitle, description.trim())
                title = ""
                description = ""
            },
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Simpan Todo")
        }
    }
}
```

## Referensi Dokumentasi Resmi

- [State dan Jetpack Compose](https://developer.android.com/develop/ui/compose/state)
- [Managing State & State Hoisting](https://developer.android.com/develop/ui/compose/state-hoisting)
- [Text Inputs di Compose](https://developer.android.com/develop/ui/compose/text/user-input)

## Challenge

### Challenge 1: Field Password dengan Toggle Visibilitas

Buat composable stateless `PasswordField(value, onValueChange, label, errorMessage)` dengan `PasswordVisualTransformation` dan `IconButton` untuk menyembunyikan/menampilkan karakter password.

<details>
<summary>Lihat solusi</summary>

```kotlin
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation

@Composable
fun PasswordField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String = "Password",
    isError: Boolean = false,
    modifier: Modifier = Modifier
) {
    var visible by rememberSaveable { mutableStateOf(false) }

    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label) },
        isError = isError,
        singleLine = true,
        visualTransformation = if (visible) {
            VisualTransformation.None
        } else {
            PasswordVisualTransformation()
        },
        trailingIcon = {
            IconButton(onClick = { visible = !visible }) {
                Icon(
                    imageVector = if (visible) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                    contentDescription = if (visible) "Sembunyikan password" else "Tampilkan password"
                )
            }
        },
        modifier = modifier
    )
}
```

</details>

### Challenge 2: Kenapa Memakai `rememberSaveable` untuk Input Form?

Jelaskan perbedaan pengalaman pengguna saat memakai `remember` vs `rememberSaveable` pada input form di Android.

<details>
<summary>Lihat solusi</summary>

Jika memakai `remember`, seluruh teks yang sedang diketik pengguna akan hilang saat layar diputar atau tema gelap/terang berubah (karena Activity dibuat ulang). `rememberSaveable` menyimpan state ke `Bundle` sehingga teks form tetap utuh.

</details>

## Ringkasan

- `remember` menyimpan state lintas recomposition; `rememberSaveable` juga mempertahankannya saat rotasi layar.
- State Hoisting memisahkan state ke induk dan membuat komponen anak stateless serta mudah diuji.
- Selalu validasi input sebelum mengirim data ke ViewModel atau API.

Lanjut ke [LazyColumn, LazyVerticalGrid, dan Navigation Compose](/blog/compose-dasar-05-lazylist-navigation).
