---
title: "State with useState and Event Handling"
---

# State with useState and Event Handling

Props flow read-only from parent to child, while **state** holds internal data that changes over time as users interact with your UI. In this part we cover typing `useState`, immutable updates, and typing form and click event handlers properly.

## `useState`: Type Inference vs Explicit Generics

For simple primitive values, TypeScript infers the state type automatically from the initial value:

```tsx
import { useState } from 'react'

function Counter() {
  const [count, setCount] = useState(0) // inferred as number

  return (
    <div>
      <p>Count: {count}</p>
      <button type="button" onClick={() => setCount((prev) => prev + 1)}>
        Increment
      </button>
    </div>
  )
}
```

However, when the initial value is `null` or an empty array `[]`, you **must** specify the generic type explicitly:

```tsx
type User = {
  id: number
  name: string
}

const [user, setUser] = useState<User | null>(null)
const [tags, setTags] = useState<string[]>([])
```

Without `<string[]>`, `useState([])` is inferred as `never[]`, preventing you from adding any items later.


## Immutable Object and Array State Updates

In React, never mutate state objects or arrays in place (`push`, `user.name = ...`). Always return a new copy so React detects the change and re-renders:

```tsx
type Task = {
  id: number
  title: string
  done: boolean
}

const [tasks, setTasks] = useState<Task[]>([])

// Add a new item
function addTask(title: string) {
  const newTask: Task = { id: Date.now(), title, done: false }
  setTasks((prev) => [...prev, newTask])
}

// Toggle one item
function toggleTask(id: number) {
  setTasks((prev) =>
    prev.map((task) =>
      task.id === id ? { ...task, done: !task.done } : task
    )
  )
}

// Remove an item
function removeTask(id: number) {
  setTasks((prev) => prev.filter((task) => task.id !== id))
}
```

Prefer the functional updater form `prev => ...` whenever the next state depends on the previous state.


## Event Handling and Controlled Forms

When handlers are written inline (`onChange={(e) => ...}`), TypeScript infers `e` automatically. When extracted into standalone functions, import the corresponding event type from `react`:

```tsx
import { useState, type ChangeEvent, type FormEvent } from 'react'

type LoginFormState = {
  email: string
  password: string
}

export function LoginForm() {
  const [form, setForm] = useState<LoginFormState>({
    email: '',
    password: ''
  })

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    console.log('Submit:', form)
  }

  return (
    <form onSubmit={handleSubmit}>
      <input
        name="email"
        type="email"
        value={form.email}
        onChange={handleChange}
        placeholder="Email"
      />
      <input
        name="password"
        type="password"
        value={form.password}
        onChange={handleChange}
        placeholder="Password"
      />
      <button type="submit">Sign In</button>
    </form>
  )
}
```

Common React event types:

| Event | React Type |
|---|---|
| Input / Select / Textarea `onChange` | `ChangeEvent<HTMLInputElement \| HTMLSelectElement \| HTMLTextAreaElement>` |
| Form `onSubmit` | `FormEvent<HTMLFormElement>` |
| Button `onClick` | `MouseEvent<HTMLButtonElement>` |
| Input `onKeyDown` | `KeyboardEvent<HTMLInputElement>` |


## Challenges

### Challenge 1: Counter with Reset and Minimum Bound

Build a `StepCounter` component with `count` state (starting at `0`). Add `+1`, `-1` (never dropping below `0`), and `Reset` buttons.

<details>
<summary>Show solution</summary>

```tsx
import { useState } from 'react'

export function StepCounter() {
  const [count, setCount] = useState(0)

  return (
    <div>
      <p>Value: {count}</p>
      <button type="button" onClick={() => setCount((prev) => prev + 1)}>
        +1
      </button>
      <button
        type="button"
        onClick={() => setCount((prev) => Math.max(0, prev - 1))}
      >
        -1
      </button>
      <button type="button" onClick={() => setCount(0)}>
        Reset
      </button>
    </div>
  )
}
```

</details>

### Challenge 2: Controlled Note Form

Build a `NoteForm` component with a controlled text input. On submit, if the trimmed text is non-empty, append it to `notes: string[]` state and clear the input.

<details>
<summary>Show solution</summary>

```tsx
import { useState, type FormEvent } from 'react'

export function NoteForm() {
  const [text, setText] = useState('')
  const [notes, setNotes] = useState<string[]>([])

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) return

    setNotes((prev) => [...prev, trimmed])
    setText('')
  }

  return (
    <div>
      <form onSubmit={handleSubmit}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Write a note..."
        />
        <button type="submit">Add</button>
      </form>
      <ul>
        {notes.map((note, idx) => (
          <li key={`${note}-${idx}`}>{note}</li>
        ))}
      </ul>
    </div>
  )
}
```

</details>


## Summary

- `useState` infers primitive types automatically, but needs explicit generics for `null` and empty arrays.
- Always update objects and arrays immutably with spread (`...`), `.map()`, or `.filter()`.
- Use React event types like `ChangeEvent<HTMLInputElement>` and `FormEvent<HTMLFormElement>` for extracted handlers.

Next: [Conditional Rendering, Lists, and Keys](/en/blog/reactts-dasar-04-rendering-list-conditional).
