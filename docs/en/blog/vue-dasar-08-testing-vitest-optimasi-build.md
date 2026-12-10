---
title: "Unit & Component Testing (Vitest + Vue Test Utils), Teleport/Transition, and Production Build Optimization"
---

# Unit & Component Testing (Vitest + Vue Test Utils), Teleport/Transition, and Production Build Optimization

Before connecting Vue 3 to our Go REST API, let us round out our frontend engineering toolkit with 3 production essentials: **automated testing via Vitest + Vue Test Utils**, built-in **`<Teleport>` & `<Transition>`**, and **Vite production build optimization**.

## 1. Testing Vue 3 Components with Vitest & `@vue/test-utils`

If you scaffolded with `npm create vue@latest` and enabled Vitest, `@vue/test-utils` is ready out of the box. Otherwise install:

```bash
npm install -D vitest @vue/test-utils jsdom @pinia/testing
```

Testing `TodoItemCard.vue` from part 04 (`src/components/__tests__/TodoItemCard.spec.ts`):

```ts
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import TodoItemCard from '../TodoItemCard.vue'

describe('TodoItemCard', () => {
  const sampleTodo = {
    id: 'todo-1',
    title: 'Write Vue 3 unit tests',
    completed: false,
  }

  it('renders todo title and checkbox state accurately', () => {
    const wrapper = mount(TodoItemCard, {
      props: { todo: sampleTodo },
    })

    expect(wrapper.text()).toContain('Write Vue 3 unit tests')
    const checkbox = wrapper.find('input[type="checkbox"]').element as HTMLInputElement
    expect(checkbox.checked).toBe(false)
  })

  it('emits toggle on checkbox change and remove on Delete click', async () => {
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

### Testing Pinia Stores in Isolation

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useNotificationStore } from '@/stores/useNotificationStore'

describe('useNotificationStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('pushes and dismisses toast messages', () => {
    const store = useNotificationStore()
    store.push('Success!', 'success', 10000)

    expect(store.hasToasts).toBe(true)
    expect(store.toasts).toHaveLength(1)

    store.dismiss(store.toasts[0].id)
    expect(store.hasToasts).toBe(false)
  })
})
```

Run your unit test suite:

```bash
npm run test:unit
```

## 2. Built-In Superpowers: `<Teleport>` and `<Transition>`

### A. `<Teleport to="body">` for Clipping-Free Modals & Toasts

Modals rendered inside cards with `overflow: hidden` or nested `z-index` contexts often get clipped. **`<Teleport to="body">`** moves the rendered DOM straight to `<body>` while keeping Vue props, slots, and events seamlessly wired to the parent component!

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
            <button type="button" aria-label="Close" @click="emit('close')">X</button>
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

Notice **`@click.self`**: the modal closes only when clicking the dark backdrop outside `.modal-panel`, never when clicking inside the dialog!

## 3. Performance & Vite Production Build Checklist

- **Lazy Routes & Async Components**: use `() => import('@/views/...')` in Vue Router and `defineAsyncComponent(() => import('./HeavyChart.vue'))` for heavy widgets to shrink initial JS payloads.
- **`shallowRef` for huge read-only datasets**: when replacing a 10,000-row log array wholesale without mutating nested properties, `shallowRef` skips deep Proxy overhead.
- **Type-check + Production Build**: run `npm run build` (`vue-tsc --noEmit` + `vite build`) in CI/CD before every deployment!

## Official Documentation References

- [Vue 3 Testing Guide (Vitest & Vue Test Utils)](https://vuejs.org/guide/scaling-up/testing.html)
- [Built-in `<Teleport>` & `<Transition>`](https://vuejs.org/guide/built-ins/teleport.html)
- [Vue 3 Performance Best Practices](https://vuejs.org/guide/best-practices/performance.html)

## Challenges

### Challenge 1: Why Is `@click.self` Essential on Modal Backdrops?

What happens if you attach `@click="emit('close')"` without `.self` on `<div class="modal-backdrop">`?

<details>
<summary>Show solution</summary>

Because click events bubble upward from child elements inside `.modal-panel` to `.modal-backdrop`, clicking any button or typing inside the modal would accidentally trigger `emit('close')`! The **`.self`** modifier fires only when `event.target === event.currentTarget` (the backdrop itself).

</details>

### Challenge 2: Why Must Every Pinia Unit Test Run `setActivePinia(createPinia())` in `beforeEach`?

What bug appears if you omit `setActivePinia(createPinia())` between unit tests?

<details>
<summary>Show solution</summary>

Without a fresh Pinia instance per test, mutations from test #1 leak into test #2 (**shared state pollution**), causing flaky order-dependent failures!

</details>

## Summary

- Test Vue components (props, rendered DOM, emitted events) and Pinia stores cleanly with **Vitest + `@vue/test-utils`**.
- Pair **`<Teleport to="body">`** + **`<Transition>`** + **`@click.self`** for reliable modals and toast overlays.
- Always run `vue-tsc` + `vite build` with lazy routes for fast production bundles.

Next: [Go API Integration: Axios Client, `withCredentials` HttpOnly Cookies, and Auto Refresh Interceptor](/en/blog/vue-dasar-09-integrasi-api-go-axios-cookie).
