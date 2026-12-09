---
title: "Navigasi dengan Expo Router, Layout Responsif, dan FlatList"
---

# Navigasi dengan Expo Router, Layout Responsif, dan FlatList

Sebelum menghubungkan aplikasi ke REST API Go, kita perlu menata tiga hal penting di mobile: **routing terstruktur** (memisahkan layar login/register dari layar utama), **form yang nyaman saat keyboard muncul**, dan **`FlatList`** yang mendukung pull-to-refresh serta infinite scroll pagination.

## Struktur Navigasi dengan Expo Router

Expo Router memakai **file-based routing** di dalam folder `app/`. Untuk aplikasi Todo + Auth kita, pisahkan grup rute `(auth)` dan `(app)`:

```text
app/
├── _layout.tsx             # Root layout: membungkus AuthProvider + redirect otomatis
├── (auth)/
│   ├── _layout.tsx         # Stack untuk layar tamu (tanpa back ke home)
│   ├── login.tsx           # /login
│   └── register.tsx        # /register
└── (app)/
    ├── _layout.tsx         # Stack / Tabs untuk user yang sudah login
    ├── index.tsx           # / (Daftar Todo)
    └── profile.tsx         # /profile (Edit Profile & Avatar)
```

Contoh `app/(auth)/_layout.tsx`:

```tsx
import { Stack } from 'expo-router'

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: true }}>
      <Stack.Screen name="login" options={{ title: 'Masuk' }} />
      <Stack.Screen name="register" options={{ title: 'Daftar Akun' }} />
    </Stack>
  )
}
```

Contoh `app/(app)/_layout.tsx`:

```tsx
import { Stack } from 'expo-router'

export default function AppLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: 'Todo Saya' }} />
      <Stack.Screen name="profile" options={{ title: 'Profil & Avatar' }} />
    </Stack>
  )
}
```

## Menangani Keyboard pada Layar Form (`KeyboardAvoidingView`)

Di iOS dan Android, keyboard virtual sering menutupi `TextInput` atau tombol submit di bagian bawah layar. Bungkus halaman form (Login, Register, Profile) dengan `KeyboardAvoidingView` + `ScrollView`:

```tsx
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet
} from 'react-native'
import type { ReactNode } from 'react'

export function FormScreenContainer({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#f8fafc' },
  content: { flexGrow: 1, padding: 20, gap: 12 }
})
```

`keyboardShouldPersistTaps="handled"` memastikan tombol `Simpan` atau `Masuk` langsung bekerja saat diklik walaupun keyboard sedang terbuka (tanpa perlu klik dua kali).

## Daftar Efisien dengan `FlatList`, `RefreshControl`, dan Pagination

Jangan pernah me-render daftar panjang dengan `ScrollView` + `.map()` di React Native. Selalu gunakan **`FlatList`** karena ia me-recycle item di luar layar dan sudah punya prop bawaan untuk pull-to-refresh (`refreshControl`) serta pagination (`onEndReached`):

```tsx
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native'
import { TodoCard } from '../components/TodoCard'

type SampleTodo = {
  id: number
  title: string
  description: string
  completed: boolean
}

type Props = {
  items: SampleTodo[]
  refreshing: boolean
  loadingMore: boolean
  onRefresh: () => void
  onLoadMore: () => void
  onToggle: (item: SampleTodo) => void
  onDelete: (item: SampleTodo) => void
}

export function TodoFlatList({
  items,
  refreshing,
  loadingMore,
  onRefresh,
  onLoadMore,
  onToggle,
  onDelete
}: Props) {
  return (
    <FlatList
      data={items}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={{ padding: 16, gap: 10, flexGrow: 1 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
      onEndReached={onLoadMore}
      onEndReachedThreshold={0.4}
      ListEmptyComponent={
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#64748b' }}>Belum ada todo.</Text>
        </View>
      }
      ListFooterComponent={
        loadingMore ? <ActivityIndicator style={{ marginVertical: 16 }} /> : null
      }
      renderItem={({ item }) => (
        <TodoCard
          title={item.title}
          description={item.description}
          completed={item.completed}
          onToggle={() => onToggle(item)}
          onDelete={() => onDelete(item)}
        />
      )}
    />
  )
}
```

## Referensi Dokumentasi Resmi

- [Expo Router Documentation](https://docs.expo.dev/router/introduction/)
- [React Native `FlatList`](https://reactnative.dev/docs/flatlist)
- [React Native `KeyboardAvoidingView`](https://reactnative.dev/docs/keyboardavoidingview)

## Challenge

### Challenge 1: Pindah ke Layar Profile dari Header

Gunakan `useRouter()` dari `expo-router` untuk berpindah ke `/profile` ketika avatar di pojok kanan atas ditekan.

<details>
<summary>Lihat solusi</summary>

```tsx
import { useRouter } from 'expo-router'
import { Pressable } from 'react-native'
import { AvatarCircle } from '../components/AvatarCircle'

export function HeaderProfileButton({ name, uri }: { name: string; uri?: string }) {
  const router = useRouter()
  return (
    <Pressable onPress={() => router.push('/profile')}>
      <AvatarCircle name={name} uri={uri} size={34} />
    </Pressable>
  )
}
```

</details>

### Challenge 2: Kenapa Memakai `keyExtractor` Unik di `FlatList`?

Jelaskan apa yang terjadi jika kamu memakai index array alih-alih `String(item.id)` sebagai `keyExtractor` saat item pertama dihapus dari daftar Todo.

<details>
<summary>Lihat solusi</summary>

Jika memakai index, menghapus item index `0` membuat seluruh item di bawahnya bergeser index, sehingga React Native salah mencocokkan komponen dan me-render ulang seluruh baris yang terlihat (bahkan bisa memicu gambar atau checkbox tampil pada item yang keliru). Memakai `String(item.id)` membuat pemetaan identitas tetap akurat.

</details>

## Ringkasan

- Grup rute Expo Router `(auth)` dan `(app)` memisahkan halaman tamu dan halaman terproteksi secara bersih.
- `FormScreenContainer` (`KeyboardAvoidingView` + `ScrollView` + `keyboardShouldPersistTaps="handled"`) mencegah keyboard menutupi input.
- `FlatList` menyediakan pull-to-refresh, empty state, dan infinite scroll pagination secara bawaan.

Lanjut ke [Axios Client, Expo SecureStore, dan Auto Refresh Token JWT untuk API Go](/blog/react-native-dasar-03-axios-securestore-jwt).
