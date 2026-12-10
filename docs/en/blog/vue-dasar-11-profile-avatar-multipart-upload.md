---
title: "Profile Update & Avatar Image CRUD with FormData, Live Preview, and Upload Progress"
---

# Profile Update & Avatar Image CRUD with `FormData`, Live Preview, and Upload Progress

A signature feature of production apps is a **Profile Page with Avatar Image Uploads** complete with client-side MIME/size validation, **instant live preview before uploading**, real-time upload progress bars, and avatar deletion.

## 1. Multipart Upload & Delete Service (`src/services/profileService.ts`)

When sending `FormData` via Axios, **never set `Content-Type: multipart/form-data` manually** so the browser attaches the required multipart `boundary` automatically!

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

## 2. Profile Page with Live Preview & Memory-Leak Cleanup (`src/views/ProfileView.vue`)

Whenever you generate a local blob preview via `URL.createObjectURL(file)`, always release it with **`URL.revokeObjectURL()`** before replacing it and inside **`onUnmounted()`**!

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
    fileError.value = 'Image must be JPG, PNG, or WebP.'
    target.value = ''
    return
  }

  if (file.size > MAX_SIZE_BYTES) {
    fileError.value = 'Maximum image size is 2 MB.'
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
    // Sync updated profile directly into Pinia (navbar updates reactively!)
    auth.user = updated
    selectedFile.value = null
    clearPreview()
    if (fileInput.value) fileInput.value.value = ''
    toast.push('Profile updated successfully!', 'success')
  } catch (err) {
    toast.push(getApiErrorMessage(err, 'Failed to update profile'), 'error')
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
    toast.push('Avatar removed.', 'info')
  } catch (err) {
    toast.push(getApiErrorMessage(err, 'Failed to remove avatar'), 'error')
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
    <h1>Profile Settings</h1>

    <div class="avatar-box">
      <img v-if="displayedAvatar" :src="displayedAvatar" alt="User avatar" class="avatar-img" />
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
          Remove Avatar
        </button>
      </div>
      <p v-if="fileError" role="alert" class="error-text">{{ fileError }}</p>
    </div>

    <form class="profile-form" @submit.prevent="handleSave">
      <label>
        Full Name
        <input v-model.trim="name" type="text" required minlength="2" />
      </label>

      <progress v-if="isSaving && uploadPercent > 0" :value="uploadPercent" max="100">
        {{ uploadPercent }}%
      </progress>

      <button type="submit" :disabled="isSaving">
        {{ isSaving ? `Uploading (${uploadPercent}%)...` : 'Save Changes' }}
      </button>
    </form>
  </section>
</template>
```

## Official Documentation References

- [MDN: `FormData` & `URL.createObjectURL()`](https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static)
- [Axios `onUploadProgress` & Multipart Requests](https://axios-http.com/docs/multipart)

## Challenges

### Challenge 1: Why Reset `fileInput.value.value = ''` After a Successful Upload?

What subtle UX glitch happens if `<input type="file">` is not cleared and the user later picks a file with the exact same filename?

<details>
<summary>Show solution</summary>

Browsers **do not fire the `@change` event** if the newly chosen file path matches the previous `input.value`! Resetting `fileInput.value.value = ''` ensures selecting the same file again still triggers `@change` and renders the preview properly.

</details>

### Challenge 2: Why Must the Go Backend Still Validate Uploaded Files Even When Vue Validates Them?

Even though Vue enforces `accept="image/png"` and `MAX_SIZE_BYTES = 2MB`, why must the Go server still verify file size and magic bytes (`http.DetectContentType`)?

<details>
<summary>Show solution</summary>

Frontend validation is strictly a **UX convenience** and is trivially bypassed via `curl`, Postman, or DevTools. The Go backend must enforce body limits (`http.MaxBytesReader`) and inspect **magic bytes** to block attackers from uploading malicious files renamed with a `.png` extension.

</details>

## Summary

- Use `FormData` + Axios `onUploadProgress` (without manually setting `Content-Type`) for reliable multipart uploads.
- Always pair `URL.createObjectURL()` with **`URL.revokeObjectURL()`** inside `onUnmounted()` to prevent blob memory leaks.
- Update `auth.user` in Pinia immediately after a successful upload so avatars across the whole app update reactively.

Next: [Fullstack Case Study: Protected Todo CRUD, Filter/Pagination, Optimistic Toggle, & Toast UX](/en/blog/vue-dasar-12-crud-todo-fullstack-ux).
