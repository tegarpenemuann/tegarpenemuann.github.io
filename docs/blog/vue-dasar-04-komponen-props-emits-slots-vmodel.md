---
title: "Arsitektur Komponen: Typed defineProps, defineEmits, defineModel, dan Slots"
---

# Arsitektur Komponen: Typed `defineProps`, `defineEmits`, `defineModel`, dan Slots

Kekuatan utama aplikasi Vue yang mudah dirawat adalah memecah UI menjadi **komponen kecil, ter-ketik ketat (strictly typed), dan dapat disusun ulang**. Di bagian ini kita menguasai komunikasi antar komponen secara modern di Vue 3.5+: **Reactive Props Destructure**, **`defineEmits`**, **`defineModel()`**, **Named & Scoped Slots**, serta **`provide` / `inject`**.

## 1. Typed `defineProps` & Reactive Props Destructure (Vue 3.5+)

Kirim data dari parent ke child secara satu arah (one-way data flow). Dengan Vue 3.5+, kamu bisa langsung men-destructure `defineProps` **beserta nilai default-nya** sambil tetap menjaga reaktivitas penuh!

```vue
<!-- src/components/TodoItemCard.vue -->
<script setup lang="ts">
export interface TodoItem {
  id: string
  title: string
  completed: boolean
}

interface Props {
  todo: TodoItem
  compact?: boolean
}

// Reactive Props Destructure + default value langsung!
const { todo, compact = false } = defineProps<Props>()

// Typed Emits: parent mendapat autocomplete & type checking penuh!
const emit = defineEmits<{
  toggle: [id: string]
  remove: [id: string]
}>()
</script>

<template>
  <article :class="['todo-card', { 'is-compact': compact }]">
    <label>
      <input
        type="checkbox"
        :checked="todo.completed"
        @change="emit('toggle', todo.id)"
      />
      <span :class="{ done: todo.completed }">{{ todo.title }}</span>
    </label>
    <button type="button" @click="emit('remove', todo.id)">Hapus</button>
  </article>
</template>
```

> **Catatan**: jika proyekmu masih memakai Vue 3.3-3.4, gunakan `withDefaults(defineProps<Props>(), { compact: false })` tanpa destructure.

## 2. Two-Way Component Binding Super Bersih dengan `defineModel()` (Vue 3.4+)

Dulu, membuat komponen custom `<BaseInput v-model="email" />` mewajibkan deklarasi `modelValue` prop + `update:modelValue` emit yang panjang. Sekarang cukup **1 baris dengan `defineModel()`**!

```vue
<!-- src/components/BaseInput.vue -->
<script setup lang="ts">
const model = defineModel<string>({ default: '' })

defineProps<{
  label: string
  type?: string
  placeholder?: string
  error?: string
}>()
</script>

<template>
  <div class="field">
    <label class="label">{{ label }}</label>
    <input
      v-model="model"
      :type="type ?? 'text'"
      :placeholder="placeholder"
      :aria-invalid="Boolean(error)"
    />
    <p v-if="error" class="error-text">{{ error }}</p>
  </div>
</template>
```

Cara pakainya di parent langsung semudah input HTML native:

```vue
<BaseInput v-model="email" label="Email" type="email" placeholder="nama@email.com" />
```

## 3. Komposisi Fleksibel dengan Slots (Default, Named, & Scoped Slots)

Gunakan **Slots** saat komponen wrapper (seperti `BaseModal`, `BaseCard`, atau `DataTable`) perlu menerima konten HTML/komponen bebas dari parent:

```vue
<!-- src/components/BaseCard.vue -->
<script setup lang="ts">
defineProps<{ loading?: boolean }>()
</script>

<template>
  <section class="card">
    <header v-if="$slots.header" class="card-header">
      <slot name="header" />
    </header>

    <div class="card-body">
      <!-- Scoped slot: child mengirim state { loading } ke template parent -->
      <slot :loading="loading" />
    </div>

    <footer v-if="$slots.footer" class="card-footer">
      <slot name="footer" />
    </footer>
  </section>
</template>
```

Pemakaian di parent dengan shorthand `#header` dan `#footer`:

```vue
<template>
  <BaseCard :loading="isSaving">
    <template #header>
      <h2>Pengaturan Profil</h2>
    </template>

    <template #default="{ loading }">
      <p v-if="loading">Menyimpan perubahan...</p>
      <p v-else>Lengkapi biodata akun kamu di sini.</p>
    </template>

    <template #footer>
      <button type="submit">Simpan</button>
    </template>
  </BaseCard>
</template>
```

## 4. Menghindari Prop Drilling dengan Typed `provide` / `inject`

Jika komponen `App.vue` perlu membagikan helper (seperti sistem Toast atau Theme) ke komponen cucu 4 level di bawahnya, gunakan `InjectionKey<T>` agar `provide` / `inject` tetap 100% type-safe:

```ts
// src/keys/toastKey.ts
import type { InjectionKey } from 'vue'

export interface ToastApi {
  show: (message: string, type?: 'success' | 'error') => void
}

export const ToastKey: InjectionKey<ToastApi> = Symbol('ToastApi')
```

Di `App.vue`: `provide(ToastKey, { show })`.
Di komponen anak mana pun: `const toast = inject(ToastKey)`.

## Referensi Dokumentasi Resmi

- [Props & Reactive Props Destructure](https://vuejs.org/guide/components/props.html)
- [Component Events (`defineEmits`)](https://vuejs.org/guide/components/events.html)
- [Component `v-model` (`defineModel`)](https://vuejs.org/guide/components/v-model.html)
- [Slots & Provide / Inject](https://vuejs.org/guide/components/slots.html)

## Challenge

### Challenge 1: Buat Komponen `SearchBox.vue` Memakai `defineModel()` dan Emit `clear`

Buat komponen `SearchBox.vue` dengan `const query = defineModel<string>({ default: '' })` dan tombol `X` yang hanya tampil ketika `query.length > 0`, mengosongkan `query`, lalu memancarkan event `clear`.

<details>
<summary>Lihat solusi</summary>

```vue
<script setup lang="ts">
const query = defineModel<string>({ default: '' })
const emit = defineEmits<{ clear: [] }>()

function onClear() {
  query.value = ''
  emit('clear')
}
</script>

<template>
  <div class="search-box">
    <input v-model="query" type="search" placeholder="Cari tugas..." />
    <button v-if="query.length > 0" type="button" @click="onClear">X</button>
  </div>
</template>
```

</details>

### Challenge 2: Kenapa Komponen Anak Dilarang Memutasi Prop Langsung (`todo.completed = true`)?

Apa dampak buruk memutasi prop langsung di dalam child component, dan bagaimana pola yang benar?

<details>
<summary>Lihat solusi</summary>

Memutasi prop langsung melanggar prinsip **one-way data flow**: sumber kebenaran (*single source of truth*) menjadi kabur, debugging state sulit dilacak, dan perubahan bisa tertimpa saat parent re-render. Pola yang benar adalah **emit event ke parent** (`emit('toggle', todo.id)`) atau memakai **`defineModel()`** yang secara resmi berkomunikasi lewat event `update:*`.

</details>

## Ringkasan

- Gunakan type-based `defineProps<Props>()` + `defineEmits<{ ... }>()` untuk kontrak komponen yang ketat dan otomatis dicek TypeScript.
- Gunakan **`defineModel()`** untuk membangun komponen input kustom yang mendukung `v-model` dalam 1 baris.
- Manfaatkan **Slots** (`#header`, `#footer`, scoped slots) untuk komposisi UI dan typed **`provide` / `inject`** untuk menghindari prop drilling.

Lanjut ke [Lifecycle Hooks, Template Refs (`useTemplateRef`), dan Reusable Composables (`use*`)](/blog/vue-dasar-05-lifecycle-template-refs-composables).
