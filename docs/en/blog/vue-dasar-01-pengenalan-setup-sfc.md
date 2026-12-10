---
title: "Introduction to Vue 3, Reactivity Architecture, Vite + TypeScript Setup, and Single File Components (SFC)"
---

# Introduction to Vue 3, Reactivity Architecture, Vite + TypeScript Setup, and Single File Components (SFC)

**Vue 3** is a progressive JavaScript framework that is fast, well-structured, and a joy to scale from prototypes to production apps. With the **Composition API (`<script setup lang="ts">`)**, **Vite**, **Pinia**, and **Vue Router 4**, Vue 3 offers concise code, first-class TypeScript safety, and minimal boilerplate.

In this **12-part series**, we learn Vue 3 + TypeScript from scratch all the way to fullstack integration with our [Go Clean Architecture REST API](/en/blog/golang-clean-api-01-setup-clean-arch) using secure **HttpOnly Cookie** authentication, Todo CRUD, and Multipart Avatar Uploads!

## 1. Why Vue 3 + Composition API (`<script setup>`)?

- **Single File Components (SFC `.vue`)**: co-locate TypeScript logic (`<script setup>`), HTML template (`<template>`), and scoped CSS (`<style scoped>`) cleanly in one file.
- **ES Proxy Reactivity**: Vue tracks exact state properties used in templates and updates only the minimal DOM nodes that actually changed.
- **First-class TypeScript**: `defineProps<Props>()`, `defineEmits`, `defineModel()`, and composables deliver strict static type safety.
- **Cohesive official ecosystem**: Routing (`vue-router`), State Management (`pinia`), Build Tooling (`vite`), and Testing (`vitest`) are all maintained by the Vue core team!

## 2. Creating a Vue 3 + TypeScript Project with `create-vue`

Ensure Node.js 20+ is installed, then run the official Vue scaffold:

```bash
npm create vue@latest vue3-todo-app
```

When prompted by the wizard, choose these recommended options:
- TypeScript: **Yes**
- JSX Support: **No**
- Vue Router: **Yes**
- Pinia: **Yes**
- Vitest (Unit Testing): **Yes**
- ESLint & Prettier: **Yes**

Enter the directory, install packages, and start the dev server:

```bash
cd vue3-todo-app
npm install
npm run dev
```

Your app boots on `http://localhost:5173` with instant Vite Hot Module Replacement (HMR).

### Standard Vue 3 Project Folder Layout

```text
vue3-todo-app/
├── src/
│   ├── assets/          # Global CSS & static images
│   ├── components/      # Reusable UI components (Button, Modal, Card)
│   ├── composables/     # Reusable stateful logic (useDebounce, useToast)
│   ├── router/          # Vue Router config & navigation guards
│   ├── services/        # HTTP client (Axios + API endpoints)
│   ├── stores/          # Pinia stores (useAuthStore, useTodoStore)
│   ├── views/           # Route-level pages (LoginView, TodoView, ProfileView)
│   ├── App.vue          # Root component
│   └── main.ts          # App entry point
├── index.html
└── vite.config.ts
```

## 3. Anatomy of a Single File Component (`.vue`)

Every `.vue` file organizes logic, markup, and styles into up to 3 blocks:

```vue
<script setup lang="ts">
import { ref } from 'vue'

// Reactive state with automatic TypeScript inference (Ref<number>)
const count = ref(0)
const appName = 'Vue 3 Task Manager'

function increment() {
  count.value++
}
</script>

<template>
  <section class="card">
    <h1>{{ appName }}</h1>
    <p>Total clicks: <strong>{{ count }}</strong></p>

    <!-- v-on:click shorthand is @click -->
    <button type="button" :disabled="count >= 10" @click="increment">
      Increment (+1)
    </button>
  </section>
</template>

<style scoped>
/* Scoped strictly to this component (zero CSS leakage!) */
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

Master these 3 everyday template syntaxes:
1. **Text Interpolation (<code v-pre>{{ expression }}</code>)**: renders JavaScript values safely (HTML-escaped against XSS by default!).
2. **Attribute Binding (`v-bind:disabled` -> shorthand `:disabled`)**: binds HTML attributes to reactive expressions.
3. **Event Binding (`v-on:click` -> shorthand `@click`)**: attaches DOM event listeners to handler functions.

## 4. Mounting the Vue App in `src/main.ts`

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

## Official Documentation References

- [Vue 3 Official Guide: Introduction](https://vuejs.org/guide/introduction.html)
- [Quick Start (`create-vue`)](https://vuejs.org/guide/quick-start.html)
- [Single-File Components (SFC) & `<script setup>`](https://vuejs.org/api/sfc-script-setup.html)

## Challenges

### Challenge 1: Build a Counter Component with Increment, Decrement, and Reset

Create `CounterCard.vue` with `const count = ref(0)` featuring a `-` button (disabled when `count === 0`), a `+` button, and a `Reset` button that sets `count` back to `0`.

<details>
<summary>Show solution</summary>

```vue
<script setup lang="ts">
import { ref } from 'vue'

const count = ref(0)
</script>

<template>
  <div class="counter">
    <p>Count: {{ count }}</p>
    <button type="button" :disabled="count === 0" @click="count--">-</button>
    <button type="button" @click="count++">+</button>
    <button type="button" @click="count = 0">Reset</button>
  </div>
</template>
```

</details>

### Challenge 2: Why Does `<script setup>` Not Need `return { count, increment }`?

In the verbose `setup()` function syntax, every reactive variable had to be returned manually. How does `<script setup>` remove that boilerplate?

<details>
<summary>Show solution</summary>

`<script setup>` is compile-time syntactic sugar: Vue's SFC compiler automatically exposes all top-level bindings (`const`, `let`, `function`, imported components) directly to `<template>`, reducing runtime overhead and improving TypeScript inference.

</details>

## Summary

- Vue 3 + `<script setup lang="ts">` unifies TypeScript logic, template markup, and scoped styles in clean `.vue` files.
- Use `npm create vue@latest` to scaffold Vite + TypeScript + Vue Router + Pinia + Vitest.
- Rely on <code v-pre>{{ }}</code> for text, `:attr` for attribute bindings, and `@event` for event handlers.

Next: [Deep Dive into Reactivity: `ref`, `reactive`, `computed`, `watch`, and `watchEffect`](/en/blog/vue-dasar-02-reactivity-ref-reactive-computed).
