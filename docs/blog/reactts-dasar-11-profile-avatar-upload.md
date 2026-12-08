---
title: "Update Profile dan CRUD Gambar Avatar dengan FormData di ReactTS"
---

# Update Profile dan CRUD Gambar Avatar dengan FormData di ReactTS

Di bagian ini kita mengintegrasikan fitur **Update Profile dan CRUD Avatar Image** ke endpoint Go `PUT /api/v1/profile` (`multipart/form-data`) dan `DELETE /api/v1/profile/avatar`. Kita akan menangani validasi file di sisi client, preview gambar lokal dengan `URL.createObjectURL` tanpa memory leak, dan pembaruan otomatis state `AuthContext`.

## Profile Service (`src/services/profileService.ts`)

Saat mengirim `FormData` dengan Axios, biarkan browser/Axios menentukan header `Content-Type: multipart/form-data; boundary=...` secara otomatis (jangan set header `multipart/form-data` secara manual tanpa boundary):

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

## Halaman Profile dengan Preview dan Hapus Avatar (`src/pages/ProfilePage.tsx`)

Validasi tipe file (`image/jpeg`, `image/png`, `image/webp`) dan ukuran maksimal `2MB` sebelum diunggah, lalu selalu panggil `URL.revokeObjectURL` di cleanup `useEffect` agar browser tidak menahan memori blob gambar lama:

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
      setError('Format gambar harus JPEG, PNG, atau WebP.')
      e.target.value = ''
      return
    }
    if (file.size > MAX_SIZE_BYTES) {
      setError('Ukuran file maksimal 2MB.')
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
      setMessage('Profil berhasil diperbarui.')
    } catch (err) {
      setError(getApiErrorMessage(err, 'Gagal memperbarui profil'))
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
      setMessage('Avatar berhasil dihapus.')
    } catch (err) {
      setError(getApiErrorMessage(err, 'Gagal menghapus avatar'))
    } finally {
      setSaving(false)
    }
  }

  const currentAvatarSrc =
    previewUrl || (user?.avatar_url ? `${API_BASE_URL}${user.avatar_url}` : '')

  return (
    <main>
      <h1>Profil Saya</h1>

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
          <label htmlFor="avatar">Ganti Foto Profil</label>
          <input
            id="avatar"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
          />
        </div>

        <div>
          <label htmlFor="name">Nama</label>
          <input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <button type="submit" disabled={saving}>
          {saving ? 'Menyimpan...' : 'Simpan Profil'}
        </button>

        {user?.avatar_url && (
          <button type="button" disabled={saving} onClick={handleDeleteAvatar}>
            Hapus Avatar
          </button>
        )}
      </form>

      <hr />
      <button type="button" onClick={logout}>
        Keluar (Logout)
      </button>
    </main>
  )
}
```

## Referensi Dokumentasi Resmi

- [MDN: Menggunakan `FormData`](https://developer.mozilla.org/en-US/docs/Web/API/FormData)
- [MDN: `URL.createObjectURL()`](https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static)

## Challenge

### Challenge 1: Reset Input File Setelah Sukses Upload

Gunakan `useRef<HTMLInputElement>(null)` agar elemen `<input type="file" />` otomatis dibersihkan nilainya setelah upload avatar berhasil.

<details>
<summary>Lihat solusi</summary>

```tsx
const fileInputRef = useRef<HTMLInputElement>(null)

// Setelah profileService.updateProfile(...) berhasil:
setSelectedFile(null)
if (fileInputRef.current) {
  fileInputRef.current.value = ''
}
```

Lalu pasang `ref={fileInputRef}` pada elemen `<input type="file" />`.

</details>

### Challenge 2: Tambahkan Progress Bar Upload

Manfaatkan opsi `onUploadProgress` di Axios untuk menampilkan persentase progress upload (0% sampai 100%) saat file avatar sedang dikirim ke API Go.

<details>
<summary>Lihat solusi</summary>

Di `profileService.updateProfile`:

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

## Ringkasan

- `FormData` mengirim teks `name` dan file `avatar` sekaligus ke endpoint `PUT /api/v1/profile`.
- Validasi tipe dan ukuran file di client memberi feedback instan sebelum beban upload dikirim ke server.
- Selalu bersihkan `URL.createObjectURL` melalui `URL.revokeObjectURL` di cleanup `useEffect`.

Lanjut ke [Integrasi CRUD Todo Fullstack: Search, Filter, Pagination, dan Error Handling](/blog/reactts-dasar-12-crud-todo-fullstack).
