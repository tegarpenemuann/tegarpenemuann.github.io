---
title: "Update Profile & CRUD Image Avatar dengan FormData, Live Preview, dan Upload Progress"
---

# Update Profile & CRUD Image Avatar dengan `FormData`, Live Preview, dan Upload Progress

Salah satu fitur wajib di aplikasi produksi adalah halaman **Profil dengan Upload Gambar Avatar** lengkap dengan validasi tipe/ukuran file di client, **live preview instan sebelum diunggah**, progress bar upload real-time, serta tombol hapus avatar.

## 1. Service Multipart Upload & Delete Avatar (`src/services/profileService.ts`)

Perhatikan bahwa saat mengirim `FormData` dengan Axios, **jangan set header `Content-Type: multipart/form-data` secara manual** agar browser menyertakan `boundary` yang valid!

```ts
// src/services/profileService.ts
import { api } from './api'
import type { UserProfile } from './authService'

export const profileService = {
  async updateProfile(
    payload: { name: string; avatar?: File | null },
    onProgress?: (percent: number) => void
  ): Promise<UserProfile> {
    const formData = new FormData()
    formData.append('name', payload.name)
    if (payload.avatar) {
      formData.append('avatar', payload.avatar)
    }

    const { data } = await api.put<{ data: UserProfile }>('/profile', formData, {
      onUploadProgress(event) {
        if (event.total && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100))
        }
      },
    })

    return data.data
  },

  async deleteAvatar(): Promise<UserProfile> {
    const { data } = await api.delete<{ data: UserProfile }>('/profile/avatar')
    return data.data
  },
}
```

## 2. Halaman Profil Lengkap dengan Live Preview & Anti Memory Leak (`src/views/ProfileView.vue`)

Saat menampilkan preview file lokal memakai `URL.createObjectURL(file)`, browser mengalokasikan memori blob. Selalu panggil **`URL.revokeObjectURL()`** setiap kali user memilih file baru dan di **`onUnmounted()`**!

```vue
<script setup lang="ts">
import { ref, computed, onUnmounted, useTemplateRef } from 'vue'
import { useAuthStore } from '@/stores/useAuthStore'
import { useNotificationStore } from '@/stores/useNotificationStore'
import { profileService } from '@/services/profileService'
import { getApiErrorMessage } from '@/services/errorHelper'

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_SIZE_BYTES = 2 * 1024 * 1024 // 2 MB

const auth = useAuthStore()
const toast = useNotificationStore()

const name = ref(auth.user?.name ?? '')
const selectedFile = ref<File | null>(null)
const previewUrl = ref<string | null>(null)
const uploadPercent = ref(0)
const isSaving = ref(false)
const fileError = ref('')

const fileInput = useTemplateRef<HTMLInputElement>('avatar-input')

const displayedAvatar = computed(() => previewUrl.value || auth.user?.avatar_url || '')

function clearPreview() {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = null
  }
}

function onFileChange(event: Event) {
  fileError.value = ''
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) return

  if (!ALLOWED_TYPES.includes(file.type)) {
    fileError.value = 'Format gambar harus JPG, PNG, atau WebP.'
    target.value = ''
    return
  }

  if (file.size > MAX_SIZE_BYTES) {
    fileError.value = 'Ukuran gambar maksimal 2 MB.'
    target.value = ''
    return
  }

  clearPreview()
  selectedFile.value = file
  previewUrl.value = URL.createObjectURL(file)
}

async function handleSave() {
  isSaving.value = true
  uploadPercent.value = 0
  try {
    const updated = await profileService.updateProfile(
      { name: name.value, avatar: selectedFile.value },
      (pct) => { uploadPercent.value = pct }
    )
    // Sinkronkan profil terbaru langsung ke Pinia store (navbar ikut update otomatis!)
    auth.user = updated
    selectedFile.value = null
    clearPreview()
    if (fileInput.value) fileInput.value.value = ''
    toast.push('Profil berhasil diperbarui!', 'success')
  } catch (err) {
    toast.push(getApiErrorMessage(err, 'Gagal memperbarui profil'), 'error')
  } finally {
    isSaving.value = false
  }
}

async function handleRemoveAvatar() {
  isSaving.value = true
  try {
    auth.user = await profileService.deleteAvatar()
    clearPreview()
    selectedFile.value = null
    toast.push('Avatar berhasil dihapus.', 'info')
  } catch (err) {
    toast.push(getApiErrorMessage(err, 'Gagal menghapus avatar'), 'error')
  } finally {
    isSaving.value = false
  }
}

onUnmounted(() => {
  clearPreview()
})
</script>

<template>
  <section class="profile-page">
    <h1>Pengaturan Profil</h1>

    <div class="avatar-box">
      <img v-if="displayedAvatar" :src="displayedAvatar" alt="Avatar pengguna" class="avatar-img" />
      <div v-else class="avatar-fallback">{{ auth.user?.name?.slice(0, 2).toUpperCase() }}</div>

      <div class="avatar-actions">
        <input
          ref="avatar-input"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          @change="onFileChange"
        />
        <button
          v-if="auth.user?.avatar_url"
          type="button"
          :disabled="isSaving"
          @click="handleRemoveAvatar"
        >
          Hapus Avatar
        </button>
      </div>
      <p v-if="fileError" role="alert" class="error-text">{{ fileError }}</p>
    </div>

    <form class="profile-form" @submit.prevent="handleSave">
      <label>
        Nama Lengkap
        <input v-model.trim="name" type="text" required minlength="2" />
      </label>

      <progress v-if="isSaving && uploadPercent > 0" :value="uploadPercent" max="100">
        {{ uploadPercent }}%
      </progress>

      <button type="submit" :disabled="isSaving">
        {{ isSaving ? `Mengunggah (${uploadPercent}%)...` : 'Simpan Perubahan' }}
      </button>
    </form>
  </section>
</template>
```

## Referensi Dokumentasi Resmi

- [MDN: `FormData` & `URL.createObjectURL()`](https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static)
- [Axios `onUploadProgress` & Multipart Requests](https://axios-http.com/docs/multipart)

## Challenge

### Challenge 1: Kenapa Kita Mengosongkan `fileInput.value.value = ''` Setelah Upload Berhasil?

Apa masalah kecil UX jika `<input type="file">` tidak di-reset setelah upload selesai, lalu user mencoba memilih file dengan nama yang sama lagi?

<details>
<summary>Lihat solusi</summary>

Browser **tidak memicu event `@change`** jika user memilih kembali path file yang nilainya sama persis dengan `input.value` sebelumnya! Mengatur `fileInput.value.value = ''` memastikan pemilihan file yang sama berikutnya tetap memicu `@change` dan menampilkan preview baru.

</details>

### Challenge 2: Kenapa Validasi File di Client Tidak Cukup Tanpa Validasi di Backend Go?

Walaupun kita sudah membatasi `accept="image/png"` dan `MAX_SIZE_BYTES = 2MB` di Vue, kenapa backend Go tetap wajib memeriksa magic bytes (`http.DetectContentType`) dan ukuran file?

<details>
<summary>Lihat solusi</summary>

Validasi di frontend hanya untuk **UX cepat** dan sangat mudah dilewati lewat `curl`, Postman, atau DevTools. Backend Go wajib memvalidasi ukuran body (`http.MaxBytesReader`) dan membaca **magic bytes** file asli untuk mencegah penyerang mengunggah file berbahaya yang ekstensinya diganti menjadi `.png`.

</details>

## Ringkasan

- Gunakan `FormData` + `onUploadProgress` Axios (tanpa menulis header `Content-Type` manual) untuk upload multipart yang mulus.
- Selalu pasangkan `URL.createObjectURL()` dengan **`URL.revokeObjectURL()`** di `onUnmounted` agar tidak terjadi memory leak.
- Perbarui `auth.user` di Pinia segera setelah respon sukses agar avatar di seluruh aplikasi (termasuk navbar) langsung berubah secara reaktif.

Lanjut ke [Studi Kasus Fullstack: CRUD Todo Terproteksi, Filter/Pagination, Optimistic Toggle, & Toast UX](/blog/vue-dasar-12-crud-todo-fullstack-ux).
