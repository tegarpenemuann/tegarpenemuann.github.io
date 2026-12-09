---
title: "Update Profile dan CRUD Avatar Image dengan expo-image-picker dan FormData"
---

# Update Profile dan CRUD Avatar Image dengan expo-image-picker dan FormData

Di bagian ini kita mengimplementasikan fitur **Update Profile dan CRUD Gambar Avatar** ke backend Go (`PUT /api/v1/profile` via `multipart/form-data` dan `DELETE /api/v1/profile/avatar`) menggunakan **`expo-image-picker`** dan **`FormData`** khusus React Native.

## Install `expo-image-picker` dan Konfigurasi Izin

Pasang plugin resmi Expo:

```bash
npx expo install expo-image-picker
```

Tambahkan konfigurasi plugin di `app.json` agar iOS dan Android memiliki pesan izin yang jelas saat pengguna membuka galeri atau kamera:

```json
{
  "expo": {
    "plugins": [
      [
        "expo-image-picker",
        {
          "photosPermission": "Aplikasi memerlukan akses galeri untuk memilih foto profil.",
          "cameraPermission": "Aplikasi memerlukan akses kamera untuk mengambil foto profil."
        }
      ]
    ]
  }
}
```

## Profile Service dengan React Native `FormData` (`src/services/profileService.ts`)

Berbeda dari web yang mengirim objek `File`, di React Native `FormData` menerima objek `{ uri, name, type }` untuk bagian file multipart:

```ts
import { apiClient } from '../lib/apiClient'
import type { ApiEnvelope, User } from '../types/api'

export type PickedAvatar = {
  uri: string
  fileName: string
  mimeType: string
}

export const profileService = {
  async updateProfile(name: string, avatar?: PickedAvatar | null): Promise<User> {
    const formData = new FormData()
    if (name.trim()) {
      formData.append('name', name.trim())
    }
    if (avatar) {
      formData.append('avatar', {
        uri: avatar.uri,
        name: avatar.fileName,
        type: avatar.mimeType
      } as unknown as Blob)
    }

    const res = await apiClient.put<ApiEnvelope<User>>('/api/v1/profile', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    return res.data.data!
  },

  async deleteAvatar(): Promise<User> {
    const res = await apiClient.delete<ApiEnvelope<User>>('/api/v1/profile/avatar')
    return res.data.data!
  }
}
```

## Layar Profile (`app/(app)/profile.tsx`)

```tsx
import * as ImagePicker from 'expo-image-picker'
import { useState } from 'react'
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { AvatarCircle } from '../../components/AvatarCircle'
import { FormScreenContainer } from '../../components/FormScreenContainer'
import { useAuth } from '../../src/context/AuthContext'
import { getApiErrorMessage } from '../../src/lib/apiClient'
import { resolveAssetUrl } from '../../src/lib/apiConfig'
import { profileService, type PickedAvatar } from '../../src/services/profileService'

const MAX_BYTES = 2 * 1024 * 1024

export default function ProfileScreen() {
  const { user, setUser, logout } = useAuth()

  const [name, setName] = useState(user?.name ?? '')
  const [picked, setPicked] = useState<PickedAvatar | null>(null)
  const [saving, setSaving] = useState(false)

  async function pickFrom(source: 'gallery' | 'camera') {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync()
      if (!perm.granted) {
        Alert.alert('Izin Ditolak', 'Aktifkan izin kamera untuk mengambil foto.')
        return
      }
    }

    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8
    }

    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options)

    if (result.canceled || !result.assets.length) return

    const asset = result.assets[0]
    if (asset.fileSize && asset.fileSize > MAX_BYTES) {
      Alert.alert('File Terlalu Besar', 'Ukuran gambar maksimal 2MB.')
      return
    }

    const mimeType = asset.mimeType || 'image/jpeg'
    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg'
    setPicked({
      uri: asset.uri,
      fileName: asset.fileName || `avatar.${ext}`,
      mimeType
    })
  }

  async function handleSave() {
    if (!name.trim() && !picked) {
      Alert.alert('Info', 'Ubah nama atau pilih foto baru terlebih dahulu.')
      return
    }
    setSaving(true)
    try {
      const updated = await profileService.updateProfile(name, picked)
      setUser(updated)
      setPicked(null)
      Alert.alert('Sukses', 'Profil berhasil diperbarui.')
    } catch (err) {
      Alert.alert('Gagal', getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteAvatar() {
    Alert.alert('Hapus Avatar?', 'Foto profil akan dihapus dari server.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          setSaving(true)
          try {
            const updated = await profileService.deleteAvatar()
            setUser(updated)
            setPicked(null)
          } catch (err) {
            Alert.alert('Gagal', getApiErrorMessage(err))
          } finally {
            setSaving(false)
          }
        }
      }
    ])
  }

  const avatarUri = picked?.uri || resolveAssetUrl(user?.avatar_url ?? '')

  return (
    <FormScreenContainer>
      <View style={styles.avatarSection}>
        <AvatarCircle uri={avatarUri} name={user?.name ?? ''} size={112} />
        <View style={styles.row}>
          <Pressable
            style={styles.outlineBtn}
            disabled={saving}
            onPress={() => pickFrom('gallery')}
          >
            <Text style={styles.outlineText}>Galeri</Text>
          </Pressable>
          <Pressable
            style={styles.outlineBtn}
            disabled={saving}
            onPress={() => pickFrom('camera')}
          >
            <Text style={styles.outlineText}>Kamera</Text>
          </Pressable>
        </View>
        {!!user?.avatar_url && (
          <Pressable disabled={saving} onPress={handleDeleteAvatar}>
            <Text style={styles.dangerLink}>Hapus Avatar</Text>
          </Pressable>
        )}
      </View>

      <Text style={styles.label}>Nama</Text>
      <TextInput style={styles.input} value={name} onChangeText={setName} />

      <Pressable
        style={[styles.primaryBtn, saving && styles.disabled]}
        disabled={saving}
        onPress={handleSave}
      >
        <Text style={styles.primaryText}>
          {saving ? 'Menyimpan...' : 'Simpan Profil'}
        </Text>
      </Pressable>

      <Pressable style={styles.logoutBtn} disabled={saving} onPress={logout}>
        <Text style={styles.logoutText}>Keluar (Logout)</Text>
      </Pressable>
    </FormScreenContainer>
  )
}

const styles = StyleSheet.create({
  avatarSection: { alignItems: 'center', gap: 12, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 12 },
  outlineBtn: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#ffffff'
  },
  outlineText: { color: '#0f172a', fontWeight: '600' },
  dangerLink: { color: '#dc2626', fontWeight: '600', marginTop: 4 },
  label: { fontWeight: '600', color: '#334155' },
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 12,
    fontSize: 15
  },
  primaryBtn: {
    backgroundColor: '#6366f1',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8
  },
  disabled: { opacity: 0.6 },
  primaryText: { color: '#ffffff', fontWeight: '700' },
  logoutBtn: {
    marginTop: 16,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#fee2e2'
  },
  logoutText: { color: '#b91c1c', fontWeight: '700' }
})
```

## Referensi Dokumentasi Resmi

- [Expo ImagePicker Documentation](https://docs.expo.dev/versions/latest/sdk/imagepicker/)
- [React Native `Image` Component](https://reactnative.dev/docs/image)

## Challenge

### Challenge 1: Validasi Tipe MIME Gambar di Client

Tambahkan pengecekan pada `pickFrom` agar hanya menerima `image/jpeg`, `image/png`, dan `image/webp` sebelum menyimpan state `picked`.

<details>
<summary>Lihat solusi</summary>

```ts
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp']
const mimeType = asset.mimeType || 'image/jpeg'
if (!ALLOWED.includes(mimeType)) {
  Alert.alert('Format Tidak Didukung', 'Gunakan gambar JPEG, PNG, atau WebP.')
  return
}
```

</details>

### Challenge 2: Tombol Batal Pilih Foto Baru

Jika pengguna sudah memilih foto baru (`picked !== null`) tetapi berubah pikiran sebelum menekan `Simpan Profil`, tampilkan tombol `Batalkan Foto Baru` yang mengembalikan preview ke avatar lama dari server.

<details>
<summary>Lihat solusi</summary>

```tsx
{picked && (
  <Pressable onPress={() => setPicked(null)}>
    <Text style={{ color: '#475569', fontWeight: '600' }}>Batalkan Foto Baru</Text>
  </Pressable>
)}
```

</details>

## Ringkasan

- `expo-image-picker` mendukung crop persegi (`aspect: [1, 1]`) dan kompresi (`quality: 0.8`) langsung sebelum upload.
- Di React Native, `FormData.append('avatar', { uri, name, type })` mengirim file multipart ke endpoint `PUT /api/v1/profile` backend Go.
- `DELETE /api/v1/profile/avatar` menghapus file avatar di server dan otomatis menyinkronkan `AuthContext`.

Lanjut ke [Implementasi CRUD Todo API: Search Debounce, Filter, Pagination, dan Pull-to-Refresh](/blog/react-native-dasar-06-crud-todo-api).
