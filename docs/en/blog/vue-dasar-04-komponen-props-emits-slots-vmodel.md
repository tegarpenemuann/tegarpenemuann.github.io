---
title: "Component Architecture: Typed defineProps, defineEmits, defineModel, and Slots"
---

# Component Architecture: Typed `defineProps`, `defineEmits`, `defineModel`, and Slots

Maintainable Vue applications break UIs into **small, strictly typed, composable building blocks**. In this chapter we master modern Vue 3.5+ component communication: **Reactive Props Destructure**, **`defineEmits`**, **`defineModel()`**, **Named & Scoped Slots**, and typed **`provide` / `inject`**.

## 1. Typed `defineProps` & Reactive Props Destructure (Vue 3.5+)

Pass data downward via props and notify parents upward via events (one-way data flow). In Vue 3.5+, you can destructure `defineProps` directly **with default values** while keeping full reactivity!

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

// Reactive Props Destructure + inline default values!
const { todo, compact = false } = defineProps<Props>()

// Typed Emits: parent gets full autocomplete & compile-time checks!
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
    <button type="button" @click="emit('remove', todo.id)">Delete</button>
  </article>
</template>
```

> **Note**: on Vue 3.3-3.4, use `withDefaults(defineProps<Props>(), { compact: false })` instead of destructuring.

## 2. Clean Two-Way Component Binding with `defineModel()` (Vue 3.4+)

Previously, building `<BaseInput v-model="email" />` required verbose `modelValue` props and `update:modelValue` emits. Now it takes **one line with `defineModel()`**!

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

Use it in any parent just like a native input:

```vue
<BaseInput v-model="email" label="Email" type="email" placeholder="name@example.com" />
```

## 3. Flexible Composition with Slots (Default, Named, & Scoped Slots)

Use **Slots** when wrapper components (`BaseModal`, `BaseCard`, `DataTable`) accept arbitrary markup from parents:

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
      <!-- Scoped slot: child exposes { loading } state back to parent template -->
      <slot :loading="loading" />
    </div>

    <footer v-if="$slots.footer" class="card-footer">
      <slot name="footer" />
    </footer>
  </section>
</template>
```

Parent usage with `#header` and `#footer` shorthand:

```vue
<template>
  <BaseCard :loading="isSaving">
    <template #header>
      <h2>Profile Settings</h2>
    </template>

    <template #default="{ loading }">
      <p v-if="loading">Saving changes...</p>
      <p v-else>Update your account details below.</p>
    </template>

    <template #footer>
      <button type="submit">Save</button>
    </template>
  </BaseCard>
</template>
```

## 4. Avoiding Prop Drilling with Typed `provide` / `inject`

To share helpers (like a Toast API or theme) with deeply nested descendants without forwarding props through every layer, pair `provide` / `inject` with `InjectionKey<T>`:

```ts
// src/keys/toastKey.ts
import type { InjectionKey } from 'vue'

export interface ToastApi {
  show: (message: string, type?: 'success' | 'error') => void
}

export const ToastKey: InjectionKey<ToastApi> = Symbol('ToastApi')
```

In `App.vue`: `provide(ToastKey, { show })`.
In any descendant: `const toast = inject(ToastKey)`.

## Official Documentation References

- [Props & Reactive Props Destructure](https://vuejs.org/guide/components/props.html)
- [Component Events (`defineEmits`)](https://vuejs.org/guide/components/events.html)
- [Component `v-model` (`defineModel`)](https://vuejs.org/guide/components/v-model.html)
- [Slots & Provide / Inject](https://vuejs.org/guide/components/slots.html)

## Challenges

### Challenge 1: Build `SearchBox.vue` Using `defineModel()` and a `clear` Emit

Create `SearchBox.vue` with `const query = defineModel<string>({ default: '' })` and an `X` button shown only when `query.length > 0` that clears `query` and emits `clear`.

<details>
<summary>Show solution</summary>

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
    <input v-model="query" type="search" placeholder="Search tasks..." />
    <button v-if="query.length > 0" type="button" @click="onClear">X</button>
  </div>
</template>
```

</details>

### Challenge 2: Why Must Child Components Never Mutate Props Directly (`todo.completed = true`)?

What goes wrong when a child mutates an incoming prop directly, and what is the right pattern?

<details>
<summary>Show solution</summary>

Direct prop mutation breaks **one-way data flow**: it obscures the single source of truth, makes bugs hard to trace, and risks silent overwrites whenever the parent re-renders. Always **emit an event upward** (`emit('toggle', todo.id)`) or use **`defineModel()`**, which formally communicates updates via `update:*` events.

</details>

## Summary

- Use type-based `defineProps<Props>()` and `defineEmits<{ ... }>()` for strict compile-time component contracts.
- Use **`defineModel()`** for one-line custom `v-model` inputs.
- Leverage **Slots** (`#header`, `#footer`, scoped slots) for layout composition and typed **`provide` / `inject`** to eliminate prop drilling.

Next: [Lifecycle Hooks, Template Refs (`useTemplateRef`), and Reusable Composables (`use*`)](/en/blog/vue-dasar-05-lifecycle-template-refs-composables).
