---
title: "Lifecycle Hooks, Template Refs (useTemplateRef), and Reusable Composables (use*)"
---

# Lifecycle Hooks, Template Refs (`useTemplateRef`), and Reusable Composables (`use*`)

One of the biggest reasons developers love Vue 3 is **Composables** (`use*`). Instead of duplicating debounce timers, keyboard listeners, or loading/error state across 10 components, you encapsulate reactive state + lifecycle hooks into clean, reusable functions!

## 1. Essential Lifecycle Hooks in `<script setup>`

| Hook | When It Runs | Real-World Use Case |
|---|---|---|
| `onMounted` | After the component's initial DOM is mounted | Focus an `<input>`, trigger initial fetches, init charts/maps |
| `onUpdated` | After DOM patches from a reactive state change | Measure updated element dimensions (never mutate state here!) |
| `onUnmounted` | Right before the component is removed from DOM | **REQUIRED** cleanup for `setInterval`, `window` listeners, WebSockets, and `URL.revokeObjectURL`! |

> **Critical rule**: register all lifecycle hooks (`onMounted`, `onUnmounted`, etc.) **synchronously** at the top level of `<script setup>` (or synchronously inside a composable), **never** after an `await`!

## 2. Direct DOM Access with `useTemplateRef()` (Vue 3.5+)

When you need native DOM methods like `.focus()` or `.scrollIntoView()`, use **`useTemplateRef()`** with the exact HTML element type:

```vue
<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'

// 'search-input' matches ref="search-input" in the template
const inputEl = useTemplateRef<HTMLInputElement>('search-input')

onMounted(() => {
  inputEl.value?.focus()
})
</script>

<template>
  <input ref="search-input" type="search" placeholder="Auto-focused on mount..." />
</template>
```

### When Do You Need `nextTick()`?
Vue batches DOM updates asynchronously for speed. If you push a new message into `messages.value` and immediately need to scroll the chat box to the new bottom, wait one DOM flush with **`await nextTick()`** first!

## 3. Building Reusable Composables (`src/composables/`)

A **Composable** is a `use*` TypeScript function leveraging Vue's Composition API to share stateful logic cleanly.

### Composable 1: `useDebounce.ts` (Prevent Search Request Spam!)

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

Usage inside any search page takes just 2 lines:

```ts
const searchInput = ref('')
const debouncedSearch = useDebounce(searchInput, 400)

watch(debouncedSearch, (keyword) => {
  fetchTodos({ q: keyword })
})
```

### Composable 2: `useWindowKeydown.ts` (Automatic Unmount Cleanup!)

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

Any modal calling `useWindowKeydown('Escape', closeModal)` automatically cleans up its listener on unmount with zero memory leaks!

### Composable 3: `useAsyncAction.ts` (Consistent Loading & Error State)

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
      error.value = err instanceof Error ? err.message : 'An unexpected error occurred'
      return undefined
    } finally {
      isLoading.value = false
    }
  }

  return { isLoading, error, execute }
}
```

## Official Documentation References

- [Lifecycle Hooks](https://vuejs.org/guide/essentials/lifecycle.html)
- [Template Refs (`useTemplateRef`)](https://vuejs.org/guide/essentials/template-refs.html)
- [Composables Guide](https://vuejs.org/guide/reusability/composables.html)

## Challenges

### Challenge 1: Build `useOnlineStatus()` to Track Browser Network Connectivity

Write a composable `useOnlineStatus()` returning `isOnline: Ref<boolean>` initialized from `navigator.onLine`, listening to `window` `online`/`offline` events, and removing both listeners in `onUnmounted`.

<details>
<summary>Show solution</summary>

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

### Challenge 2: Why Does Calling `onMounted()` After `await fetch(...)` Fail?

What happens if you run `await loadConfig()` and then call `onMounted(...)` below it inside `<script setup>`?

<details>
<summary>Show solution</summary>

Vue attaches lifecycle hooks synchronously to the currently active component instance during `setup`. Once execution suspends at `await`, the active instance context is cleared when the microtask resumes (triggering `onMounted is called when there is no active component instance`). Always register all lifecycle hooks **before** any `await`.

</details>

## Summary

- Use `onMounted` for DOM setup and always release timers, listeners, and blob URLs in **`onUnmounted`**.
- Use **`useTemplateRef()`** + `nextTick()` for type-safe DOM manipulation.
- Extract repeating stateful logic into **Composables (`use*`)** to keep components lean and testable.

Next: [Vue Router 4: Dynamic Routes, Nested Layouts, Lazy Loading, and Navigation Guards](/en/blog/vue-dasar-06-vue-router-navigation-guards).
