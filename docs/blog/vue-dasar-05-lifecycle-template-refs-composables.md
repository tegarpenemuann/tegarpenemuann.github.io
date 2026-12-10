---
title: "Lifecycle Hooks, Template Refs (useTemplateRef), dan Reusable Composables (use*)"
---

# Lifecycle Hooks, Template Refs (`useTemplateRef`), dan Reusable Composables (`use*`)

Salah satu alasan terbesar developer menyukai Vue 3 adalah **Composables** (`use*`). Alih-alih menyalin kode debounce, event listener, atau fetch data ke 10 komponen berbeda, kamu bisa membungkus state reaktif + lifecycle hooks menjadi fungsi reusable yang sangat bersih!

## 1. Memahami Lifecycle Hooks Penting di `<script setup>`

| Hook | Kapan Dipanggil? | Contoh Penggunaan Nyata |
|---|---|---|
| `onMounted` | Setelah DOM komponen pertama kali terpasang di halaman | Fokus ke `<input>`, fetch data awal, inisialisasi chart/map |
| `onUpdated` | Setelah DOM diperbarui akibat perubahan state | Mengukur tinggi elemen baru (jarang dipakai; hindari ubah state di sini!) |
| `onUnmounted` | Saat komponen dilepas dari DOM | **WAJIB** untuk membersihkan `setInterval`, `window.addEventListener`, WebSocket, dan `URL.revokeObjectURL`! |

> **Penting**: semua lifecycle hooks (`onMounted`, `onUnmounted`, dll.) **wajib dipanggil secara sinkron** di top-level `<script setup>` atau di dalam composable yang dipanggil secara sinkron, **bukan** setelah `await`!

## 2. Mengakses Elemen DOM Secara Langsung dengan `useTemplateRef()` (Vue 3.5+)

Saat kamu perlu memanggil method native DOM seperti `.focus()` atau `.scrollIntoView()`, gunakan **`useTemplateRef()`** dengan tipe elemen HTML yang tepat:

```vue
<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'

// Nama 'search-input' harus cocok dengan atribut ref="search-input" di template
const inputEl = useTemplateRef<HTMLInputElement>('search-input')

onMounted(() => {
  inputEl.value?.focus()
})
</script>

<template>
  <input ref="search-input" type="search" placeholder="Otomatis fokus saat dibuka..." />
</template>
```

### Kapan Memakai `nextTick()`?
Vue menggabungkan (batch) update DOM secara asinkron demi performa. Jika kamu baru saja menambah item ke `messages.value.push(...)` lalu ingin langsung scroll container chat ke paling bawah, tunggu 1 tick dengan **`await nextTick()`** agar DOM baru sudah benar-benar ter-render!

## 3. Membangun Reusable Composables (`src/composables/`)

**Composable** adalah fungsi JavaScript/TypeScript berawalan `use` yang memanfaatkan Composition API Vue untuk mengenkapsulasi logika ber-state.

### Composable 1: `useDebounce.ts` (Anti Spam Request Pencarian!)

```ts
// src/composables/useDebounce.ts
import { ref, watch, onWatcherCleanup, type Ref } from 'vue'

export function useDebounce<T>(source: Ref<T>, delayMs = 350): Ref<T> {
  const debounced = ref(source.value) as Ref<T>

  watch(source, (newValue) => {
    const timer = setTimeout(() => {
      debounced.value = newValue
    }, delayMs)

    onWatcherCleanup(() => clearTimeout(timer))
  })

  return debounced
}
```

Pemakaiannya di komponen pencarian hanya 2 baris:

```ts
const searchInput = ref('')
const debouncedSearch = useDebounce(searchInput, 400)

watch(debouncedSearch, (keyword) => {
  fetchTodos({ q: keyword })
})
```

### Composable 2: `useWindowKeydown.ts` (Otomatis Cleanup Saat Unmount!)

```ts
// src/composables/useWindowKeydown.ts
import { onMounted, onUnmounted } from 'vue'

export function useWindowKeydown(key: string, handler: (e: KeyboardEvent) => void) {
  function listener(e: KeyboardEvent) {
    if (e.key === key) handler(e)
  }

  onMounted(() => window.addEventListener('keydown', listener))
  onUnmounted(() => window.removeEventListener('keydown', listener))
}
```

Lihat betapa aman dan rapinya: siapa pun yang memanggil `useWindowKeydown('Escape', closeModal)` di komponen Modal otomatis mendapatkan cleanup `removeEventListener` tanpa risiko memory leak!

### Composable 3: `useAsyncAction.ts` (Loading + Error State Konsisten)

```ts
// src/composables/useAsyncAction.ts
import { ref } from 'vue'

export function useAsyncAction<Args extends unknown[], Result>(
  fn: (...args: Args) => Promise<Result>
) {
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  async function execute(...args: Args): Promise<Result | undefined> {
    isLoading.value = true
    error.value = null
    try {
      return await fn(...args)
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Terjadi kesalahan'
      return undefined
    } finally {
      isLoading.value = false
    }
  }

  return { isLoading, error, execute }
}
```

## Referensi Dokumentasi Resmi

- [Lifecycle Hooks](https://vuejs.org/guide/essentials/lifecycle.html)
- [Template Refs (`useTemplateRef`)](https://vuejs.org/guide/essentials/template-refs.html)
- [Composables Guide](https://vuejs.org/guide/reusability/composables.html)

## Challenge

### Challenge 1: Buat Composable `useOnlineStatus()` untuk Mendeteksi Koneksi Internet

Buat composable `useOnlineStatus()` yang mengembalikan `isOnline: Ref<boolean>` berdasarkan `navigator.onLine`, mendengarkan event `online` dan `offline` di `window`, dan membersihkan kedua listener di `onUnmounted`.

<details>
<summary>Lihat solusi</summary>

```ts
import { ref, onMounted, onUnmounted } from 'vue'

export function useOnlineStatus() {
  const isOnline = ref(navigator.onLine)
  const setOnline = () => { isOnline.value = true }
  const setOffline = () => { isOnline.value = false }

  onMounted(() => {
    window.addEventListener('online', setOnline)
    window.addEventListener('offline', setOffline)
  })

  onUnmounted(() => {
    window.removeEventListener('online', setOnline)
    window.removeEventListener('offline', setOffline)
  })

  return { isOnline }
}
```

</details>

### Challenge 2: Kenapa Memanggil `onMounted()` Setelah `await fetch(...)` Tidak Bekerja?

Apa yang terjadi jika kamu menulis `await loadConfig()` lalu baru memanggil `onMounted(...)` di bawahnya di dalam `<script setup>`?

<details>
<summary>Lihat solusi</summary>

Vue mengaitkan lifecycle hooks ke *active component instance* secara sinkron saat `setup` dijalankan. Setelah kata kunci `await`, konteks eksekusi berpindah ke microtask sehingga instance aktif hilang (Vue mencetak warning `onMounted is called when there is no active component instance`). Selalu daftarkan seluruh hooks (`onMounted`, `onUnmounted`) **sebelum** ekspresi `await` apa pun.

</details>

## Ringkasan

- Gunakan `onMounted` untuk inisialisasi DOM dan selalu bersihkan timer/listener/object URL di **`onUnmounted`**.
- Gunakan **`useTemplateRef()`** + `nextTick()` untuk interaksi DOM yang type-safe.
- Bungkus pola berulang (debounce, async loading/error, keyboard shortcuts) menjadi **Composables (`use*`)** agar komponen tetap tipis dan fokus pada UI.

Lanjut ke [Vue Router 4: Dynamic Routes, Nested Layouts, Lazy Loading, dan Navigation Guards](/blog/vue-dasar-06-vue-router-navigation-guards).
