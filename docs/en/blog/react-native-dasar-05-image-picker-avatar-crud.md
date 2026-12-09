---
title: "Profile Update and Avatar Image CRUD with expo-image-picker and FormData"
---

# Profile Update and Avatar Image CRUD with expo-image-picker and FormData

In this part we connect **Profile Update and Avatar Image CRUD** to our Go backend (`PUT /api/v1/profile` via `multipart/form-data` and `DELETE /api/v1/profile/avatar`) using **`expo-image-picker`** and React Native's **`FormData`**.

## Installing `expo-image-picker` and Configuring Permissions

Install the official Expo plugin:

```bash
npx expo install expo-image-picker
```

Add plugin permission descriptions in `app.json`:

```json
{
  "expo": {
    "plugins": [
      [
        "expo-image-picker",
        {
          "photosPermission": "This app needs gallery access to choose your profile photo.",
          "cameraPermission": "This app needs camera access to take a profile photo."
        }
      ]
    ]
  }
}
```

## Profile Service with React Native `FormData` (`src/services/profileService.ts`)

Unlike web `File` objects, React Native `FormData` accepts a `{ uri, name, type }` descriptor for multipart file fields:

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

## Profile Screen (`app/(app)/profile.tsx`)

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
        Alert.alert('Permission Denied', 'Enable camera access to take a photo.')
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
      Alert.alert('File Too Large', 'Maximum image size is 2MB.')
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
      Alert.alert('Info', 'Update your name or pick a new photo first.')
      return
    }
    setSaving(true)
    try {
      const updated = await profileService.updateProfile(name, picked)
      setUser(updated)
      setPicked(null)
      Alert.alert('Success', 'Profile updated successfully.')
    } catch (err) {
      Alert.alert('Error', getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteAvatar() {
    Alert.alert('Delete Avatar?', 'Your profile photo will be removed from the server.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setSaving(true)
          try {
            const updated = await profileService.deleteAvatar()
            setUser(updated)
            setPicked(null)
          } catch (err) {
            Alert.alert('Error', getApiErrorMessage(err))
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
            <Text style={styles.outlineText}>Gallery</Text>
          </Pressable>
          <Pressable
            style={styles.outlineBtn}
            disabled={saving}
            onPress={() => pickFrom('camera')}
          >
            <Text style={styles.outlineText}>Camera</Text>
          </Pressable>
        </View>
        {!!user?.avatar_url && (
          <Pressable disabled={saving} onPress={handleDeleteAvatar}>
            <Text style={styles.dangerLink}>Delete Avatar</Text>
          </Pressable>
        )}
      </View>

      <Text style={styles.label}>Name</Text>
      <TextInput style={styles.input} value={name} onChangeText={setName} />

      <Pressable
        style={[styles.primaryBtn, saving && styles.disabled]}
        disabled={saving}
        onPress={handleSave}
      >
        <Text style={styles.primaryText}>
          {saving ? 'Saving...' : 'Save Profile'}
        </Text>
      </Pressable>

      <Pressable style={styles.logoutBtn} disabled={saving} onPress={logout}>
        <Text style={styles.logoutText}>Log Out</Text>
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

## Official Documentation

- [Expo ImagePicker Documentation](https://docs.expo.dev/versions/latest/sdk/imagepicker/)
- [React Native `Image` Component](https://reactnative.dev/docs/image)

## Challenges

### Challenge 1: Validate Allowed Image MIME Types

Update `pickFrom` to allow only `image/jpeg`, `image/png`, and `image/webp` before setting `picked`.

<details>
<summary>Show solution</summary>

```ts
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp']
const mimeType = asset.mimeType || 'image/jpeg'
if (!ALLOWED.includes(mimeType)) {
  Alert.alert('Unsupported Format', 'Please select a JPEG, PNG, or WebP image.')
  return
}
```

</details>

### Challenge 2: Add a Cancel New Photo Button

When a user picks a new photo (`picked !== null`) but changes their mind before saving, show a `Cancel New Photo` button that restores the existing server avatar preview.

<details>
<summary>Show solution</summary>

```tsx
{picked && (
  <Pressable onPress={() => setPicked(null)}>
    <Text style={{ color: '#475569', fontWeight: '600' }}>Cancel New Photo</Text>
  </Pressable>
)}
```

</details>

## Summary

- `expo-image-picker` supports square cropping (`aspect: [1, 1]`) and quality compression (`quality: 0.8`) prior to upload.
- React Native's `FormData.append('avatar', { uri, name, type })` uploads multipart files directly to Go's `PUT /api/v1/profile`.
- `DELETE /api/v1/profile/avatar` removes the avatar file on the server and updates `AuthContext`.

Next: [Implementing Todo CRUD API: Debounced Search, Filters, Pagination, and Pull-to-Refresh](/en/blog/react-native-dasar-06-crud-todo-api).
