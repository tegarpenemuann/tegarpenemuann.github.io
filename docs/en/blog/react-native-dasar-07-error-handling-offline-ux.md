---
title: "Network Error Handling, Optimistic Updates, and Smooth Mobile UX"
---

# Network Error Handling, Optimistic Updates, and Smooth Mobile UX

Mobile networks fluctuate constantly between Wi-Fi and cellular dead zones. To make our React Native app feel snappy and resilient against the Go backend, this part introduces **Optimistic Updates with rollback**, an **offline status banner using `NetInfo`**, and **`FlatList` performance tuning**.

## Optimistic Update with Automatic Rollback

Waiting for a network round-trip before checking a todo box makes the UI feel sluggish. With **Optimistic Updates**, we update state **immediately** and roll back if `PUT /api/v1/todos/:id` fails:

```tsx
async function handleToggleOptimistic(todo: Todo) {
  const previous = todos
  const optimisticNext = !todo.completed

  // 1. Update UI immediately
  setTodos((prev) =>
    prev.map((item) =>
      item.id === todo.id ? { ...item, completed: optimisticNext } : item
    )
  )

  try {
    // 2. Sync to Go backend
    const updated = await todoService.update(todo.id, {
      title: todo.title,
      description: todo.description,
      completed: optimisticNext
    })
    setTodos((prev) => prev.map((item) => (item.id === todo.id ? updated : item)))
  } catch (err) {
    // 3. Roll back if the request fails
    setTodos(previous)
    Alert.alert('Save Failed', getApiErrorMessage(err))
  }
}
```

## Offline Banner with `@react-native-community/netinfo`

Install NetInfo:

```bash
npx expo install @react-native-community/netinfo
```

Create `components/OfflineBanner.tsx` so users immediately know when their device loses connectivity:

```tsx
import NetInfo from '@react-native-community/netinfo'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

export function OfflineBanner() {
  const [isOffline, setIsOffline] = useState(false)

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const offline = state.isConnected === false || state.isInternetReachable === false
      setIsOffline(offline)
    })
    return () => unsubscribe()
  }, [])

  if (!isOffline) return null

  return (
    <View style={styles.banner}>
      <Text style={styles.text}>
        No internet connection. Changes cannot be synced right now.
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#991b1b',
    paddingVertical: 8,
    paddingHorizontal: 16
  },
  text: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center'
  }
})
```

Render `<OfflineBanner />` right above the main content in `TodosScreen` or `app/(app)/_layout.tsx`.

## Tuning `FlatList` Performance

As lists grow to hundreds of todos, these habits keep scrolling locked at 60 fps:

1. Wrap `TodoCard` in `React.memo` so toggling one item does not re-render unaffected rows.
2. Stabilize `renderItem` and `keyExtractor` with `useCallback`.
3. Avoid creating inline style objects (<code v-pre>style={{ padding: 16 }}</code>) inside `renderItem`; use `StyleSheet.create`.
4. Tune `initialNumToRender={10}` and `windowSize={5}` on `FlatList` to reduce memory footprint on mid-range Android phones.

## Official Documentation

- [Optimizing `FlatList` Configuration](https://reactnative.dev/docs/optimizing-flatlist-configuration)
- [Expo NetInfo Documentation](https://docs.expo.dev/versions/latest/sdk/netinfo/)

## Challenges

### Challenge 1: Optimistic Delete with Rollback

Update `handleDelete` to remove the todo from `todos` and decrement `total` immediately, restoring both if `todoService.remove(todo.id)` fails.

<details>
<summary>Show solution</summary>

```tsx
async function performOptimisticDelete(todo: Todo) {
  const prevTodos = todos
  const prevTotal = total

  setTodos((list) => list.filter((t) => t.id !== todo.id))
  setTotal((n) => Math.max(0, n - 1))

  try {
    await todoService.remove(todo.id)
  } catch (err) {
    setTodos(prevTodos)
    setTotal(prevTotal)
    Alert.alert('Delete Failed', getApiErrorMessage(err))
  }
}
```

</details>

### Challenge 2: Memoize `TodoCard`

Wrap `TodoCard` in `React.memo` so it only re-renders when its props change.

<details>
<summary>Show solution</summary>

```tsx
import { memo } from 'react'

export const TodoCard = memo(function TodoCard({
  title,
  description,
  completed,
  onToggle,
  onDelete
}: TodoCardProps) {
  // ... identical component body
})
```

</details>

## Summary

- Optimistic updates make toggles and deletes feel instantaneous while safely rolling back on API failure.
- `NetInfo` alerts users cleanly when network connectivity drops.
- `React.memo`, `useCallback`, and `StyleSheet.create` keep `FlatList` scrolling smooth.

Next: [Debugging, Jest Testing, and Production APK/AAB Builds with EAS Build](/en/blog/react-native-dasar-08-debugging-testing-eas-build).
