---
title: "Side Effects with useEffect and Data Fetching"
---

# Side Effects with useEffect and Data Fetching

React components should remain pure while rendering UI. Whenever you interact with external systems (calling APIs, subscribing to browser events, updating `document.title`, or setting timers), React provides `useEffect`. In this part we cover safe `useEffect` usage, cleanup with `AbortController`, and typed async fetching state.

## How `useEffect` and Dependency Arrays Work

`useEffect` runs after React commits DOM updates. The **dependency array** (second argument) controls when the effect re-runs:

```tsx
import { useEffect, useState } from 'react'

export function PageTitleCounter() {
  const [count, setCount] = useState(0)

  useEffect(() => {
    document.title = `Count: ${count}`
  }, [count])

  return (
    <button type="button" onClick={() => setCount((c) => c + 1)}>
      Click ({count})
    </button>
  )
}
```

Dependency array summary:

- `[]` (empty): runs once on mount (and runs cleanup on unmount).
- `[a, b]`: runs on mount and whenever `a` or `b` changes.
- Omitted: runs after every render (rarely needed and easy to overuse).

**Note:** Do not use `useEffect` to compute derived state or respond to user clicks; handle those directly during render or inside event handlers.


## Cleanup Functions and Preventing Memory Leaks

Whenever an effect registers a timer, event listener, or subscription, return a **cleanup function** so it is torn down before the next effect run or when the component unmounts:

```tsx
import { useEffect, useState } from 'react'

export function WindowWidth() {
  const [width, setWidth] = useState(window.innerWidth)

  useEffect(() => {
    function handleResize() {
      setWidth(window.innerWidth)
    }

    window.addEventListener('resize', handleResize)
    return () => {
      window.removeEventListener('resize', handleResize)
    }
  }, [])

  return <p>Window width: {width}px</p>
}
```

In development under `StrictMode`, React intentionally runs mount → cleanup → mount to surface missing cleanups early.


## Typed Data Fetching with `AbortController`

A `useEffect` callback itself must not be `async`, because an `async` function returns a `Promise` instead of a cleanup function. Define an `async` helper inside the effect and use `AbortController` to cancel stale requests on unmount or dependency changes:

```tsx
import { useEffect, useState } from 'react'

type Post = {
  id: number
  title: string
}

type FetchState<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; data: T }

export function PostList() {
  const [state, setState] = useState<FetchState<Post[]>>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()

    async function loadPosts() {
      setState({ status: 'loading' })
      try {
        const res = await fetch(
          'https://jsonplaceholder.typicode.com/posts?_limit=5',
          { signal: controller.signal }
        )
        if (!res.ok) {
          throw new Error(`HTTP error ${res.status}`)
        }
        const data: Post[] = await res.json()
        setState({ status: 'success', data })
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        const message =
          err instanceof Error ? err.message : 'Failed to load data'
        setState({ status: 'error', message })
      }
    }

    loadPosts()

    return () => controller.abort()
  }, [])

  if (state.status === 'loading') return <p>Loading posts...</p>
  if (state.status === 'error') return <p role="alert">{state.message}</p>

  return (
    <ul>
      {state.data.map((post) => (
        <li key={post.id}>{post.title}</li>
      ))}
    </ul>
  )
}
```

With the discriminated union `FetchState<T>`, it is impossible to be in a `loading` state while holding an `error`, or to forget narrowing before reading `data`.


## Challenges

### Challenge 1: Stopwatch with Cleanup

Build a `Timer` component that increments every `1000ms` using `setInterval` inside `useEffect`, with proper `clearInterval` cleanup and a `Pause/Resume` toggle button.

<details>
<summary>Show solution</summary>

```tsx
import { useEffect, useState } from 'react'

export function Timer() {
  const [seconds, setSeconds] = useState(0)
  const [running, setRunning] = useState(true)

  useEffect(() => {
    if (!running) return

    const id = window.setInterval(() => {
      setSeconds((prev) => prev + 1)
    }, 1000)

    return () => window.clearInterval(id)
  }, [running])

  return (
    <div>
      <p>Elapsed: {seconds} seconds</p>
      <button type="button" onClick={() => setRunning((r) => !r)}>
        {running ? 'Pause' : 'Resume'}
      </button>
    </div>
  )
}
```

</details>

### Challenge 2: Fetch User Details by `userId`

Create a `UserDetail` component taking `userId: number` and fetching `https://jsonplaceholder.typicode.com/users/${userId}`. Make sure previous requests are aborted whenever `userId` changes.

<details>
<summary>Show solution</summary>

```tsx
import { useEffect, useState } from 'react'

type User = {
  id: number
  name: string
  email: string
}

export function UserDetail({ userId }: { userId: number }) {
  const [user, setUser] = useState<User | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()

    async function fetchUser() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(
          `https://jsonplaceholder.typicode.com/users/${userId}`,
          { signal: controller.signal }
        )
        if (!res.ok) throw new Error(`Status ${res.status}`)
        const data: User = await res.json()
        setUser(data)
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(err instanceof Error ? err.message : 'Unknown error')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    fetchUser()
    return () => controller.abort()
  }, [userId])

  if (loading) return <p>Loading user...</p>
  if (error) return <p role="alert">Error: {error}</p>
  if (!user) return null

  return (
    <article>
      <h3>{user.name}</h3>
      <p>{user.email}</p>
    </article>
  )
}
```

</details>


## Summary

- Use `useEffect` to synchronize with external systems (APIs, timers, DOM events).
- Always clean up listeners, intervals, and in-flight requests (`AbortController`) in the cleanup function.
- Discriminated unions make async `loading`, `error`, and `success` states impossible to mix up.
- For complex production apps, consider a data-fetching library like TanStack Query for caching and retries.

Next: [useRef, useReducer, and Context API with TypeScript](/en/blog/reactts-dasar-06-hooks-ref-reducer-context).
