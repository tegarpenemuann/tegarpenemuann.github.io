---
title: "Profile Update and Avatar Image CRUD with FormData in ReactTS"
---

# Profile Update and Avatar Image CRUD with FormData in ReactTS

In this part we connect **Profile Update and Avatar Image CRUD** to our Go backend's `PUT /api/v1/profile` (`multipart/form-data`) and `DELETE /api/v1/profile/avatar` endpoints. We handle client-side file validation, leak-free local previews with `URL.createObjectURL`, and immediate `AuthContext` updates.

## Profile Service (`src/services/profileService.ts`)

When submitting `FormData` via Axios, let the browser/Axios generate the `Content-Type: multipart/form-data; boundary=...` header automatically:

```ts
import { apiClient } from '../lib/apiClient'
import type { ApiEnvelope, User } from '../types/api'

export const profileService = {
  async updateProfile(name: string, avatarFile?: File | null): Promise<User> {
    const formData = new FormData()
    if (name.trim()) {
      formData.append('name', name.trim())
    }
    if (avatarFile) {
      formData.append('avatar', avatarFile)
    }

    const res = await apiClient.put<ApiEnvelope<User>>('/api/v1/profile', formData)
    return res.data.data!
  },

  async deleteAvatar(): Promise<User> {
    const res = await apiClient.delete<ApiEnvelope<User>>('/api/v1/profile/avatar')
    return res.data.data!
  }
}
```

## Profile Page with Preview and Avatar Deletion (`src/pages/ProfilePage.tsx`)

Validate MIME type (`image/jpeg`, `image/png`, `image/webp`) and maximum file size (`2MB`) before uploading, and always release temporary blob URLs via `URL.revokeObjectURL` inside the `useEffect` cleanup:

```tsx
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import { API_BASE_URL, getApiErrorMessage } from '../lib/apiClient'
import { profileService } from '../services/profileService'

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_SIZE_BYTES = 2 * 1024 * 1024

export function ProfilePage() {
  const { user, setUser, logout } = useAuth()

  const [name, setName] = useState(user?.name ?? '')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null)
      return
    }
    const objectUrl = URL.createObjectURL(selectedFile)
    setPreviewUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [selectedFile])

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setError(null)
    const file = e.target.files?.[0]
    if (!file) return

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError('Image must be JPEG, PNG, or WebP.')
      e.target.value = ''
      return
    }
    if (file.size > MAX_SIZE_BYTES) {
      setError('Maximum file size is 2MB.')
      e.target.value = ''
      return
    }

    setSelectedFile(file)
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setMessage(null)
    setSaving(true)

    try {
      const updated = await profileService.updateProfile(name, selectedFile)
      setUser(updated)
      setSelectedFile(null)
      setMessage('Profile updated successfully.')
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update profile'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteAvatar() {
    if (!user?.avatar_url) return
    setError(null)
    setMessage(null)
    setSaving(true)

    try {
      const updated = await profileService.deleteAvatar()
      setUser(updated)
      setSelectedFile(null)
      setMessage('Avatar removed.')
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to delete avatar'))
    } finally {
      setSaving(false)
    }
  }

  const currentAvatarSrc =
    previewUrl || (user?.avatar_url ? `${API_BASE_URL}${user.avatar_url}` : '')

  return (
    <main>
      <h1>My Profile</h1>

      <div>
        {currentAvatarSrc ? (
          <img
            src={currentAvatarSrc}
            alt={user?.name || 'Avatar'}
            width={120}
            height={120}
            style={{ borderRadius: '50%', objectFit: 'cover' }}
          />
        ) : (
          <div
            style={{
              width: 120,
              height: 120,
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              background: '#e2e8f0'
            }}
          >
            {user?.name.slice(0, 2).toUpperCase()}
          </div>
        )}
      </div>

      {message && <p>{message}</p>}
      {error && <p role="alert">{error}</p>}

      <form onSubmit={handleSubmit}>
        <div>
          <label htmlFor="avatar">Change Avatar</label>
          <input
            id="avatar"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
          />
        </div>

        <div>
          <label htmlFor="name">Name</label>
          <input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <button type="submit" disabled={saving}>
          {saving ? 'Saving...' : 'Save Profile'}
        </button>

        {user?.avatar_url && (
          <button type="button" disabled={saving} onClick={handleDeleteAvatar}>
            Delete Avatar
          </button>
        )}
      </form>

      <hr />
      <button type="button" onClick={logout}>
        Log Out
      </button>
    </main>
  )
}
```

## Official Documentation

- [MDN: Using `FormData`](https://developer.mozilla.org/en-US/docs/Web/API/FormData)
- [MDN: `URL.createObjectURL()`](https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static)

## Challenges

### Challenge 1: Clear the File Input After a Successful Upload

Use `useRef<HTMLInputElement>(null)` to reset `<input type="file" />` automatically once an avatar upload succeeds.

<details>
<summary>Show solution</summary>

```tsx
const fileInputRef = useRef<HTMLInputElement>(null)

// After profileService.updateProfile(...) resolves:
setSelectedFile(null)
if (fileInputRef.current) {
  fileInputRef.current.value = ''
}
```

Attach `ref={fileInputRef}` to the `<input type="file" />` element.

</details>

### Challenge 2: Add Upload Progress Tracking

Use Axios's `onUploadProgress` callback to report upload progress (0% to 100%) while uploading the avatar file.

<details>
<summary>Show solution</summary>

In `profileService.updateProfile`:

```ts
async updateProfile(
  name: string,
  avatarFile?: File | null,
  onProgress?: (percent: number) => void
): Promise<User> {
  const formData = new FormData()
  if (name.trim()) formData.append('name', name.trim())
  if (avatarFile) formData.append('avatar', avatarFile)

  const res = await apiClient.put<ApiEnvelope<User>>('/api/v1/profile', formData, {
    onUploadProgress: (evt) => {
      if (evt.total && onProgress) {
        onProgress(Math.round((evt.loaded * 100) / evt.total))
      }
    }
  })
  return res.data.data!
}
```

</details>

## Summary

- `FormData` sends both `name` and the `avatar` file in a single request to `PUT /api/v1/profile`.
- Client-side file type and size checks provide instant feedback before uploading.
- Always revoke blob URLs with `URL.revokeObjectURL` inside `useEffect` cleanup.

Next: [Fullstack Todo CRUD Integration: Search, Filter, Pagination, and Error Handling](/en/blog/reactts-dasar-12-crud-todo-fullstack).
