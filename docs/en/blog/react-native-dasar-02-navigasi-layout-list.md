---
title: "Navigation with Expo Router, Responsive Layouts, and FlatList"
---

# Navigation with Expo Router, Responsive Layouts, and FlatList

Before wiring up our Go REST API, we need three mobile building blocks: **structured routing** separating guest screens from authenticated screens, **keyboard-safe forms**, and **`FlatList`** with pull-to-refresh and infinite scroll pagination.

## File-Based Navigation with Expo Router

Expo Router uses file-based routing inside `app/`. Splitting `(auth)` and `(app)` route groups keeps auth protection clean:

```text
app/
├── _layout.tsx             # Root layout: AuthProvider + automatic route guard
├── (auth)/
│   ├── _layout.tsx         # Guest stack (login & register)
│   ├── login.tsx           # /login
│   └── register.tsx        # /register
└── (app)/
    ├── _layout.tsx         # Authenticated stack
    ├── index.tsx           # / (Todo List)
    └── profile.tsx         # /profile (Edit Profile & Avatar)
```

`app/(auth)/_layout.tsx`:

```tsx
import { Stack } from 'expo-router'

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: true }}>
      <Stack.Screen name="login" options={{ title: 'Sign In' }} />
      <Stack.Screen name="register" options={{ title: 'Create Account' }} />
    </Stack>
  )
}
```

`app/(app)/_layout.tsx`:

```tsx
import { Stack } from 'expo-router'

export default function AppLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: 'My Todos' }} />
      <Stack.Screen name="profile" options={{ title: 'Profile & Avatar' }} />
    </Stack>
  )
}
```

## Handling Virtual Keyboards (`KeyboardAvoidingView`)

On mobile, soft keyboards easily cover bottom inputs or submit buttons. Wrap Login, Register, and Profile forms in `KeyboardAvoidingView` + `ScrollView`:

```tsx
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet
} from 'react-native'
import type { ReactNode } from 'react'

export function FormScreenContainer({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#f8fafc' },
  content: { flexGrow: 1, padding: 20, gap: 12 }
})
```

`keyboardShouldPersistTaps="handled"` lets users tap Submit directly while the keyboard is open without tapping twice.

## Efficient Lists with `FlatList`, `RefreshControl`, and Pagination

Never render dynamic lists with `ScrollView` + `.map()` in React Native. Use **`FlatList`** for virtualized rendering plus built-in pull-to-refresh (`refreshControl`) and pagination (`onEndReached`):

```tsx
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native'
import { TodoCard } from '../components/TodoCard'

type SampleTodo = {
  id: number
  title: string
  description: string
  completed: boolean
}

type Props = {
  items: SampleTodo[]
  refreshing: boolean
  loadingMore: boolean
  onRefresh: () => void
  onLoadMore: () => void
  onToggle: (item: SampleTodo) => void
  onDelete: (item: SampleTodo) => void
}

export function TodoFlatList({
  items,
  refreshing,
  loadingMore,
  onRefresh,
  onLoadMore,
  onToggle,
  onDelete
}: Props) {
  return (
    <FlatList
      data={items}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={{ padding: 16, gap: 10, flexGrow: 1 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
      onEndReached={onLoadMore}
      onEndReachedThreshold={0.4}
      ListEmptyComponent={
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#64748b' }}>No todos yet.</Text>
        </View>
      }
      ListFooterComponent={
        loadingMore ? <ActivityIndicator style={{ marginVertical: 16 }} /> : null
      }
      renderItem={({ item }) => (
        <TodoCard
          title={item.title}
          description={item.description}
          completed={item.completed}
          onToggle={() => onToggle(item)}
          onDelete={() => onDelete(item)}
        />
      )}
    />
  )
}
```

## Official Documentation

- [Expo Router Documentation](https://docs.expo.dev/router/introduction/)
- [React Native `FlatList`](https://reactnative.dev/docs/flatlist)
- [React Native `KeyboardAvoidingView`](https://reactnative.dev/docs/keyboardavoidingview)

## Challenges

### Challenge 1: Navigate to Profile from Header

Use `useRouter()` from `expo-router` to navigate to `/profile` when the top-right avatar is pressed.

<details>
<summary>Show solution</summary>

```tsx
import { useRouter } from 'expo-router'
import { Pressable } from 'react-native'
import { AvatarCircle } from '../components/AvatarCircle'

export function HeaderProfileButton({ name, uri }: { name: string; uri?: string }) {
  const router = useRouter()
  return (
    <Pressable onPress={() => router.push('/profile')}>
      <AvatarCircle name={name} uri={uri} size={34} />
    </Pressable>
  )
}
```

</details>

### Challenge 2: Why Use Stable IDs in `keyExtractor`?

Explain what happens if you return the array index instead of `String(item.id)` when the first todo is deleted.

<details>
<summary>Show solution</summary>

Deleting index `0` shifts every remaining item's index down by one, forcing React Native to re-render every visible row and potentially associate stale internal state or images with the wrong row. Stable IDs (`String(item.id)`) preserve accurate identity.

</details>

## Summary

- Expo Router's `(auth)` and `(app)` route groups cleanly separate guest and authenticated flows.
- `FormScreenContainer` (`KeyboardAvoidingView` + `ScrollView` + `keyboardShouldPersistTaps="handled"`) keeps forms usable on small screens.
- `FlatList` handles virtualization, pull-to-refresh, empty states, and load-more pagination cleanly.

Next: [Axios Client, Expo SecureStore, and Auto JWT Refresh Token for Go API](/en/blog/react-native-dasar-03-axios-securestore-jwt).
