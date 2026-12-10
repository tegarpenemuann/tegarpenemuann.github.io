---
title: "Template Directives (v-if, v-show, v-for), Event Modifiers, and Form Binding (v-model)"
---

# Template Directives (`v-if`, `v-show`, `v-for`), Event Modifiers, and Form Binding (`v-model`)

Vue 3 templates look like clean HTML enhanced with declarative **Directives** (`v-*`). In this chapter we cover conditional rendering, keyed list rendering, dynamic classes/styles, event modifiers, and complete two-way form bindings with **`v-model`**.

## 1. Conditional Rendering: `v-if` vs `v-show`

- **`v-if` / `v-else-if` / `v-else`**: genuinely **mounts or destroys** elements in the DOM (triggering child lifecycle hooks `onMounted` / `onUnmounted`). Best for states that toggle rarely (loading vs loaded, admin-only panels).
- **`v-show`**: keeps the element **mounted in the DOM** and only toggles CSS `display: none`. Best for controls that toggle frequently (tabs, filter drawers).

```vue
<template>
  <p v-if="isLoading">Loading data...</p>
  <p v-else-if="errorMessage" class="error">{{ errorMessage }}</p>
  <ul v-else>
    <li>Data ready!</li>
  </ul>

  <!-- Toggles display: none without destroying inner input state -->
  <div v-show="showFilterPanel">
    Advanced Filter Panel
  </div>
</template>
```

## 2. List Rendering (`v-for`) & the Mandatory `:key` Rule

Always bind `:key` to a **stable unique ID** (never an array index when items can be added, removed, or reordered!):

```vue
<script setup lang="ts">
import { ref } from 'vue'

const tasks = ref([
  { id: 't-1', title: 'Design database schema', priority: 'high', done: false },
  { id: 't-2', title: 'Build reusable form input', priority: 'normal', done: true },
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

> **Important Vue 3 rule**: **never combine `v-if` and `v-for` on the same element!** In Vue 3, `v-if` has higher precedence than `v-for`, so the loop variable is not in scope yet. Instead, filter your list inside a **`computed()`** property (best!) or wrap the loop in `<template v-for="...">`.

## 3. Dynamic `:class` and `:style`

Vue accepts both object and array syntax for `:class`:

```vue
<template>
  <button
    :class="{ 'btn-primary': isPrimary, 'is-loading': isSubmitting }"
    :style="{ opacity: isSubmitting ? 0.6 : 1 }"
  >
    Save
  </button>
</template>
```

## 4. Event Modifiers & Key Modifiers

Skip repetitive `event.preventDefault()` and `event.stopPropagation()` calls inside handlers with declarative modifiers:

- `@submit.prevent="onSubmit"` -> calls `e.preventDefault()`
- `@click.stop="selectCard"` -> calls `e.stopPropagation()`
- `@keyup.enter="addTask"` -> runs only on `Enter`
- `@keyup.esc="closeModal"` -> runs only on `Escape`

## 5. Complete Form Binding with `v-model` + Modifiers

`v-model` synchronizes every standard HTML form control cleanly in two directions:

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
    <!-- .trim automatically strips leading/trailing whitespace -->
    <label>
      Task Title
      <input v-model.trim="title" type="text" required placeholder="e.g. Ship v1.2" />
    </label>

    <!-- .number automatically casts input string to number -->
    <label>
      Estimated Hours
      <input v-model.number="estimatedHours" type="number" min="1" max="40" />
    </label>

    <!-- Select dropdown -->
    <label>
      Priority
      <select v-model="priority">
        <option value="low">Low</option>
        <option value="medium">Medium</option>
        <option value="high">High</option>
      </select>
    </label>

    <!-- Single boolean checkbox -->
    <label>
      <input v-model="isUrgent" type="checkbox" /> Mark Urgent
    </label>

    <!-- Multiple checkboxes bound to ref<string[]> -->
    <fieldset>
      <legend>Categories</legend>
      <label><input v-model="tags" type="checkbox" value="frontend" /> Frontend</label>
      <label><input v-model="tags" type="checkbox" value="backend" /> Backend</label>
      <label><input v-model="tags" type="checkbox" value="devops" /> DevOps</label>
    </fieldset>

    <button type="submit">Save Task</button>
  </form>
</template>
```

## Official Documentation References

- [Conditional Rendering (`v-if` vs `v-show`)](https://vuejs.org/guide/essentials/conditional.html)
- [List Rendering (`v-for` & `:key`)](https://vuejs.org/guide/essentials/list.html)
- [Event Handling & Modifiers](https://vuejs.org/guide/essentials/event-handling.html)
- [Form Input Bindings (`v-model`)](https://vuejs.org/guide/essentials/forms.html)

## Challenges

### Challenge 1: Fix `v-for` Combined with `v-if` on the Same Element

Refactor this invalid Vue 3 template to follow best practices:

```vue
<template>
  <li v-for="todo in todos" v-if="!todo.done" :key="todo.id">
    {{ todo.title }}
  </li>
</template>
```

<details>
<summary>Show solution</summary>

Filter using a `computed` property so the template stays fast and readable:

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

### Challenge 2: What Is the Difference Between `v-model` and `v-model.lazy`?

When is `.lazy` useful on `<input v-model.lazy="email" />`?

<details>
<summary>Show solution</summary>

By default, `v-model` syncs on every `input` keystroke. With **`v-model.lazy`**, syncing switches to the **`change`** event (updating only when the user presses `Enter` or leaves the field), ideal for expensive validation or formatting after the user finishes typing.

</details>

## Summary

- Use `v-if` for infrequent DOM toggles and `v-show` for frequent visibility toggles.
- Always provide unique `:key` values on `v-for` and avoid placing `v-if` + `v-for` on the same node.
- Leverage `@submit.prevent`, `@keyup.enter`, and `v-model.trim` / `v-model.number` to keep forms concise.

Next: [Component Architecture: Typed `defineProps`, `defineEmits`, `defineModel`, and Slots](/en/blog/vue-dasar-04-komponen-props-emits-slots-vmodel).
