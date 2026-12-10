---
title: "Template Directives (v-if, v-show, v-for), Event Modifiers, dan Form Binding (v-model)"
---

# Template Directives (`v-if`, `v-show`, `v-for`), Event Modifiers, dan Form Binding (`v-model`)

Template Vue 3 terasa seperti HTML standar yang diberi kekuatan ekstra lewat **Directives** (`v-*`). Di bagian ini kita menguasai rendering kondisional, daftar elemen yang efisien, dynamic class/style, event modifiers, hingga form two-way binding **`v-model`**.

## 1. Conditional Rendering: `v-if` vs `v-show`

- **`v-if` / `v-else-if` / `v-else`**: benar-benar **menghapus atau memasang** elemen dari DOM (termasuk menjalankan `onMounted` / `onUnmounted` komponen anak!). Cocok untuk kondisi yang jarang berubah (misal state loading vs data, atau panel khusus admin).
- **`v-show`**: elemen **selalu ada di DOM**, hanya mengubah CSS `display: none`. Cocok untuk elemen yang sangat sering dibuka-tutup (misal tab atau dropdown ringan).

```vue
<template>
  <p v-if="isLoading">Memuat data...</p>
  <p v-else-if="errorMessage" class="error">{{ errorMessage }}</p>
  <ul v-else>
    <li>Data siap ditampilkan!</li>
  </ul>

  <!-- Hanya toggle display: none, state input di dalamnya tidak hilang -->
  <div v-show="showFilterPanel">
    Panel Filter Lanjutan
  </div>
</template>
```

## 2. List Rendering (`v-for`) & Aturan Wajib `:key`

Selalu berikan `:key` berupa **ID unik stabil** (bukan index array jika item bisa ditambah, dihapus, atau diurutkan ulang!):

```vue
<script setup lang="ts">
import { ref } from 'vue'

const tasks = ref([
  { id: 't-1', title: 'Rancang skema database', priority: 'high', done: false },
  { id: 't-2', title: 'Buat komponen form', priority: 'normal', done: true },
])
</script>

<template>
  <ul>
    <li
      v-for="task in tasks"
      :key="task.id"
      :class="['task-item', { 'is-done': task.done, 'is-high': task.priority === 'high' }]"
    >
      <span>{{ task.title }}</span>
    </li>
  </ul>
</template>
```

> **Peringatan penting Vue 3**: **jangan pernah menaruh `v-if` dan `v-for` pada satu elemen yang sama!** Di Vue 3, `v-if` dievaluasi lebih dulu daripada `v-for` sehingga variabel loop belum terdefinisi. Solusinya: filter datanya memakai **`computed()`** (terbaik!) atau bungkus loop di `<template v-for="...">`.

## 3. Dynamic `:class` dan `:style`

Vue mendukung syntax object maupun array untuk `:class`:

```vue
<template>
  <!-- Object syntax: class aktif otomatis jika kondisi bernilai true -->
  <button
    :class="{ 'btn-primary': isPrimary, 'is-loading': isSubmitting }"
    :style="{ opacity: isSubmitting ? 0.6 : 1 }"
  >
    Simpan
  </button>
</template>
```

## 4. Event Modifiers & Key Modifiers

Tidak perlu lagi menulis `event.preventDefault()` atau `event.stopPropagation()` berulang-ulang di dalam handler! Vue menyediakan modifiers deklaratif:

- `@submit.prevent="onSubmit"` -> otomatis `e.preventDefault()`
- `@click.stop="selectCard"` -> otomatis `e.stopPropagation()`
- `@keyup.enter="addTask"` -> hanya jalan saat tombol `Enter` ditekan
- `@keyup.esc="closeModal"` -> hanya jalan saat tombol `Escape` ditekan

## 5. Form Binding Lengkap dengan `v-model` + Modifiers

`v-model` menyinkronkan nilai input HTML dengan `ref` secara otomatis (dua arah) untuk semua jenis kontrol form:

```vue
<script setup lang="ts">
import { ref } from 'vue'

const title = ref('')
const estimatedHours = ref(1)
const priority = ref<'low' | 'medium' | 'high'>('medium')
const isUrgent = ref(false)
const tags = ref<string[]>([])

function handleSubmit() {
  console.log({
    title: title.value,
    estimatedHours: estimatedHours.value,
    priority: priority.value,
    isUrgent: isUrgent.value,
    tags: tags.value,
  })
}
</script>

<template>
  <form @submit.prevent="handleSubmit" class="form">
    <!-- .trim otomatis membuang spasi awal/akhir -->
    <label>
      Judul Tugas
      <input v-model.trim="title" type="text" required placeholder="Contoh: Rilis v1.2" />
    </label>

    <!-- .number otomatis mengonversi string input menjadi number -->
    <label>
      Estimasi Jam
      <input v-model.number="estimatedHours" type="number" min="1" max="40" />
    </label>

    <!-- Select dropdown -->
    <label>
      Prioritas
      <select v-model="priority">
        <option value="low">Rendah</option>
        <option value="medium">Sedang</option>
        <option value="high">Tinggi</option>
      </select>
    </label>

    <!-- Checkbox boolean -->
    <label>
      <input v-model="isUrgent" type="checkbox" /> Tandai Mendesak
    </label>

    <!-- Multi checkbox otomatis masuk ke array ref<string[]> -->
    <fieldset>
      <legend>Kategori</legend>
      <label><input v-model="tags" type="checkbox" value="frontend" /> Frontend</label>
      <label><input v-model="tags" type="checkbox" value="backend" /> Backend</label>
      <label><input v-model="tags" type="checkbox" value="devops" /> DevOps</label>
    </fieldset>

    <button type="submit">Simpan Tugas</button>
  </form>
</template>
```

## Referensi Dokumentasi Resmi

- [Conditional Rendering (`v-if` vs `v-show`)](https://vuejs.org/guide/essentials/conditional.html)
- [List Rendering (`v-for` & `:key`)](https://vuejs.org/guide/essentials/list.html)
- [Event Handling & Modifiers](https://vuejs.org/guide/essentials/event-handling.html)
- [Form Input Bindings (`v-model`)](https://vuejs.org/guide/essentials/forms.html)

## Challenge

### Challenge 1: Perbaiki Kombinasi `v-for` dan `v-if` pada Elemen yang Sama

Ubah kode salah berikut agar mengikuti best practice Vue 3:

```vue
<template>
  <li v-for="todo in todos" v-if="!todo.done" :key="todo.id">
    {{ todo.title }}
  </li>
</template>
```

<details>
<summary>Lihat solusi</summary>

Buat `computed` khusus daftar aktif agar template tetap bersih dan efisien:

```vue
<script setup lang="ts">
import { computed } from 'vue'

const activeTodos = computed(() => todos.value.filter((t) => !t.done))
</script>

<template>
  <li v-for="todo in activeTodos" :key="todo.id">
    {{ todo.title }}
  </li>
</template>
```

</details>

### Challenge 2: Apa Perbedaan `v-model` Biasa dengan `v-model.lazy`?

Kapan sebaiknya kamu menambahkan modifier `.lazy` pada sebuah `<input v-model.lazy="email" />`?

<details>
<summary>Lihat solusi</summary>

Secara default `v-model` menyinkronkan data pada setiap event `input` (setiap satu huruf diketik). Dengan **`v-model.lazy`**, sinkronisasi berpindah ke event **`change`** (baru diperbarui saat user menekan `Enter` atau memindahkan fokus keluar dari input), sangat cocok untuk field yang memicu validasi berat atau format angka setelah selesai mengetik.

</details>

## Ringkasan

- Gunakan `v-if` untuk toggle struktur DOM yang jarang berubah, dan `v-show` untuk toggle cepat.
- Selalu pasangkan `:key` unik pada `v-for`, dan jangan pernah menggabungkan `v-if` + `v-for` pada elemen yang sama.
- Manfaatkan `@submit.prevent`, `@keyup.enter`, serta `v-model.trim` / `v-model.number` untuk form yang bersih dan hemat kode.

Lanjut ke [Arsitektur Komponen: Typed `defineProps`, `defineEmits`, `defineModel`, dan Slots](/blog/vue-dasar-04-komponen-props-emits-slots-vmodel).
