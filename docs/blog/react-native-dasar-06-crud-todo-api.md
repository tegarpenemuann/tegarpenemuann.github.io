---
title: "Implementasi CRUD Todo API: Search Debounce, Filter, Pagination, dan Pull-to-Refresh"
---

# Implementasi CRUD Todo API: Search Debounce, Filter, Pagination, dan Pull-to-Refresh

Sekarang kita sambungkan layar utama aplikasi React Native ke endpoint `/api/v1/todos` backend Go: menampilkan daftar dengan `FlatList`, pull-to-refresh (`RefreshControl`), infinite scroll pagination (`onEndReached`), filter `Semua`/`Aktif`/`Selesai`, pencarian debounced, modal tambah/edit, toggle `completed`, dan konfirmasi hapus.

## Todo Service (`src/services/todoService.ts`)

```ts
import { apiClient } from '../lib/apiClient'
import type { ApiEnvelope, Todo, TodoListData } from '../types/api'

export type ListTodosParams = {
  page?: number
  limit?: number
  completed?: boolean
  q?: string
}

export const todoService = {
  async list(params: ListTodosParams): Promise<TodoListData> {
    const res = await apiClient.get<ApiEnvelope<TodoListData>>('/api/v1/todos', {
      params
    })
    return res.data.data!
  },

  async create(title: string, description: string): Promise<Todo> {
    const res = await apiClient.post<ApiEnvelope<Todo>>('/api/v1/todos', {
      title,
      description
    })
    return res.data.data!
  },

  async update(
    id: number,
    payload: { title: string; description: string; completed: boolean }
  ): Promise<Todo> {
    const res = await apiClient.put<ApiEnvelope<Todo>>(`/api/v1/todos/${id}`, payload)
    return res.data.data!
  },

  async remove(id: number): Promise<void> {
    await apiClient.delete(`/api/v1/todos/${id}`)
  }
}
```

## Custom Hook `useDebounce` (`src/hooks/useDebounce.ts`)

```ts
import { useEffect, useState } from 'react'

export function useDebounce<T>(value: T, delayMs = 350): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(id)
  }, [value, delayMs])

  return debounced
}
```

## Layar Daftar Todo Lengkap (`app/(app)/index.tsx`)

```tsx
import { Stack, useRouter } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import { AvatarCircle } from '../../components/AvatarCircle'
import { TodoCard } from '../../components/TodoCard'
import { useAuth } from '../../src/context/AuthContext'
import { useDebounce } from '../../src/hooks/useDebounce'
import { getApiErrorMessage } from '../../src/lib/apiClient'
import { resolveAssetUrl } from '../../src/lib/apiConfig'
import { todoService } from '../../src/services/todoService'
import type { Todo } from '../../src/types/api'

type Filter = 'all' | 'active' | 'completed'

export default function TodosScreen() {
  const { user } = useAuth()
  const router = useRouter()

  const [todos, setTodos] = useState<Todo[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 350)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Todo | null>(null)
  const [formTitle, setFormTitle] = useState('')
  const [formDesc, setFormDesc] = useState('')
  const [saving, setSaving] = useState(false)

  const fetchTodos = useCallback(
    async (targetPage: number, mode: 'initial' | 'refresh' | 'more') => {
      if (mode === 'initial') setLoading(true)
      if (mode === 'refresh') setRefreshing(true)
      if (mode === 'more') setLoadingMore(true)

      try {
        const completed = filter === 'all' ? undefined : filter === 'completed'
        const data = await todoService.list({
          page: targetPage,
          limit: 10,
          completed,
          q: debouncedSearch.trim() || undefined
        })

        setTodos((prev) => (targetPage === 1 ? data.items : [...prev, ...data.items]))
        setTotal(data.total)
        setPage(targetPage)
      } catch (err) {
        Alert.alert('Gagal Memuat Todo', getApiErrorMessage(err))
      } finally {
        setLoading(false)
        setRefreshing(false)
        setLoadingMore(false)
      }
    },
    [filter, debouncedSearch]
  )

  useEffect(() => {
    fetchTodos(1, 'initial')
  }, [fetchTodos])

  function handleLoadMore() {
    if (loading || loadingMore || refreshing) return
    if (todos.length >= total) return
    fetchTodos(page + 1, 'more')
  }

  function openEditor(todo?: Todo) {
    setEditing(todo ?? null)
    setFormTitle(todo?.title ?? '')
    setFormDesc(todo?.description ?? '')
    setModalOpen(true)
  }

  async function handleSaveTodo() {
    const cleanTitle = formTitle.trim()
    if (!cleanTitle) {
      Alert.alert('Validasi', 'Judul todo wajib diisi.')
      return
    }
    setSaving(true)
    try {
      if (editing) {
        const updated = await todoService.update(editing.id, {
          title: cleanTitle,
          description: formDesc.trim(),
          completed: editing.completed
        })
        setTodos((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
      } else {
        await todoService.create(cleanTitle, formDesc.trim())
        await fetchTodos(1, 'refresh')
      }
      setModalOpen(false)
    } catch (err) {
      Alert.alert('Gagal Menyimpan', getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function handleToggle(todo: Todo) {
    try {
      const updated = await todoService.update(todo.id, {
        title: todo.title,
        description: todo.description,
        completed: !todo.completed
      })
      setTodos((prev) => prev.map((t) => (t.id === todo.id ? updated : t)))
    } catch (err) {
      Alert.alert('Gagal Update', getApiErrorMessage(err))
    }
  }

  function handleDelete(todo: Todo) {
    Alert.alert('Hapus Todo?', `Yakin ingin menghapus "${todo.title}"?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            await todoService.remove(todo.id)
            setTodos((prev) => prev.filter((t) => t.id !== todo.id))
            setTotal((prev) => Math.max(0, prev - 1))
          } catch (err) {
            Alert.alert('Gagal Menghapus', getApiErrorMessage(err))
          }
        }
      }
    ])
  }

  const avatarUri = resolveAssetUrl(user?.avatar_url ?? '')

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          title: `Todo Saya (${total})`,
          headerRight: () => (
            <Pressable onPress={() => router.push('/(app)/profile')}>
              <AvatarCircle uri={avatarUri} name={user?.name ?? ''} size={34} />
            </Pressable>
          )
        }}
      />

      <View style={styles.controls}>
        <TextInput
          style={styles.searchInput}
          placeholder="Cari todo..."
          value={search}
          onChangeText={setSearch}
        />
        <View style={styles.chips}>
          {(['all', 'active', 'completed'] as const).map((status) => (
            <Pressable
              key={status}
              style={[styles.chip, filter === status && styles.chipActive]}
              onPress={() => setFilter(status)}
            >
              <Text style={[styles.chipText, filter === status && styles.chipTextActive]}>
                {status === 'all' ? 'Semua' : status === 'active' ? 'Aktif' : 'Selesai'}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#6366f1" />
        </View>
      ) : (
        <FlatList
          data={todos}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchTodos(1, 'refresh')}
            />
          }
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={{ color: '#64748b' }}>Belum ada todo.</Text>
            </View>
          }
          ListFooterComponent={
            loadingMore ? <ActivityIndicator style={{ marginVertical: 16 }} /> : null
          }
          renderItem={({ item }) => (
            <Pressable onLongPress={() => openEditor(item)}>
              <TodoCard
                title={item.title}
                description={item.description}
                completed={item.completed}
                onToggle={() => handleToggle(item)}
                onDelete={() => handleDelete(item)}
              />
            </Pressable>
          )}
        />
      )}

      <Pressable style={styles.fab} onPress={() => openEditor()}>
        <Text style={styles.fabText}>+ Tambah</Text>
      </Pressable>

      <Modal visible={modalOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editing ? 'Edit Todo' : 'Tambah Todo'}
            </Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Judul todo"
              value={formTitle}
              onChangeText={setFormTitle}
            />
            <TextInput
              style={[styles.searchInput, { minHeight: 80, textAlignVertical: 'top' }]}
              placeholder="Deskripsi (opsional)"
              multiline
              value={formDesc}
              onChangeText={setFormDesc}
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setModalOpen(false)}>
                <Text style={styles.cancelText}>Batal</Text>
              </Pressable>
              <Pressable
                style={styles.saveBtn}
                disabled={saving}
                onPress={handleSaveTodo}
              >
                <Text style={styles.saveText}>{saving ? 'Menyimpan...' : 'Simpan'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  controls: { padding: 16, paddingBottom: 8, gap: 10 },
  searchInput: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 12
  },
  chips: { flexDirection: 'row', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff'
  },
  chipActive: { backgroundColor: '#6366f1', borderColor: '#6366f1' },
  chipText: { color: '#334155', fontWeight: '600', fontSize: 13 },
  chipTextActive: { color: '#ffffff' },
  listContent: { padding: 16, paddingBottom: 96, gap: 10, flexGrow: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 48 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    backgroundColor: '#6366f1',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 999,
    elevation: 4
  },
  fabText: { color: '#ffffff', fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20
  },
  modalCard: { backgroundColor: '#ffffff', borderRadius: 16, padding: 20, gap: 12 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 16 },
  cancelText: { color: '#64748b', fontWeight: '600' },
  saveBtn: { backgroundColor: '#6366f1', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  saveText: { color: '#ffffff', fontWeight: '700' }
})
```

## Referensi Dokumentasi Resmi

- [React Native `Modal`](https://reactnative.dev/docs/modal)
- [React Native `RefreshControl`](https://reactnative.dev/docs/refreshcontrol)

## Challenge

### Challenge 1: Tambah Tombol `Edit` Eksplisit di `TodoCard`

Tambahkan prop opsional `onEdit?: () => void` pada `TodoCard` sehingga pengguna bisa mengedit todo dengan satu tap tombol `Edit` selain `onLongPress`.

<details>
<summary>Lihat solusi</summary>

Tambahkan tombol di samping tombol `Hapus` di `TodoCard.tsx`:

```tsx
{onEdit && (
  <Pressable onPress={onEdit} style={styles.editBtn}>
    <Text style={styles.editText}>Edit</Text>
  </Pressable>
)}
```

Lalu kirim `onEdit={() => openEditor(item)}` dari `TodosScreen`.

</details>

### Challenge 2: Sinkronisasi Saat Kembali dari Layar Profile

Karena `AvatarCircle` di header membaca `user.avatar_url` dari `AuthContext`, apa yang terjadi begitu pengguna selesai mengganti avatar di layar `Profile` dan menekan tombol Back?

<details>
<summary>Lihat solusi</summary>

Karena `ProfileScreen` memanggil `setUser(updated)` pada `AuthContext`, `TodosScreen` langsung re-render dengan `avatar_url` terbaru tanpa perlu memanggil `GET /api/v1/profile` ulang.

</details>

## Ringkasan

- `todoService` membungkus seluruh endpoint CRUD Todo backend Go (`/api/v1/todos`).
- `useDebounce` membatasi request pencarian saat user mengetik.
- `FlatList` bersama `RefreshControl` dan `onEndReached` memberikan pengalaman daftar native yang mulus.

Lanjut ke [Penanganan Error Jaringan, Optimistic Update, dan UX Mobile yang Halus](/blog/react-native-dasar-07-error-handling-offline-ux).
