---
title: "Navigation, Forms, and Input Validation"
---

# Navigation, Forms, and Input Validation

In a CRUD app, users move between a list screen and a create/edit form, validate their input, and return with updated data. In this part we cover `Navigator`, `Form` + `TextFormField`, `TextEditingController`, confirmation dialogs, and `SnackBar` feedback.

## Navigation and Returning Data Between Screens

Flutter manages screens as a stack via `Navigator`:

- `Navigator.push(...)`: opens a new route on top of the current one.
- `Navigator.pop(context, result)`: closes the current route and optionally sends `result` back to the caller.

```dart
// Open the form screen and await a String? result
final result = await Navigator.push<String>(
  context,
  MaterialPageRoute(builder: (_) => const AddTitlePage()),
);

if (result != null && context.mounted) {
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(content: Text('Saved: $result')),
  );
}
```

Always check `mounted` (or `context.mounted`) before using `BuildContext` after an `await` so you never interact with an unmounted screen.

For larger apps needing deep links and web URLs, Flutter officially recommends [`go_router`](https://pub.dev/packages/go_router).

## Forms, `TextEditingController`, and Validation

Combine `Form` with `GlobalKey<FormState>` to validate multiple fields together, and `TextEditingController` to read or pre-fill input values (essential for edit screens):

```dart
import 'package:flutter/material.dart';

class AddTitlePage extends StatefulWidget {
  final String? initialTitle;

  const AddTitlePage({super.key, this.initialTitle});

  @override
  State<AddTitlePage> createState() => _AddTitlePageState();
}

class _AddTitlePageState extends State<AddTitlePage> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _titleController;

  @override
  void initState() {
    super.initState();
    _titleController = TextEditingController(text: widget.initialTitle ?? '');
  }

  @override
  void dispose() {
    _titleController.dispose();
    super.dispose();
  }

  void _submit() {
    if (!_formKey.currentState!.validate()) return;
    Navigator.pop(context, _titleController.text.trim());
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Title Form')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Form(
          key: _formKey,
          child: Column(
            children: [
              TextFormField(
                controller: _titleController,
                decoration: const InputDecoration(
                  labelText: 'Photo Title',
                  border: OutlineInputBorder(),
                ),
                validator: (value) {
                  if (value == null || value.trim().isEmpty) {
                    return 'Title is required';
                  }
                  if (value.trim().length < 3) {
                    return 'Title must be at least 3 characters';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: _submit,
                  child: const Text('Save'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
```

Always call `_titleController.dispose()` inside `dispose()` to avoid memory leaks.

## Confirmation Dialogs and `SnackBar`

Before deleting records or image files, prompt the user with `showDialog<bool>`:

```dart
Future<bool> confirmDelete(BuildContext context, String title) async {
  final confirmed = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: const Text('Delete Item?'),
      content: Text('"$title" and its photo will be permanently deleted.'),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(ctx, false),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(ctx, true),
          child: const Text('Delete'),
        ),
      ],
    ),
  );
  return confirmed ?? false;
}
```

## Official Documentation

- [Navigation and Routing in Flutter](https://docs.flutter.dev/ui/navigation)
- [Cookbook: Return Data from a Screen](https://docs.flutter.dev/cookbook/navigation/returning-data)
- [Cookbook: Build a Form with Validation](https://docs.flutter.dev/cookbook/forms/validation)
- [Cookbook: Display a SnackBar](https://docs.flutter.dev/cookbook/design/snackbars)

## Challenges

### Challenge 1: Title and Description Form

Extend `AddTitlePage` to include `Title` (required, minimum 3 characters) and `Description` (optional, maximum 150 characters), returning a `Map<String, String>` through `Navigator.pop`.

<details>
<summary>Show solution</summary>

```dart
import 'package:flutter/material.dart';

class NoteFormPage extends StatefulWidget {
  const NoteFormPage({super.key});

  @override
  State<NoteFormPage> createState() => _NoteFormPageState();
}

class _NoteFormPageState extends State<NoteFormPage> {
  final _formKey = GlobalKey<FormState>();
  final _titleCtrl = TextEditingController();
  final _descCtrl = TextEditingController();

  @override
  void dispose() {
    _titleCtrl.dispose();
    _descCtrl.dispose();
    super.dispose();
  }

  void _save() {
    if (!_formKey.currentState!.validate()) return;
    Navigator.pop(context, {
      'title': _titleCtrl.text.trim(),
      'description': _descCtrl.text.trim(),
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Add Note')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Form(
          key: _formKey,
          child: Column(
            children: [
              TextFormField(
                controller: _titleCtrl,
                decoration: const InputDecoration(labelText: 'Title'),
                validator: (v) =>
                    (v == null || v.trim().length < 3) ? 'Minimum 3 characters' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _descCtrl,
                maxLines: 3,
                decoration: const InputDecoration(labelText: 'Description'),
                validator: (v) =>
                    (v != null && v.trim().length > 150) ? 'Maximum 150 characters' : null,
              ),
              const SizedBox(height: 16),
              FilledButton(onPressed: _save, child: const Text('Save')),
            ],
          ),
        ),
      ),
    );
  }
}
```

</details>

### Challenge 2: Confirm Before Deleting an Item

Create an `IconButton(icon: Icon(Icons.delete))` that calls `confirmDelete` and shows a `SnackBar('Item deleted')` only when the user confirms.

<details>
<summary>Show solution</summary>

```dart
IconButton(
  icon: const Icon(Icons.delete),
  onPressed: () async {
    final ok = await confirmDelete(context, 'Holiday Photo');
    if (ok && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Item deleted')),
      );
    }
  },
)
```

</details>

## Summary

- `Navigator.push` and `Navigator.pop` let routes exchange data cleanly.
- `Form`, `GlobalKey<FormState>`, and `TextFormField` handle multi-field validation.
- Always dispose `TextEditingController` instances and check `context.mounted` after `await`.
- Use `AlertDialog` to guard destructive actions like deleting photos.

Next: [Async Programming, Basic State Management, and Local Storage](/en/blog/flutter-dasar-05-state-async-storage).
