---
title: "Pengenalan Vue 3, Arsitektur Reaktivitas, Setup Vite + TypeScript, dan Single File Component (SFC)"
---

# Pengenalan Vue 3, Arsitektur Reaktivitas, Setup Vite + TypeScript, dan Single File Component (SFC)

**Vue 3** adalah framework JavaScript progresif yang sangat cepat, terstruktur, dan nyaman dipakai untuk membangun aplikasi web skala kecil hingga enterprise. Dengan **Composition API (`<script setup lang="ts">`)**, **Vite**, **Pinia**, dan **Vue Router 4**, pengalaman coding Vue 3 terasa ringkas, type-safe penuh, dan minim boilerplate.

Dalam seri **12 bagian** ini, kita akan belajar Vue 3 + TypeScript dari nol sampai membangun aplikasi fullstack terhubung ke [Go Clean Architecture REST API](/blog/golang-clean-api-01-setup-clean-arch) menggunakan autentikasi **HttpOnly Cookie** yang aman, CRUD Todo, hingga Upload Avatar!

## 1. Kenapa Vue 3 + Composition API (`<script setup>`)?

- **Single File Component (SFC `.vue`)**: menyatukan logika (`<script setup>`), markup (`<template>`), dan styling terisolasi (`<style scoped>`) dalam satu file rapi.
- **Reaktivitas berbasis ES Proxy**: Vue melacak tepat properti state mana yang dipakai di template dan hanya memperbarui bagian DOM yang benar-benar berubah.
- **TypeScript kelas satu**: `defineProps<Props>()`, `defineEmits`, `defineModel()`, dan composables bekerja mulus dengan pemeriksaan tipe statis.
- **Ekosistem resmi yang seragam**: Routing (`vue-router`), State Management (`pinia`), Build Tool (`vite`), dan Testing (`vitest`) semuanya dikelola langsung oleh tim inti Vue!

## 2. Setup Proyek Vue 3 + TypeScript dengan `create-vue`

Pastikan Node.js 20+ sudah terpasang, lalu jalankan scaffold resmi Vue:

```bash
npm create vue@latest vue3-todo-app
```

Saat wizard interaktif muncul, pilih konfigurasi rekomendasi berikut:
- TypeScript: **Yes**
- JSX Support: **No**
- Vue Router: **Yes**
- Pinia: **Yes**
- Vitest (Unit Testing): **Yes**
- ESLint & Prettier: **Yes**

Masuk ke folder proyek, install dependencies, dan jalankan dev server:

```bash
cd vue3-todo-app
npm install
npm run dev
```

Aplikasi berjalan di `http://localhost:5173` dengan Hot Module Replacement (HMR) instan dari Vite.

### Struktur Folder Standar Proyek Vue 3

```text
vue3-todo-app/
├── src/
│   ├── assets/          # CSS global & gambar statis
│   ├── components/      # Komponen UI reusable (Button, Modal, Card)
│   ├── composables/     # Reusable stateful logic (useDebounce, useToast)
│   ├── router/          # Konfigurasi Vue Router & navigation guards
│   ├── services/        # HTTP client (Axios + API endpoints)
│   ├── stores/          # Pinia stores (useAuthStore, useTodoStore)
│   ├── views/           # Halaman per route (LoginView, TodoView, ProfileView)
│   ├── App.vue          # Root component
│   └── main.ts          # Entry point mounting aplikasi
├── index.html
└── vite.config.ts
```

## 3. Membedah Anatomi Single File Component (`.vue`)

Setiap file `.vue` terdiri dari 3 blok opsional:

```vue
<script setup lang="ts">
import { ref } from 'vue'

// State reaktif dengan TypeScript inference otomatis (Ref<number>)
const count = ref(0)
const appName = 'Vue 3 Task Manager'

function increment() {
  count.value++
}
</script>

<template>
  <section class="card">
    <h1>{{ appName }}</h1>
    <p>Total klik: <strong>{{ count }}</strong></p>

    <!-- v-on:click bisa disingkat menjadi @click -->
    <button type="button" :disabled="count >= 10" @click="increment">
      Tambah (+1)
    </button>
  </section>
</template>

<style scoped>
/* CSS ini otomatis di-scope hanya ke komponen ini (tidak bocor ke luar!) */
.card {
  max-width: 420px;
  padding: 1.5rem;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
}
button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
```

Perhatikan 3 sintaks dasar yang akan kamu pakai setiap hari:
1. **Text Interpolation (<code v-pre>{{ ekspresi }}</code>)**: menampilkan nilai JavaScript ke DOM (otomatis HTML-escaped agar aman dari XSS!).
2. **Attribute Binding (`v-bind:disabled` -> shorthand `:disabled`)**: mengikat atribut HTML ke variabel/ekspresi JS.
3. **Event Binding (`v-on:click` -> shorthand `@click`)**: menghubungkan event DOM ke fungsi handler.

## 4. Bagaimana `src/main.ts` Me-mount Aplikasi Vue?

```ts
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './assets/main.css'

const app = createApp(App)

app.use(createPinia())
app.use(router)
app.mount('#app')
```

## Referensi Dokumentasi Resmi

- [Vue 3 Official Guide: Introduction](https://vuejs.org/guide/introduction.html)
- [Quick Start (`create-vue`)](https://vuejs.org/guide/quick-start.html)
- [Single-File Components (SFC) & `<script setup>`](https://vuejs.org/api/sfc-script-setup.html)

## Challenge

### Challenge 1: Buat Komponen Counter dengan Tombol Tambah, Kurang, dan Reset

Buat SFC `CounterCard.vue` dengan `const count = ref(0)` yang memiliki tombol `-` (nonaktif saat `count === 0`), tombol `+`, dan tombol `Reset` yang mengembalikan `count` ke `0`.

<details>
<summary>Lihat solusi</summary>

```vue
<script setup lang="ts">
import { ref } from 'vue'

const count = ref(0)
</script>

<template>
  <div class="counter">
    <p>Nilai: {{ count }}</p>
    <button type="button" :disabled="count === 0" @click="count--">-</button>
    <button type="button" @click="count++">+</button>
    <button type="button" @click="count = 0">Reset</button>
  </div>
</template>
```

</details>

### Challenge 2: Kenapa `<script setup>` Tidak Perlu Menulis `return { count, increment }`?

Pada Composition API lama (`setup()`), semua variabel harus di-return manual agar terbaca di `<template>`. Bagaimana `<script setup>` menyederhanakannya?

<details>
<summary>Lihat solusi</summary>

`<script setup>` adalah compile-time syntactic sugar: compiler SFC Vue otomatis mengekspos semua deklarasi top-level (`const`, `let`, `function`, `import` komponen) langsung ke `<template>` dengan overhead runtime lebih kecil dan performa TypeScript inference jauh lebih baik.

</details>

## Ringkasan

- Vue 3 + `<script setup lang="ts">` menyatukan logika, template, dan CSS scoped dalam file `.vue` yang bersih dan type-safe.
- Gunakan `npm create vue@latest` untuk setup standar Vite + TypeScript + Vue Router + Pinia + Vitest.
- Kuasai tiga dasar template: <code v-pre>{{ }}</code> untuk teks, `:attr` untuk binding atribut, dan `@event` untuk event handling.

Lanjut ke [Reactivity Mendalam: `ref`, `reactive`, `computed`, `watch`, dan `watchEffect`](/blog/vue-dasar-02-reactivity-ref-reactive-computed).
