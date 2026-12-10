---
title: "Unit & Component Testing (Vitest + Vue Test Utils), Teleport/Transition, dan Optimasi Build Produksi"
---

# Unit & Component Testing (Vitest + Vue Test Utils), Teleport/Transition, dan Optimasi Build Produksi

Sebelum menghubungkan Vue 3 ke backend Go REST API, mari lengkapi fondasi engineering kita dengan 3 topik penting di proyek produksi: **automated testing pakai Vitest + Vue Test Utils**, komponen built-in **`<Teleport>` & `<Transition>`**, serta **optimasi bundle produksi Vite**.

## 1. Menguji Komponen Vue 3 dengan Vitest & `@vue/test-utils`

Jika kamu membuat proyek lewat `npm create vue@latest` dan memilih Vitest, `@vue/test-utils` sudah siap pakai. Jika belum, install:

```bash
npm install -D vitest @vue/test-utils jsdom @pinia/testing
```

Contoh menguji komponen `TodoItemCard.vue` dari bagian 04 (`src/components/__tests__/TodoItemCard.spec.ts`):

```ts
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import TodoItemCard from '../TodoItemCard.vue'

describe('TodoItemCard', () => {
  const sampleTodo = {
    id: 'todo-1',
    title: 'Menulis unit test Vue 3',
    completed: false,
  }

  it('merender judul todo dan status checkbox dengan benar', () => {
    const wrapper = mount(TodoItemCard, {
      props: { todo: sampleTodo },
    })

    expect(wrapper.text()).toContain('Menulis unit test Vue 3')
    const checkbox = wrapper.find('input[type="checkbox"]').element as HTMLInputElement
    expect(checkbox.checked).toBe(false)
  })

  it('memancarkan event toggle saat checkbox diklik dan remove saat tombol Hapus diklik', async () => {
    const wrapper = mount(TodoItemCard, {
      props: { todo: sampleTodo },
    })

    await wrapper.find('input[type="checkbox"]').trigger('change')
    expect(wrapper.emitted('toggle')).toEqual([['todo-1']])

    await wrapper.find('button').trigger('click')
    expect(wrapper.emitted('remove')).toEqual([['todo-1']])
  })
})
```

### Menguji Pinia Store Secara Terisolasi

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useNotificationStore } from '@/stores/useNotificationStore'

describe('useNotificationStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('menambah dan menghapus toast', () => {
    const store = useNotificationStore()
    store.push('Berhasil!', 'success', 10000)

    expect(store.hasToasts).toBe(true)
    expect(store.toasts).toHaveLength(1)

    store.dismiss(store.toasts[0].id)
    expect(store.hasToasts).toBe(false)
  })
})
```

Jalankan seluruh test:

```bash
npm run test:unit
```

## 2. Built-in Components Keren: `<Teleport>` dan `<Transition>`

### A. `<Teleport to="body">` untuk Modal & Toast Anti-Terpotong `overflow: hidden`

Sering kali modal yang dirender di dalam card ber-`overflow: hidden` atau `z-index` rendah menjadi terpotong. **`<Teleport to="body">`** memindahkan hasil render DOM-nya langsung ke akhir `<body>`, sementara state dan event Vue tetap terhubung ke komponen asalnya!

```vue
<script setup lang="ts">
defineProps<{ open: boolean; title: string }>()
const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="modal-backdrop" @click.self="emit('close')">
        <div class="modal-panel" role="dialog" aria-modal="true">
          <header class="modal-header">
            <h3>{{ title }}</h3>
            <button type="button" aria-label="Tutup" @click="emit('close')">X</button>
          </header>
          <div class="modal-body">
            <slot />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.18s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
```

Perhatikan modifier **`@click.self`**: modal hanya tertutup jika user mengklik area backdrop gelap di luar `.modal-panel`, bukan saat mengklik isi modal!

## 3. Optimasi Performa & Build Produksi Vite

- **Lazy Route & Async Component**: gunakan `() => import('@/views/...')` pada route dan `defineAsyncComponent(() => import('./HeavyChart.vue'))` untuk komponen berat (chart/editor) agar initial load secepat mungkin.
- **`shallowRef` untuk dataset besar read-only**: saat menyimpan array 10.000 baris log yang hanya diganti seluruhnya (tidak dimutasi per field), `shallowRef` melewati pembuatan Proxy mendalam sehingga hemat memori.
- **Type-check + Production Build**: jalankan `npm run build` (yang memanggil `vue-tsc --noEmit` + `vite build`) di CI/CD sebelum deploy!

## Referensi Dokumentasi Resmi

- [Vue 3 Testing Guide (Vitest & Vue Test Utils)](https://vuejs.org/guide/scaling-up/testing.html)
- [Built-in `<Teleport>` & `<Transition>`](https://vuejs.org/guide/built-ins/teleport.html)
- [Vue 3 Performance Best Practices](https://vuejs.org/guide/best-practices/performance.html)

## Challenge

### Challenge 1: Kenapa `@click.self` Penting pada Backdrop Modal?

Apa yang terjadi jika kamu menulis `@click="emit('close')"` tanpa `.self` pada `<div class="modal-backdrop">`?

<details>
<summary>Lihat solusi</summary>

Karena event `click` merambat naik (*event bubbling*) dari elemen anak di dalam `.modal-panel` ke `.modal-backdrop`, mengklik tombol atau mengetik di dalam input modal akan ikut memicu `emit('close')` dan menutup modal secara tidak sengaja! Modifier **`.self`** memastikan handler hanya berjalan apabila `event.target === event.currentTarget` (tepat mengklik backdrop-nya saja).

</details>

### Challenge 2: Kenapa `beforeEach(() => setActivePinia(createPinia()))` Wajib di Unit Test Store?

Apa risiko jika kamu tidak memanggil `setActivePinia(createPinia())` sebelum setiap test case di Vitest?

<details>
<summary>Lihat solusi</summary>

Tanpa instance Pinia baru per test, state dari test case pertama akan **bocor (shared state pollution)** ke test case kedua, membuat hasil unit test flaky dan bergantung pada urutan eksekusi!

</details>

## Ringkasan

- Gunakan **Vitest + `@vue/test-utils`** untuk menguji perilaku komponen (props, DOM, emitted events) dan Pinia store secara terisolasi.
- Gunakan **`<Teleport to="body">`** + **`<Transition>`** + **`@click.self`** untuk modal dan toast yang bersih.
- Pastikan pipeline build selalu menjalankan `vue-tsc` dan `vite build`, serta manfaatkan lazy routes untuk bundle ramping.

Lanjut ke [Integrasi API Go: Axios Client, `withCredentials` HttpOnly Cookie, dan Auto Refresh Interceptor](/blog/vue-dasar-09-integrasi-api-go-axios-cookie).
