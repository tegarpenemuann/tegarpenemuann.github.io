---
title: "Penanganan Error Jaringan, Optimistic Update, dan UX Mobile yang Halus"
---

# Penanganan Error Jaringan, Optimistic Update, dan UX Mobile yang Halus

Aplikasi mobile sering dipakai di jaringan yang tidak stabil (4G berpindah ke Wi-Fi atau sinyal lemah). Agar aplikasi React Native terasa responsif seperti aplikasi native kelas atas, di bagian ini kita menambahkan **Optimistic Update dengan rollback**, **banner status offline memakai `NetInfo`**, dan **optimasi performa `FlatList`**.

## Optimistic Update + Rollback saat Toggle Todo

Saat pengguna mencentang todo, menunggu round-trip jaringan membuat checkbox terasa lambat. Dengan **Optimistic Update**, kita ubah state UI **langsung saat itu juga**, lalu kembalikan ke nilai awal (rollback) jika request `PUT /api/v1/todos/:id` ke backend Go gagal:

```tsx
async function handleToggleOptimistic(todo: Todo) {
  const previous = todos
  const optimisticNext = !todo.completed

  // 1. Update UI seketika
  setTodos((prev) =>
    prev.map((item) =>
      item.id === todo.id ? { ...item, completed: optimisticNext } : item
    )
  )

  try {
    // 2. Sinkronisasi ke backend Go
    const updated = await todoService.update(todo.id, {
      title: todo.title,
      description: todo.description,
      completed: optimisticNext
    })
    setTodos((prev) => prev.map((item) => (item.id === todo.id ? updated : item)))
  } catch (err) {
    // 3. Rollback jika API gagal
    setTodos(previous)
    Alert.alert('Gagal Menyimpan', getApiErrorMessage(err))
  }
}
```

## Banner Deteksi Offline dengan `@react-native-community/netinfo`

Pasang package NetInfo resmi:

```bash
npx expo install @react-native-community/netinfo
```

Buat komponen `components/OfflineBanner.tsx` yang otomatis muncul di bagian atas layar ketika perangkat kehilangan koneksi internet:

```tsx
import NetInfo from '@react-native-community/netinfo'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

export function OfflineBanner() {
  const [isOffline, setIsOffline] = useState(false)

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const offline = state.isConnected === false || state.isInternetReachable === false
      setIsOffline(offline)
    })
    return () => unsubscribe()
  }, [])

  if (!isOffline) return null

  return (
    <View style={styles.banner}>
      <Text style={styles.text}>
        Tidak ada koneksi internet. Beberapa aksi tidak dapat disimpan.
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#991b1b',
    paddingVertical: 8,
    paddingHorizontal: 16
  },
  text: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center'
  }
})
```

Pasang `<OfflineBanner />` tepat di atas konten utama di `TodosScreen` atau `app/(app)/_layout.tsx`.

## Optimasi Performa `FlatList`

Saat daftar Todo tumbuh hingga ratusan baris, beberapa kebiasaan kecil menjaga frame rate tetap 60 fps:

1. Bungkus `TodoCard` dengan `React.memo` agar mencentang satu baris tidak me-render ulang seluruh baris lain.
2. Stabilkan callback `renderItem` dan `keyExtractor` dengan `useCallback`.
3. Hindari membuat objek style inline baru (<code v-pre>style={{ padding: 16 }}</code>) di dalam `renderItem`; selalu pakai `StyleSheet.create`.
4. Atur `initialNumToRender={10}` dan `windowSize={5}` pada `FlatList` untuk menghemat RAM di HP Android kelas menengah.

## Referensi Dokumentasi Resmi

- [Optimizing `FlatList` Configuration](https://reactnative.dev/docs/optimizing-flatlist-configuration)
- [Expo NetInfo Documentation](https://docs.expo.dev/versions/latest/sdk/netinfo/)

## Challenge

### Challenge 1: Optimistic Delete dengan Rollback

Ubah `handleDelete` agar langsung menghapus item dari state `todos` dan `total`, lalu mengembalikannya jika `todoService.remove(todo.id)` gagal.

<details>
<summary>Lihat solusi</summary>

```tsx
async function performOptimisticDelete(todo: Todo) {
  const prevTodos = todos
  const prevTotal = total

  setTodos((list) => list.filter((t) => t.id !== todo.id))
  setTotal((n) => Math.max(0, n - 1))

  try {
    await todoService.remove(todo.id)
  } catch (err) {
    setTodos(prevTodos)
    setTotal(prevTotal)
    Alert.alert('Gagal Menghapus', getApiErrorMessage(err))
  }
}
```

</details>

### Challenge 2: Memoize `TodoCard`

Perbarui `components/TodoCard.tsx` memakai `React.memo` agar hanya re-render saat props-nya benar-benar berubah.

<details>
<summary>Lihat solusi</summary>

```tsx
import { memo } from 'react'

export const TodoCard = memo(function TodoCard({
  title,
  description,
  completed,
  onToggle,
  onDelete
}: TodoCardProps) {
  // ... isi komponen sama seperti sebelumnya
})
```

</details>

## Ringkasan

- Optimistic Update membuat interaksi toggle dan hapus terasa instan, sambil tetap aman lewat rollback jika API gagal.
- `NetInfo` memberi tahu pengguna secara jelas ketika perangkat sedang offline.
- `React.memo`, `useCallback`, dan `StyleSheet.create` menjaga performa `FlatList` tetap mulus.

Lanjut ke [Debugging, Testing dengan Jest, dan Build Produksi APK/AAB dengan EAS Build](/blog/react-native-dasar-08-debugging-testing-eas-build).
