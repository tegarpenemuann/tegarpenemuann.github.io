---
title: "Reactivity Mendalam: ref, reactive, computed, watch, dan watchEffect"
---

# Reactivity Mendalam: `ref`, `reactive`, `computed`, `watch`, dan `watchEffect`

Jantung dari Vue 3 adalah **sistem reaktivitasnya**. Jika kamu paham persis kapan memakai `ref`, kapan memakai `reactive`, kenapa `computed` jauh lebih efisien dari method biasa, serta perbedaan `watch` vs `watchEffect`, maka 80% bug aneh di aplikasi Vue tidak akan pernah menimpamu!

## 1. `ref()` vs `reactive()`: Mana yang Sebaiknya Dipakai?

| Aspek | `ref()` (Rekomendasi Utama!) | `reactive()` |
|---|---|---|
| Tipe data didukung | **Semua tipe** (primitif `string`/`number`/`boolean`, object, array) | Hanya object, array, `Map`, `Set` (bukan primitif!) |
| Akses di `<script setup>` | Wajib pakai `.value` (`count.value++`) | Langsung tanpa `.value` (`state.count++`) |
| Akses di `<template>` | **Auto-unwrapped** (cukup tulis <code v-pre>{{ count }}</code>) | Langsung (<code v-pre>{{ state.count }}</code>) |
| Reassign seluruh object | **Aman!** (`user.value = newUser`) | **Memutus reaktivitas!** (`state = newObj` tidak reaktif) |
| Destructuring | Tetap reaktif bila dilempar sebagai `Ref` | **Kehilangan reaktivitas** kecuali dibungkus `toRefs()` |

> **Best practice resmi dokumentasi Vue 3**: jadikan **`ref()`** sebagai pilihan default untuk hampir semua state (termasuk object dan array) karena aman di-reassign dan jelas terlihat variabel mana yang reaktif berkat `.value`!

```vue
<script setup lang="ts">
import { ref, reactive, toRefs } from 'vue'

interface User {
  id: number
  name: string
}

// Rekomendasi utama: ref<T>()
const currentUser = ref<User | null>(null)
const items = ref<string[]>(['Belajar Vue', 'Belajar Pinia'])

function setUser() {
  // Aman mengganti seluruh object!
  currentUser.value = { id: 1, name: 'Alya Putri' }
}

// Jika memakai reactive(), gunakan toRefs() bila ingin destructure
const filterState = reactive({
  keyword: '',
  onlyActive: true,
})
const { keyword, onlyActive } = toRefs(filterState)
</script>
```

## 2. Derived State dengan `computed()` (Cached Otomatis!)

Jangan pernah menyimpan data turunan secara manual di `ref` terpisah (misal `completedCount`) lalu sibuk menyinkronkannya di 5 fungsi berbeda. Gunakan **`computed()`**:

- Vue otomatis melacak dependensi di dalam callback `computed`.
- Hasilnya **di-cache** dan hanya dihitung ulang ketika dependensinya benar-benar berubah!

```vue
<script setup lang="ts">
import { ref, computed } from 'vue'

interface Todo {
  id: number
  title: string
  done: boolean
}

const todos = ref<Todo[]>([
  { id: 1, title: 'Setup Vite + Vue 3', done: true },
  { id: 2, title: 'Pahami Reactivity Proxy', done: false },
  { id: 3, title: 'Integrasi Go REST API', done: false },
])

const search = ref('')

// Otomatis terhitung ulang HANYA jika todos atau search berubah
const filteredTodos = computed(() => {
  const q = search.value.trim().toLowerCase()
  return todos.value.filter((t) => t.title.toLowerCase().includes(q))
})

const progressPercent = computed(() => {
  if (todos.value.length === 0) return 0
  const doneCount = todos.value.filter((t) => t.done).length
  return Math.round((doneCount / todos.value.length) * 100)
})
</script>

<template>
  <div>
    <p>Progres: {{ progressPercent }}% ({{ filteredTodos.length }} tampil)</p>
  </div>
</template>
```

> **Aturan emas `computed()`**: getter `computed` harus **murni (pure)** tanpa side effects (jangan melakukan HTTP request, mengubah DOM, atau memutasi `ref` lain di dalam `computed`!). Untuk side effects, gunakan `watch`.

## 3. Side Effects dengan `watch()` vs `watchEffect()`

Gunakan watcher ketika perubahan state harus memicu **aksi eksternal** seperti fetch API, menyimpan ke `localStorage`, atau membatalkan request sebelumnya (`AbortController`).

### A. `watch()`: Eksplisit & Memberikan `(newVal, oldVal)`

```ts
import { ref, watch, onWatcherCleanup } from 'vue'

const query = ref('')
const results = ref<string[]>([])

watch(
  query,
  async (newQuery, oldQuery) => {
    if (!newQuery.trim()) {
      results.value = []
      return
    }

    // Batalkan request lama otomatis saat user mengetik huruf baru! (Vue 3.5+)
    const controller = new AbortController()
    onWatcherCleanup(() => controller.abort())

    const res = await fetch(`/api/search?q=${encodeURIComponent(newQuery)}`, {
      signal: controller.signal,
    })
    results.value = await res.json()
  },
  { immediate: false }
)
```

- **Memantau properti di dalam object**: bungkus dengan fungsi getter `watch(() => filter.page, (newPage) => { ... })`.
- **Memantau banyak source sekaligus**: `watch([page, status], ([newPage, newStatus]) => { ... })`.

### B. `watchEffect()`: Otomatis Melacak Dependensi & Langsung Jalan 1x

`watchEffect` langsung dieksekusi sekali saat inisialisasi dan otomatis melacak setiap `.value` yang dibaca secara sinkron di dalamnya:

```ts
import { ref, watchEffect } from 'vue'

const page = ref(1)
const status = ref<'all' | 'done'>('all')

watchEffect(() => {
  // Otomatis terpanggil ulang setiap kali page.value ATAU status.value berubah!
  console.log(`Sinkronisasi URL: ?page=${page.value}&status=${status.value}`)
})
```

## Referensi Dokumentasi Resmi

- [Reactivity Fundamentals (`ref` & `reactive`)](https://vuejs.org/guide/essentials/reactivity-fundamentals.html)
- [Computed Properties](https://vuejs.org/guide/essentials/computed.html)
- [Watchers (`watch`, `watchEffect`, & `onWatcherCleanup`)](https://vuejs.org/guide/essentials/watchers.html)

## Challenge

### Challenge 1: Perbaiki Bug Destructuring `reactive()` yang Tidak Reaktif

Pada kode berikut, ketika tombol diklik, angka `count` di layar tidak berubah. Perbaiki tanpa menghilangkan destructuring:

```vue
<script setup lang="ts">
import { reactive } from 'vue'

const state = reactive({ count: 0 })
const { count } = state
</script>
```

<details>
<summary>Lihat solusi</summary>

Bungkus `state` dengan **`toRefs(state)`** agar `count` tetap berupa `Ref<number>` yang terhubung ke proxy `state`:

```vue
<script setup lang="ts">
import { reactive, toRefs } from 'vue'

const state = reactive({ count: 0 })
const { count } = toRefs(state)
</script>
```

</details>

### Challenge 2: Kapan Harus Memilih `computed()` vs `watch()`?

Kamu ingin menampilkan `fullName` dari gabungan `firstName` dan `lastName`, lalu mengirim log analytics ke server setiap kali `fullName` berubah. Mana yang memakai `computed` dan mana yang memakai `watch`?

<details>
<summary>Lihat solusi</summary>

- Menghitung `fullName` memakai **`computed(() => `${firstName.value} ${lastName.value}`)`** karena itu adalah *derived state* murni yang bisa di-cache.
- Mengirim request analytics ke server memakai **`watch(fullName, (val) => sendAnalytics(val))`** karena itu adalah *side effect* asinkron.

</details>

## Ringkasan

- Gunakan **`ref()`** sebagai default untuk semua state; pakai `toRefs()` jika harus destructure object `reactive()`.
- Gunakan **`computed()`** untuk seluruh data turunan agar otomatis di-cache dan bebas duplikasi state.
- Gunakan **`watch()`** (dengan `onWatcherCleanup` + `AbortController`) atau **`watchEffect()`** khusus untuk side effects.

Lanjut ke [Template Directives (`v-if`, `v-show`, `v-for`), Event Modifiers, dan Form Binding (`v-model`)](/blog/vue-dasar-03-template-directives-form-vmodel).
