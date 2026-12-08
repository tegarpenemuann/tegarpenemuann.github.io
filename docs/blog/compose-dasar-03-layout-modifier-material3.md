---
title: "Layout, Modifier, Styling Material 3, dan Preview di Jetpack Compose"
---

# Layout, Modifier, Styling Material 3, dan Preview di Jetpack Compose

Tata letak di Jetpack Compose dibangun dari tiga primitif sederhana (`Column`, `Row`, dan `Box`) yang diperkaya oleh **`Modifier`**. Di bagian ini kita pelajari urutan eksekusi `Modifier`, pengaturan spacing dan alignment, serta penerapan warna dan tipografi Material 3.

## Tiga Layout Utama: `Column`, `Row`, dan `Box`

- **`Column`**: menyusun elemen dari atas ke bawah (`verticalArrangement`, `horizontalAlignment`).
- **`Row`**: menyusun elemen dari kiri ke kanan (`horizontalArrangement`, `verticalAlignment`).
- **`Box`**: menumpuk elemen (mirip `Stack` di Flutter atau `FrameLayout` di XML).

Gunakan `Arrangement.spacedBy(8.dp)` agar jarak antar item konsisten tanpa menulis `Spacer` berulang kali:

```kotlin
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material3.Card
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

@Composable
fun TodoRowCard(
    title: String,
    description: String,
    completed: Boolean,
    onToggle: () -> Unit,
    onDelete: () -> Unit,
    modifier: Modifier = Modifier
) {
    Card(modifier = modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Checkbox(checked = completed, onCheckedChange = { onToggle() })

            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (description.isNotBlank()) {
                    Text(
                        text = description,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            IconButton(onClick = onDelete) {
                Icon(
                    imageVector = Icons.Outlined.Delete,
                    contentDescription = "Hapus todo"
                )
            }
        }
    }
}
```

Perhatikan `Modifier.weight(1f)` pada `Column`: ini membuat kolom teks mengambil seluruh ruang sisa di tengah tanpa mendorong `IconButton` keluar layar.

## Urutan `Modifier` Itu Sangat Berpengaruh

`Modifier` diterapkan secara berurutan dari atas ke bawah. Contoh perbedaan hasil:

```kotlin
// 1. Klik mencakup area padding (area sentuh lebih luas)
Box(
    modifier = Modifier
        .clickable { /* ... */ }
        .padding(16.dp)
)

// 2. Padding dulu baru background -> background tidak menyentuh tepi luar
Box(
    modifier = Modifier
        .padding(16.dp)
        .background(MaterialTheme.colorScheme.primaryContainer, RoundedCornerShape(12.dp))
        .padding(12.dp)
)
```

Best practice: setiap komponen `@Composable` publik sebaiknya menerima parameter `modifier: Modifier = Modifier` dan menerapkannya ke elemen root.

## Styling dengan Material 3 `colorScheme` dan `typography`

Hindari hardcode warna seperti `Color(0xFF000000)` atau `Color.White` di dalam komponen. Selalu baca token dari `MaterialTheme.colorScheme` (`primary`, `surface`, `onSurface`, `onSurfaceVariant`, `error`) agar aplikasi kamu otomatis terlihat bagus di **Light Mode** maupun **Dark Mode**.

## Referensi Dokumentasi Resmi

- [Compose Layout Basics](https://developer.android.com/develop/ui/compose/layouts/basics)
- [Daftar Lengkap Compose Modifiers](https://developer.android.com/develop/ui/compose/modifiers)
- [Material Design 3 di Compose](https://developer.android.com/develop/ui/compose/designsystems/material3)

## Challenge

### Challenge 1: Avatar Lingkaran dengan Badge Edit di Pojok Bawah

Gunakan `Box`, `clip(CircleShape)`, dan `Alignment.BottomEnd` untuk menempatkan ikon kamera kecil di sudut kanan bawah lingkaran avatar berukuran `96.dp`.

<details>
<summary>Lihat solusi</summary>

```kotlin
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp

@Composable
fun AvatarWithBadge(initials: String) {
    Box(modifier = Modifier.size(96.dp)) {
        Box(
            modifier = Modifier
                .size(96.dp)
                .clip(CircleShape)
                .background(MaterialTheme.colorScheme.primaryContainer),
            contentAlignment = Alignment.Center
        ) {
            Text(text = initials, style = MaterialTheme.typography.headlineMedium)
        }
        Box(
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .size(28.dp)
                .clip(CircleShape)
                .background(MaterialTheme.colorScheme.primary),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = Icons.Default.Edit,
                contentDescription = "Ganti foto",
                tint = MaterialTheme.colorScheme.onPrimary,
                modifier = Modifier.size(16.dp)
            )
        }
    }
}
```

</details>

### Challenge 2: Efek Coret pada Judul Todo yang Selesai

Modifikasi `Text(text = title)` di `TodoRowCard` agar menggunakan `TextDecoration.LineThrough` ketika `completed == true`.

<details>
<summary>Lihat solusi</summary>

```kotlin
import androidx.compose.ui.text.style.TextDecoration

Text(
    text = title,
    style = MaterialTheme.typography.titleMedium,
    textDecoration = if (completed) TextDecoration.LineThrough else TextDecoration.None,
    maxLines = 1,
    overflow = TextOverflow.Ellipsis
)
```

</details>

## Ringkasan

- `Column`, `Row`, dan `Box` bersama `Arrangement.spacedBy` dan `Modifier.weight` cukup untuk membangun hampir semua layout Android.
- Urutan rantai `Modifier` menentukan bagaimana ukuran, padding, background, dan area klik diterapkan.
- Memakai `MaterialTheme.colorScheme` dan `MaterialTheme.typography` menjaga dukungan dark mode otomatis.

Lanjut ke [State, Recomposition, State Hoisting, dan Form Input di Compose](/blog/compose-dasar-04-state-recomposition-form).
