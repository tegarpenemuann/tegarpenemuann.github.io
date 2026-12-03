---
title: "Conditional Rendering, Lists, and Keys"
---

# Conditional Rendering, Lists, and Keys

Real web apps constantly adapt their UI dynamically: hiding buttons while loading, showing an empty state when no records exist, or rendering lists from arrays. In this part we cover clean, type-safe patterns for conditional rendering and list rendering.

## Conditional Rendering and the `&&` Gotcha

There are three primary conditional rendering patterns in React:

1. **Early return**: cleanest for loading, error, and empty states.
2. **Ternary (`condition ? A : B`)**: ideal for switching between two branches.
3. **Logical AND (`condition && A`)**: handy for showing or omitting a single element.

```tsx
type StatusBannerProps = {
  isLoading: boolean
  error: string | null
  unreadCount: number
}

function StatusBanner({ isLoading, error, unreadCount }: StatusBannerProps) {
  if (isLoading) return <p>Loading data...</p>
  if (error) return <p role="alert">Something went wrong: {error}</p>

  return (
    <div>
      {unreadCount > 0 && <p>You have {unreadCount} unread messages.</p>}
    </div>
  )
}
```

**Classic gotcha:** avoid writing `{unreadCount && <p>...</p>}`. When `unreadCount` is `0`, React renders the literal number `0` on screen! Always use an explicit boolean expression such as `unreadCount > 0`.


## Rendering Lists and Why Stable `key`s Matter

Use `.map()` to turn a typed array into JSX elements. Every top-level element returned inside `.map()` must have a **unique, stable** `key` prop (such as a database `id`):

```tsx
type Product = {
  id: string
  name: string
  price: number
  inStock: boolean
}

type ProductListProps = {
  products: Product[]
}

function ProductList({ products }: ProductListProps) {
  if (products.length === 0) {
    return <p>No products available yet.</p>
  }

  return (
    <ul>
      {products.map((product) => (
        <li key={product.id}>
          <strong>{product.name}</strong> - ${product.price}
          {!product.inStock && <span> (Out of stock)</span>}
        </li>
      ))}
    </ul>
  )
}
```

Why avoid array `index` as a `key`? When items are reordered, filtered, or removed from the middle, index keys can cause React to associate child state with the wrong item. Only use `index` for static lists whose order never changes.


## Derived State: Filtering Without Duplicate State

Avoid storing filtered results in separate state when they can be computed directly from source data and filter inputs. Computing **derived state** during render prevents out-of-sync bugs:

```tsx
import { useState } from 'react'

type Course = {
  id: string
  title: string
  level: 'beginner' | 'intermediate'
}

const COURSES: Course[] = [
  { id: '1', title: 'ReactTS Basics', level: 'beginner' },
  { id: '2', title: 'State Management', level: 'intermediate' },
  { id: '3', title: 'Custom Hooks', level: 'intermediate' }
]

export function CourseCatalog() {
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState<'all' | Course['level']>('all')

  const filteredCourses = COURSES.filter((course) => {
    const matchQuery = course.title.toLowerCase().includes(query.toLowerCase())
    const matchLevel = level === 'all' || course.level === level
    return matchQuery && matchLevel
  })

  return (
    <div>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search courses..."
      />
      <select
        value={level}
        onChange={(e) => setLevel(e.target.value as 'all' | Course['level'])}
      >
        <option value="all">All Levels</option>
        <option value="beginner">Beginner</option>
        <option value="intermediate">Intermediate</option>
      </select>

      {filteredCourses.length === 0 ? (
        <p>No matching courses found.</p>
      ) : (
        <ul>
          {filteredCourses.map((c) => (
            <li key={c.id}>
              {c.title} ({c.level})
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
```


## Challenges

### Challenge 1: Filterable Todo List

Create a `TodoFilter` component holding `{ id: number; title: string; done: boolean }[]` and three filter buttons: `'all'`, `'active'`, and `'done'`. Show an empty message if no todos match.

<details>
<summary>Show solution</summary>

```tsx
import { useState } from 'react'

type Todo = {
  id: number
  title: string
  done: boolean
}

type Filter = 'all' | 'active' | 'done'

const INITIAL_TODOS: Todo[] = [
  { id: 1, title: 'Set up Vite ReactTS', done: true },
  { id: 2, title: 'Learn Props and State', done: true },
  { id: 3, title: 'Learn useEffect', done: false }
]

export function TodoFilter() {
  const [filter, setFilter] = useState<Filter>('all')

  const visibleTodos = INITIAL_TODOS.filter((todo) => {
    if (filter === 'active') return !todo.done
    if (filter === 'done') return todo.done
    return true
  })

  return (
    <div>
      <div>
        {(['all', 'active', 'done'] as const).map((status) => (
          <button
            key={status}
            type="button"
            disabled={filter === status}
            onClick={() => setFilter(status)}
          >
            {status}
          </button>
        ))}
      </div>

      {visibleTodos.length === 0 ? (
        <p>No tasks for this filter.</p>
      ) : (
        <ul>
          {visibleTodos.map((todo) => (
            <li key={todo.id}>
              {todo.done ? '[Done] ' : '[Active] '}
              {todo.title}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
```

</details>

### Challenge 2: Fix the Rendered `0` Bug

Find and fix the bug in this snippet:

```tsx
function NotificationBadge({ count }: { count: number }) {
  return <div>{count && <span>{count} new</span>}</div>
}
```

<details>
<summary>Show solution</summary>

When `count` is `0`, `count && ...` evaluates to `0`, which React renders into the DOM. Fix it with an explicit boolean check:

```tsx
function NotificationBadge({ count }: { count: number }) {
  return <div>{count > 0 && <span>{count} new</span>}</div>
}
```

</details>


## Summary

- Use early returns for loading, error, and empty states to keep your main JSX readable.
- Never put a raw number on the left side of `&&`; write an explicit boolean condition (`count > 0`).
- Always provide unique, stable `key` props when rendering arrays with `.map()`.
- Compute filtered or searched lists as derived state instead of duplicating state.

Next: [Side Effects with useEffect and Data Fetching](/en/blog/reactts-dasar-05-effect-data-fetching).
