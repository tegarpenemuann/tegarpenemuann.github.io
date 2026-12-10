---
title: "Deep Dive into Reactivity: ref, reactive, computed, watch, and watchEffect"
---

# Deep Dive into Reactivity: `ref`, `reactive`, `computed`, `watch`, and `watchEffect`

At the heart of Vue 3 is its **fine-grained reactivity system**. Once you know exactly when to use `ref`, `reactive`, cached `computed`, and `watch` vs `watchEffect`, 80% of subtle Vue bugs vanish!

## 1. `ref()` vs `reactive()`: Which Should You Default To?

| Aspect | `ref()` (Primary Recommendation!) | `reactive()` |
|---|---|---|
| Supported value types | **Any type** (primitives, objects, arrays) | Only objects, arrays, `Map`, `Set` (no primitives!) |
| Access in `<script setup>` | Uses `.value` (`count.value++`) | Direct property access (`state.count++`) |
| Access in `<template>` | **Auto-unwrapped** (<code v-pre>{{ count }}</code>) | Direct (<code v-pre>{{ state.count }}</code>) |
| Replacing whole object | **Safe!** (`user.value = newUser`) | **Breaks reactivity!** (`state = newObj` detaches proxy) |
| Destructuring | Stays reactive when passed as `Ref` | **Loses reactivity** unless wrapped in `toRefs()` |

> **Official Vue 3 guidance**: use **`ref()`** as your default for nearly all state (including objects and arrays) because whole-value replacement stays reactive and `.value` makes reactive variables obvious when reading code!

```vue
<script setup lang="ts">
import { ref, reactive, toRefs } from 'vue'

interface User {
  id: number
  name: string
}

// Primary recommendation: ref<T>()
const currentUser = ref<User | null>(null)
const items = ref<string[]>(['Learn Vue', 'Learn Pinia'])

function setUser() {
  // Replacing the entire object remains 100% reactive!
  currentUser.value = { id: 1, name: 'Alya Putri' }
}

// When using reactive(), wrap in toRefs() before destructuring
const filterState = reactive({
  keyword: '',
  onlyActive: true,
})
const { keyword, onlyActive } = toRefs(filterState)
</script>
```

## 2. Derived State with `computed()` (Automatically Cached!)

Never duplicate derived values into manual `ref` variables (like `completedCount`) and try to keep them synced across 5 handlers. Use **`computed()`**:

- Vue automatically tracks reactive dependencies read inside the callback.
- Results are **cached** and recomputed only when a tracked dependency actually changes!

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
  { id: 2, title: 'Master Proxy Reactivity', done: false },
  { id: 3, title: 'Integrate Go REST API', done: false },
])

const search = ref('')

// Recomputes ONLY when todos or search changes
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
    <p>Progress: {{ progressPercent }}% ({{ filteredTodos.length }} shown)</p>
  </div>
</template>
```

> **Golden rule of `computed()`**: keep getters **pure** with zero side effects (never perform HTTP calls, DOM mutations, or write to other refs inside `computed`!). Use `watch` for side effects.

## 3. Side Effects with `watch()` vs `watchEffect()`

Reach for watchers when state changes must trigger **external side effects** such as API calls, `localStorage` persistence, or aborting stale requests (`AbortController`).

### A. `watch()`: Explicit Sources + `(newVal, oldVal)`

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

    // Automatically abort previous in-flight request when user keeps typing! (Vue 3.5+)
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

- **Watching a single object property**: use a getter `watch(() => filter.page, (newPage) => { ... })`.
- **Watching multiple sources**: `watch([page, status], ([newPage, newStatus]) => { ... })`.

### B. `watchEffect()`: Automatic Dependency Tracking & Immediate Execution

`watchEffect` runs immediately once and automatically tracks every reactive `.value` read synchronously inside it:

```ts
import { ref, watchEffect } from 'vue'

const page = ref(1)
const status = ref<'all' | 'done'>('all')

watchEffect(() => {
  // Automatically re-runs whenever page.value OR status.value changes!
  console.log(`Sync URL: ?page=${page.value}&status=${status.value}`)
})
```

## Official Documentation References

- [Reactivity Fundamentals (`ref` & `reactive`)](https://vuejs.org/guide/essentials/reactivity-fundamentals.html)
- [Computed Properties](https://vuejs.org/guide/essentials/computed.html)
- [Watchers (`watch`, `watchEffect`, & `onWatcherCleanup`)](https://vuejs.org/guide/essentials/watchers.html)

## Challenges

### Challenge 1: Fix Broken Reactivity After Destructuring `reactive()`

In the snippet below, clicking a button never updates `count` on screen. Fix it while keeping destructuring:

```vue
<script setup lang="ts">
import { reactive } from 'vue'

const state = reactive({ count: 0 })
const { count } = state
</script>
```

<details>
<summary>Show solution</summary>

Wrap `state` in **`toRefs(state)`** so `count` stays a `Ref<number>` linked back to the reactive proxy:

```vue
<script setup lang="ts">
import { reactive, toRefs } from 'vue'

const state = reactive({ count: 0 })
const { count } = toRefs(state)
</script>
```

</details>

### Challenge 2: Choosing Between `computed()` and `watch()`

You want to display `fullName` combined from `firstName` and `lastName`, and send an analytics event to your server whenever `fullName` changes. Which uses `computed` and which uses `watch`?

<details>
<summary>Show solution</summary>

- Computing `fullName` belongs in **`computed(() => `${firstName.value} ${lastName.value}`)`** because it is pure cached derived state.
- Sending the analytics HTTP call belongs in **`watch(fullName, (val) => sendAnalytics(val))`** because it is an asynchronous side effect.

</details>

## Summary

- Prefer **`ref()`** by default for all state; use `toRefs()` if destructuring a `reactive()` object.
- Use **`computed()`** for all derived state so calculations stay cached and pure.
- Use **`watch()`** (with `onWatcherCleanup` + `AbortController`) or **`watchEffect()`** strictly for side effects.

Next: [Template Directives (`v-if`, `v-show`, `v-for`), Event Modifiers, and Form Binding (`v-model`)](/en/blog/vue-dasar-03-template-directives-form-vmodel).
