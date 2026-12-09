---
title: "Pengenalan React Native (Expo + TypeScript): Setup dan Komponen Inti"
---

# Pengenalan React Native (Expo + TypeScript): Setup dan Komponen Inti

React Native memungkinkan kamu membangun aplikasi mobile **Android dan iOS** menggunakan React dan TypeScript yang me-render komponen native asli. Di seri 8 bagian ini, kita mempelajari materi React Native yang benar-benar dibutuhkan untuk mengimplementasikan client mobile bagi [REST API Go Clean Architecture](/blog/golang-clean-api-01-setup-clean-arch) (Auth JWT + Refresh Token Rotation, Update Profile dengan Avatar Image, dan CRUD Todo).

## Kenapa Memakai Expo + TypeScript?

Dokumentasi resmi React Native merekomendasikan **Expo** sebagai framework utama untuk memulai proyek baru karena:

- **Setup cepat tanpa konfigurasi Xcode/Gradle rumit di awal**: langsung siap pakai TypeScript, router, secure storage, dan image picker.
- **API native resmi yang konsisten**: `expo-secure-store` untuk menyimpan JWT terenkripsi dan `expo-image-picker` untuk memilih foto profil.
- **Build cloud atau lokal fleksibel**: bisa build APK/AAB lewat EAS Build maupun `expo prebuild` kapan pun butuh kode native kustom.

## Setup Proyek Baru

Pastikan Node.js LTS (20+) sudah terpasang, lalu buat proyek baru:

```bash
npx create-expo-app@latest todo-rn-app
cd todo-rn-app
npx expo start
```

Saat Metro bundler berjalan:

- Tekan `a` untuk membuka di **Android Emulator** (pastikan emulator Android Studio sudah menyala).
- Tekan `i` untuk membuka di **iOS Simulator** (khusus macOS).
- Atau scan QR code memakai aplikasi **Expo Go** di HP fisik (satu jaringan Wi-Fi).

## Perbedaan React Web vs React Native

Jika kamu sudah familiar dengan ReactTS di web, hampir semua konsep (komponen, props, state, hooks, Context) tetap sama. Perbedaan utamanya ada pada **komponen UI dan styling**:

| React Web | React Native | Fungsi |
|---|---|---|
| `<div>`, `<section>` | `View` | Wadah layout (Flexbox default `flexDirection: 'column'`) |
| `<p>`, `<span>`, `<h1>` | `Text` | Semua teks wajib berada di dalam `<Text>` |
| `<input>` | `TextInput` | Input teks pengguna (`onChangeText`, bukan `onChange`) |
| `<button>` | `Pressable` | Elemen yang bisa ditekan dengan state `pressed` |
| `<img>` | `Image` | Menampilkan gambar lokal (`require`) atau URL (`{ uri }`) |
| CSS file | `StyleSheet.create(...)` | Styling berbasis objek JavaScript tanpa satuan `px` |

## Contoh Komponen Kartu Todo Pertama

Buat komponen `components/TodoCard.tsx` untuk mengenal `View`, `Text`, `Pressable`, dan `StyleSheet`:

```tsx
import { Pressable, StyleSheet, Text, View } from 'react-native'

type TodoCardProps = {
  title: string
  description?: string
  completed: boolean
  onToggle: () => void
  onDelete: () => void
}

export function TodoCard({
  title,
  description,
  completed,
  onToggle,
  onDelete
}: TodoCardProps) {
  return (
    <View style={styles.card}>
      <Pressable style={styles.content} onPress={onToggle}>
        <View style={[styles.checkbox, completed && styles.checkboxDone]}>
          {completed && <Text style={styles.checkMark}>✓</Text>}
        </View>
        <View style={styles.textWrap}>
          <Text
            style={[styles.title, completed && styles.titleDone]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {!!description && (
            <Text style={styles.desc} numberOfLines={2}>
              {description}
            </Text>
          )}
        </View>
      </Pressable>

      <Pressable
        style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
        onPress={onDelete}
      >
        <Text style={styles.deleteText}>Hapus</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 12
  },
  content: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center'
  },
  checkboxDone: {
    backgroundColor: '#6366f1'
  },
  checkMark: {
    color: '#ffffff',
    fontWeight: '700'
  },
  textWrap: {
    flex: 1,
    gap: 2
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a'
  },
  titleDone: {
    textDecorationLine: 'line-through',
    color: '#64748b'
  },
  desc: {
    fontSize: 13,
    color: '#64748b'
  },
  deleteBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#fee2e2'
  },
  deleteText: {
    color: '#b91c1c',
    fontSize: 12,
    fontWeight: '600'
  },
  pressed: {
    opacity: 0.7
  }
})
```

Perhatikan satu jebakan khas React Native: di dalam `View`, menulis `{description && <Text>{description}</Text>}` saat `description === ""` akan melempar runtime error **"Text strings must be rendered within a `<Text>` component"**! Selalu konversi ke boolean eksplisit dengan `!!description` atau `description.length > 0`.

## Referensi Dokumentasi Resmi

- [Dokumentasi Resmi React Native](https://reactnative.dev/docs/getting-started)
- [Dokumentasi Expo](https://docs.expo.dev/)
- [Core Components React Native](https://reactnative.dev/docs/components-and-apis)
- [Layout dengan Flexbox di React Native](https://reactnative.dev/docs/flexbox)

## Challenge

### Challenge 1: Buat Proyek dan Render `TodoCard`

Buat proyek Expo `todo-rn-app`, simpan komponen `TodoCard` di `components/TodoCard.tsx`, lalu tampilkan satu contoh `TodoCard` dengan state `completed` yang bisa di-toggle.

<details>
<summary>Lihat solusi</summary>

```tsx
import { useState } from 'react'
import { SafeAreaView, StyleSheet } from 'react-native'
import { TodoCard } from '../components/TodoCard'

export default function DemoScreen() {
  const [done, setDone] = useState(false)

  return (
    <SafeAreaView style={styles.container}>
      <TodoCard
        title="Integrasi API Go"
        description="Siapkan Axios dan JWT refresh token"
        completed={done}
        onToggle={() => setDone((prev) => !prev)}
        onDelete={() => {}}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#f8fafc' }
})
```

</details>

### Challenge 2: Komponen `AvatarCircle` dengan Fallback Inisial

Buat komponen `AvatarCircle({ uri, name, size = 48 })` yang menampilkan <code v-pre>&lt;Image source={{ uri }} /&gt;</code> berbentuk lingkaran jika `uri` ada, atau lingkaran berwarna berisi inisial huruf pertama `name` jika `uri` kosong.

<details>
<summary>Lihat solusi</summary>

```tsx
import { Image, StyleSheet, Text, View } from 'react-native'

type AvatarCircleProps = {
  uri?: string
  name: string
  size?: number
}

export function AvatarCircle({ uri, name, size = 48 }: AvatarCircleProps) {
  const radius = size / 2

  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: radius }}
      />
    )
  }

  return (
    <View
      style={[
        styles.fallback,
        { width: size, height: size, borderRadius: radius }
      ]}
    >
      <Text style={styles.initials}>
        {(name.trim()[0] || '?').toUpperCase()}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  fallback: {
    backgroundColor: '#e0e7ff',
    alignItems: 'center',
    justifyContent: 'center'
  },
  initials: {
    color: '#3730a3',
    fontWeight: '700',
    fontSize: 18
  }
})
```

</details>

## Ringkasan

- Expo + TypeScript adalah jalur tercepat dan resmi untuk membangun aplikasi React Native modern.
- Seluruh teks wajib berada di dalam `<Text>`, dan hindari string kosong di sisi kiri operator `&&`.
- `View`, `Text`, `TextInput`, `Pressable`, `Image`, dan `StyleSheet` adalah fondasi seluruh layar Auth, Profile, dan Todo kita.

Lanjut ke [Navigasi dengan Expo Router, Layout Responsif, dan FlatList](/blog/react-native-dasar-02-navigasi-layout-list).
