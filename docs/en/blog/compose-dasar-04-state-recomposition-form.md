---
title: "State, Recomposition, State Hoisting, and Form Inputs in Compose"
---

# State, Recomposition, State Hoisting, and Form Inputs in Compose

In Jetpack Compose, UI is a pure function of state (`UI = f(State)`). When state changes, Compose selectively **recomposes** only the composables reading that state. In this part we cover `remember`, `rememberSaveable`, **State Hoisting**, and validated form inputs.

## `remember` vs `rememberSaveable`

- **`remember { mutableStateOf(...) }`**: preserves values across recompositions, but resets on configuration changes such as screen rotation.
- **`rememberSaveable { mutableStateOf(...) }`**: survives both recompositions **and configuration changes** (for primitives and `Parcelable` types).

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
        Text("Count: $count")
        Button(onClick = { count++ }) { Text("+") }
    }
}
```

## State Hoisting

Make reusable components **stateless** by lifting state to the caller and passing `value` + `onValueChange`:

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

Hoisted components work seamlessly across Login, Register, Profile, and Todo screens and are trivial to test.

## Validated Form Input Example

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
            label = "Todo Title",
            errorMessage = titleError
        )
        OutlinedTextField(
            value = description,
            onValueChange = { description = it },
            label = { Text("Description (optional)") },
            minLines = 2,
            modifier = Modifier.fillMaxWidth()
        )
        Button(
            onClick = {
                val cleanTitle = title.trim()
                if (cleanTitle.isEmpty()) {
                    titleError = "Title cannot be empty"
                    return@Button
                }
                onSubmit(cleanTitle, description.trim())
                title = ""
                description = ""
            },
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Save Todo")
        }
    }
}
```

## Official Documentation

- [State and Jetpack Compose](https://developer.android.com/develop/ui/compose/state)
- [Where to Hoist State](https://developer.android.com/develop/ui/compose/state-hoisting)
- [Handle User Input in Compose](https://developer.android.com/develop/ui/compose/text/user-input)

## Challenges

### Challenge 1: Password Field with Visibility Toggle

Build a stateless `PasswordField(value, onValueChange, label, isError)` composable using `PasswordVisualTransformation` and an `IconButton` to toggle password visibility.

<details>
<summary>Show solution</summary>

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
                    contentDescription = if (visible) "Hide password" else "Show password"
                )
            }
        },
        modifier = modifier
    )
}
```

</details>

### Challenge 2: Why Use `rememberSaveable` for Form Fields?

Explain the UX difference between `remember` and `rememberSaveable` when a user fills out a form on Android.

<details>
<summary>Show solution</summary>

With `remember`, rotating the device or toggling dark mode recreates the Activity and wipes everything the user typed. `rememberSaveable` persists form state in the saved instance `Bundle` so user input stays intact.

</details>

## Summary

- `remember` keeps state across recompositions; `rememberSaveable` also survives configuration changes.
- State Hoisting keeps child composables stateless, reusable, and easy to test.
- Validate user inputs before invoking ViewModel or network operations.

Next: [LazyColumn, LazyVerticalGrid, and Navigation Compose](/en/blog/compose-dasar-05-lazylist-navigation).
