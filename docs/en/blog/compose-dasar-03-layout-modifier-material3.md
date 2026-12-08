---
title: "Layouts, Modifiers, Material 3 Styling, and Previews in Jetpack Compose"
---

# Layouts, Modifiers, Material 3 Styling, and Previews in Jetpack Compose

Jetpack Compose layouts revolve around three simple primitives (`Column`, `Row`, and `Box`) shaped by **`Modifier`** chains. In this part we cover modifier ordering, spacing and alignment, and Material 3 theming.

## Three Core Layouts: `Column`, `Row`, and `Box`

- **`Column`**: stacks children vertically (`verticalArrangement`, `horizontalAlignment`).
- **`Row`**: arranges children horizontally (`horizontalArrangement`, `verticalAlignment`).
- **`Box`**: overlays children on top of each other (similar to `Stack` in Flutter or `FrameLayout` in XML).

Use `Arrangement.spacedBy(8.dp)` for consistent gaps without cluttering your tree with `Spacer`s:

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
                    contentDescription = "Delete todo"
                )
            }
        }
    }
}
```

Notice `Modifier.weight(1f)` on the `Column`: it expands to claim remaining horizontal width without pushing the `IconButton` off screen.

## Modifier Order Matters

Modifiers execute sequentially from top to bottom:

```kotlin
// 1. Click target includes the padding area (bigger tap target)
Box(
    modifier = Modifier
        .clickable { /* ... */ }
        .padding(16.dp)
)

// 2. Outer margin, then rounded background, then inner padding
Box(
    modifier = Modifier
        .padding(16.dp)
        .background(MaterialTheme.colorScheme.primaryContainer, RoundedCornerShape(12.dp))
        .padding(12.dp)
)
```

Best practice: accept `modifier: Modifier = Modifier` on every public `@Composable` and pass it to the root layout element.

## Material 3 `colorScheme` and `typography`

Avoid hardcoding colors like `Color.Black` or `Color.White`. Always pull tokens from `MaterialTheme.colorScheme` (`primary`, `surface`, `onSurface`, `onSurfaceVariant`, `error`) so your screens adapt automatically to **Light Mode** and **Dark Mode**.

## Official Documentation

- [Compose Layout Basics](https://developer.android.com/develop/ui/compose/layouts/basics)
- [List of Compose Modifiers](https://developer.android.com/develop/ui/compose/modifiers)
- [Material Design 3 in Compose](https://developer.android.com/develop/ui/compose/designsystems/material3)

## Challenges

### Challenge 1: Circular Avatar with Bottom-Right Edit Badge

Use `Box`, `clip(CircleShape)`, and `Alignment.BottomEnd` to place a small edit icon badge at the bottom-right corner of a `96.dp` circular avatar.

<details>
<summary>Show solution</summary>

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
                contentDescription = "Change photo",
                tint = MaterialTheme.colorScheme.onPrimary,
                modifier = Modifier.size(16.dp)
            )
        }
    }
}
```

</details>

### Challenge 2: Strike-Through Completed Todo Titles

Update `Text(text = title)` in `TodoRowCard` to apply `TextDecoration.LineThrough` when `completed == true`.

<details>
<summary>Show solution</summary>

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

## Summary

- `Column`, `Row`, and `Box` paired with `Arrangement.spacedBy` and `Modifier.weight` cover almost any Android layout.
- Modifier order controls sizing, padding, backgrounds, and touch targets.
- Reading colors and fonts from `MaterialTheme` gives automatic dark mode support.

Next: [State, Recomposition, State Hoisting, and Form Inputs in Compose](/en/blog/compose-dasar-04-state-recomposition-form).
