---
title: "Integrating Todo CRUD API in Flutter: Search, Filter, Pagination, and Pull-to-Refresh"
---

# Integrating Todo CRUD API in Flutter: Search, Filter, Pagination, and Pull-to-Refresh

In the final part of the Flutter series, we finish our fullstack integration with the Go backend by building **Todo CRUD**: `RefreshIndicator` (pull-to-refresh), `FilterChip` (`All`, `Active`, `Done`), debounced search, pagination (`Load More`), create/edit/toggle/delete actions, and full app wiring in `lib/main.dart`.

## Models and Todo Service (`lib/models/todo_model.dart` & `lib/services/todo_service.dart`)

`lib/models/todo_model.dart`:

```dart
class TodoModel {
  final int id;
  final String title;
  final String description;
  final bool completed;

  const TodoModel({
    required this.id,
    required this.title,
    required this.description,
    required this.completed,
  });

  factory TodoModel.fromJson(Map<String, dynamic> json) {
    return TodoModel(
      id: (json['id'] as num).toInt(),
      title: json['title'] as String,
      description: (json['description'] as String?) ?? '',
      completed: (json['completed'] as bool?) ?? false,
    );
  }
}

class TodoPageResult {
  final List<TodoModel> items;
  final int total;
  final int page;
  final int limit;

  const TodoPageResult({
    required this.items,
    required this.total,
    required this.page,
    required this.limit,
  });

  factory TodoPageResult.fromJson(Map<String, dynamic> json) {
    final rawItems = (json['items'] as List<dynamic>? ?? []);
    return TodoPageResult(
      items: rawItems
          .map((e) => TodoModel.fromJson(e as Map<String, dynamic>))
          .toList(),
      total: (json['total'] as num).toInt(),
      page: (json['page'] as num).toInt(),
      limit: (json['limit'] as num).toInt(),
    );
  }
}
```

`lib/services/todo_service.dart`:

```dart
import 'package:dio/dio.dart';
import '../models/todo_model.dart';

class TodoService {
  final Dio _dio;

  TodoService(this._dio);

  Future<TodoPageResult> list({
    int page = 1,
    int limit = 10,
    bool? completed,
    String? query,
  }) async {
    final res = await _dio.get('/api/v1/todos', queryParameters: {
      'page': page,
      'limit': limit,
      if (completed != null) 'completed': completed,
      if (query != null && query.trim().isNotEmpty) 'q': query.trim(),
    });
    return TodoPageResult.fromJson(res.data['data'] as Map<String, dynamic>);
  }

  Future<TodoModel> create({
    required String title,
    required String description,
  }) async {
    final res = await _dio.post('/api/v1/todos', data: {
      'title': title,
      'description': description,
    });
    return TodoModel.fromJson(res.data['data'] as Map<String, dynamic>);
  }

  Future<TodoModel> update({
    required int id,
    required String title,
    required String description,
    required bool completed,
  }) async {
    final res = await _dio.put('/api/v1/todos/$id', data: {
      'title': title,
      'description': description,
      'completed': completed,
    });
    return TodoModel.fromJson(res.data['data'] as Map<String, dynamic>);
  }

  Future<void> delete(int id) async {
    await _dio.delete('/api/v1/todos/$id');
  }
}
```

## Todo List Screen (`lib/pages/todo_list_page.dart`)

```dart
import 'dart:async';
import 'package:flutter/material.dart';
import '../core/api_config.dart';
import '../core/dio_client.dart';
import '../models/todo_model.dart';
import '../services/profile_service.dart';
import '../services/todo_service.dart';
import '../state/auth_controller.dart';
import 'profile_page.dart';

class TodoListPage extends StatefulWidget {
  final AuthController authController;
  final TodoService todoService;
  final ProfileService profileService;

  const TodoListPage({
    super.key,
    required this.authController,
    required this.todoService,
    required this.profileService,
  });

  @override
  State<TodoListPage> createState() => _TodoListPageState();
}

class _TodoListPageState extends State<TodoListPage> {
  final List<TodoModel> _todos = [];
  int _page = 1;
  int _total = 0;
  bool? _completedFilter;
  String _query = '';
  bool _loading = true;
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    _loadTodos(reset: true);
  }

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _loadTodos({bool reset = false}) async {
    if (reset) {
      _page = 1;
      setState(() => _loading = true);
    }
    try {
      final result = await widget.todoService.list(
        page: _page,
        limit: 10,
        completed: _completedFilter,
        query: _query,
      );
      if (!mounted) return;
      setState(() {
        if (reset) _todos.clear();
        _todos.addAll(result.items);
        _total = result.total;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _loading = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(extractDioError(e, 'Failed to load todos'))),
      );
    }
  }

  void _onSearchChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      _query = value;
      _loadTodos(reset: true);
    });
  }

  Future<void> _showTodoDialog([TodoModel? existing]) async {
    final titleCtrl = TextEditingController(text: existing?.title ?? '');
    final descCtrl = TextEditingController(text: existing?.description ?? '');

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(existing == null ? 'Add Todo' : 'Edit Todo'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: titleCtrl,
              decoration: const InputDecoration(labelText: 'Title'),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: descCtrl,
              decoration: const InputDecoration(labelText: 'Description'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () async {
              final title = titleCtrl.text.trim();
              if (title.isEmpty) return;
              if (existing == null) {
                await widget.todoService.create(
                  title: title,
                  description: descCtrl.text.trim(),
                );
              } else {
                await widget.todoService.update(
                  id: existing.id,
                  title: title,
                  description: descCtrl.text.trim(),
                  completed: existing.completed,
                );
              }
              if (ctx.mounted) Navigator.pop(ctx, true);
            },
            child: const Text('Save'),
          ),
        ],
      ),
    );

    titleCtrl.dispose();
    descCtrl.dispose();

    if (saved == true) {
      await _loadTodos(reset: true);
    }
  }

  Future<void> _toggleTodo(TodoModel item) async {
    try {
      final updated = await widget.todoService.update(
        id: item.id,
        title: item.title,
        description: item.description,
        completed: !item.completed,
      );
      if (!mounted) return;
      setState(() {
        final idx = _todos.indexWhere((t) => t.id == item.id);
        if (idx != -1) _todos[idx] = updated;
      });
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(extractDioError(e, 'Failed to update todo'))),
        );
      }
    }
  }

  Future<void> _deleteTodo(TodoModel item) async {
    await widget.todoService.delete(item.id);
    await _loadTodos(reset: true);
  }

  @override
  Widget build(BuildContext context) {
    final user = widget.authController.user;
    final avatarUrl = ApiConfig.resolveAsset(user?.avatarUrl ?? '');
    final hasMore = _todos.length < _total;

    return Scaffold(
      appBar: AppBar(
        title: Text('My Todos ($_total)'),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: InkWell(
              borderRadius: BorderRadius.circular(20),
              onTap: () {
                Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => ProfilePage(
                      authController: widget.authController,
                      profileService: widget.profileService,
                    ),
                  ),
                );
              },
              child: CircleAvatar(
                radius: 18,
                backgroundImage:
                    avatarUrl.isNotEmpty ? NetworkImage(avatarUrl) : null,
                child: avatarUrl.isEmpty
                    ? Text((user?.name ?? 'U').substring(0, 1).toUpperCase())
                    : null,
              ),
            ),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: () => _showTodoDialog(),
        child: const Icon(Icons.add),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
            child: TextField(
              onChanged: _onSearchChanged,
              decoration: const InputDecoration(
                prefixIcon: Icon(Icons.search),
                hintText: 'Search todos...',
                border: OutlineInputBorder(),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
            child: Row(
              children: [
                FilterChip(
                  label: const Text('All'),
                  selected: _completedFilter == null,
                  onSelected: (_) {
                    _completedFilter = null;
                    _loadTodos(reset: true);
                  },
                ),
                const SizedBox(width: 8),
                FilterChip(
                  label: const Text('Active'),
                  selected: _completedFilter == false,
                  onSelected: (_) {
                    _completedFilter = false;
                    _loadTodos(reset: true);
                  },
                ),
                const SizedBox(width: 8),
                FilterChip(
                  label: const Text('Done'),
                  selected: _completedFilter == true,
                  onSelected: (_) {
                    _completedFilter = true;
                    _loadTodos(reset: true);
                  },
                ),
              ],
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : RefreshIndicator(
                    onRefresh: () => _loadTodos(reset: true),
                    child: _todos.isEmpty
                        ? ListView(
                            children: const [
                              SizedBox(height: 120),
                              Center(child: Text('No todos yet.')),
                            ],
                          )
                        : ListView.builder(
                            itemCount: _todos.length + (hasMore ? 1 : 0),
                            itemBuilder: (context, index) {
                              if (index == _todos.length) {
                                return Padding(
                                  padding: const EdgeInsets.all(16),
                                  child: OutlinedButton(
                                    onPressed: () {
                                      _page++;
                                      _loadTodos();
                                    },
                                    child: const Text('Load More'),
                                  ),
                                );
                              }
                              final item = _todos[index];
                              return ListTile(
                                leading: Checkbox(
                                  value: item.completed,
                                  onChanged: (_) => _toggleTodo(item),
                                ),
                                title: Text(item.title),
                                subtitle: item.description.isEmpty
                                    ? null
                                    : Text(item.description),
                                onTap: () => _showTodoDialog(item),
                                trailing: IconButton(
                                  icon: const Icon(Icons.delete_outline),
                                  onPressed: () => _deleteTodo(item),
                                ),
                              );
                            },
                          ),
                  ),
          ),
        ],
      ),
    );
  }
}
```

## Full App Wiring in `lib/main.dart`

```dart
import 'package:flutter/material.dart';
import 'core/dio_client.dart';
import 'core/token_storage.dart';
import 'pages/login_page.dart';
import 'pages/todo_list_page.dart';
import 'services/auth_service.dart';
import 'services/profile_service.dart';
import 'services/todo_service.dart';
import 'state/auth_controller.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const FullstackTodoApp());
}

class FullstackTodoApp extends StatefulWidget {
  const FullstackTodoApp({super.key});

  @override
  State<FullstackTodoApp> createState() => _FullstackTodoAppState();
}

class _FullstackTodoAppState extends State<FullstackTodoApp> {
  late final TokenStorage _tokenStorage;
  late final DioClient _dioClient;
  late final AuthController _authController;
  late final TodoService _todoService;
  late final ProfileService _profileService;

  @override
  void initState() {
    super.initState();
    _tokenStorage = TokenStorage();
    _dioClient = DioClient(
      tokenStorage: _tokenStorage,
      onSessionExpired: () => _authController.handleSessionExpired(),
    );
    _authController = AuthController(
      AuthService(_dioClient.dio),
      _tokenStorage,
    )..restoreSession();
    _todoService = TodoService(_dioClient.dio);
    _profileService = ProfileService(_dioClient.dio);
  }

  @override
  void dispose() {
    _authController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'Fullstack Todo Flutter + Go',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: Colors.indigo),
        useMaterial3: true,
      ),
      home: ListenableBuilder(
        listenable: _authController,
        builder: (context, _) {
          if (_authController.isChecking) {
            return const Scaffold(
              body: Center(child: CircularProgressIndicator()),
            );
          }
          if (!_authController.isLoggedIn) {
            return LoginPage(authController: _authController);
          }
          return TodoListPage(
            authController: _authController,
            todoService: _todoService,
            profileService: _profileService,
          );
        },
      ),
    );
  }
}
```

## Official Documentation

- [API Reference: `RefreshIndicator`](https://api.flutter.dev/flutter/material/RefreshIndicator-class.html)
- [API Reference: `FilterChip`](https://api.flutter.dev/flutter/material/FilterChip-class.html)

## Challenges

### Challenge 1: Confirm Before Deleting a Todo

Wrap `_deleteTodo` with an `AlertDialog` confirmation and display a `SnackBar` on success or failure.

<details>
<summary>Show solution</summary>

```dart
Future<void> _deleteTodo(TodoModel item) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: const Text('Delete Todo?'),
      content: Text('Are you sure you want to delete "${item.title}"?'),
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
  if (ok != true) return;

  try {
    await widget.todoService.delete(item.id);
    await _loadTodos(reset: true);
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Todo deleted')),
      );
    }
  } catch (e) {
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(extractDioError(e, 'Failed to delete todo'))),
      );
    }
  }
}
```

</details>

### Challenge 2: Test Cross-Platform Sync (ReactTS Web + Flutter Mobile + Go Backend)

Sign in with the same account on both the **ReactTS** web app and **Flutter** mobile app simultaneously, upload a new avatar in Flutter, then refresh ReactTS to verify both profile avatar and todos stay synchronized from PostgreSQL.

<details>
<summary>Show solution</summary>

1. Boot the Go backend via `docker compose up -d --build`.
2. Start ReactTS (`npm run dev`) and Flutter (`flutter run`).
3. Log in with the same credentials on both clients (because `refresh_tokens` supports multiple rows per `user_id`, each device gets its own independent refresh session).
4. Upload an avatar or add a todo in Flutter, then refresh ReactTS to observe the live data from PostgreSQL.

</details>

## Summary

- Your Flutter app is now fully connected to the Go Clean Architecture REST API: JWT Auth + Auto Refresh Rotation, Profile Avatar Upload/Delete, and Todo CRUD with pull-to-refresh, search, filters, and pagination.
- One Go backend serves both Web (ReactTS) and Mobile (Flutter) clients concurrently with isolated refresh token sessions per device.
- Next steps: add offline caching with SQLite/Drift, push notifications (FCM), and scalable state management with Riverpod or BLoC.
