---
title: "Getting Started with React Native (Expo + TypeScript): Setup and Core Components"
---

# Getting Started with React Native (Expo + TypeScript): Setup and Core Components

React Native lets you build native **Android and iOS** mobile apps using React and TypeScript that render genuine native components. In this eight-part series, we focus strictly on the React Native fundamentals and mobile engineering pieces needed to build a complete mobile client for our [Go Clean Architecture REST API](/en/blog/golang-clean-api-01-setup-clean-arch) (JWT Auth + Refresh Token Rotation, Profile Avatar Image CRUD, and Todo CRUD).

## Why Expo + TypeScript?

The official React Native docs recommend **Expo** as the default framework for new apps:

- **Fast setup without manual Xcode/Gradle boilerplate**: TypeScript, file-based routing, secure storage, and image picking work cleanly out of the box.
- **Consistent native APIs**: `expo-secure-store` for encrypted JWT storage and `expo-image-picker` for profile avatars.
- **Flexible builds**: ship APK/AAB/IPA packages via EAS Build or drop into native folders anytime with `expo prebuild`.

## Creating a New Project

Make sure Node.js LTS (20+) is installed, then scaffold a project:

```bash
npx create-expo-app@latest todo-rn-app
cd todo-rn-app
npx expo start
```

Once Metro starts:

- Press `a` to launch on an **Android Emulator**.
- Press `i` to launch on an **iOS Simulator** (macOS only).
- Or scan the QR code with **Expo Go** on a physical phone on the same Wi-Fi network.

## React Web vs React Native

If you already know ReactTS on the web, components, props, state, hooks, and Context work the same way. The main differences are **UI primitives and styling**:

| React Web | React Native | Purpose |
|---|---|---|
| `<div>`, `<section>` | `View` | Layout container (Flexbox defaults to `flexDirection: 'column'`) |
| `<p>`, `<span>`, `<h1>` | `Text` | Every piece of text must live inside `<Text>` |
| `<input>` | `TextInput` | User text input (`onChangeText` instead of `onChange`) |
| `<button>` | `Pressable` | Interactive pressable element with `pressed` state |
| `<img>` | `Image` | Renders bundled (`require`) or remote (`{ uri }`) images |
| CSS files | `StyleSheet.create(...)` | Unitless JavaScript style objects |

## Your First Todo Card Component

Create `components/TodoCard.tsx` to practice `View`, `Text`, `Pressable`, and `StyleSheet`:

```tsx
import { Pressable, StyleSheet, Text, View } from 'react-native'

type TodoCardProps = {
  title: string
  description?: string
  completed: boolean
  onToggle: () => void
  onDelete: () => void
}

export function TodoCard({
  title,
  description,
  completed,
  onToggle,
  onDelete
}: TodoCardProps) {
  return (
    <View style={styles.card}>
      <Pressable style={styles.content} onPress={onToggle}>
        <View style={[styles.checkbox, completed && styles.checkboxDone]}>
          {completed && <Text style={styles.checkMark}>✓</Text>}
        </View>
        <View style={styles.textWrap}>
          <Text
            style={[styles.title, completed && styles.titleDone]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {!!description && (
            <Text style={styles.desc} numberOfLines={2}>
              {description}
            </Text>
          )}
        </View>
      </Pressable>

      <Pressable
        style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
        onPress={onDelete}
      >
        <Text style={styles.deleteText}>Delete</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 12
  },
  content: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center'
  },
  checkboxDone: {
    backgroundColor: '#6366f1'
  },
  checkMark: {
    color: '#ffffff',
    fontWeight: '700'
  },
  textWrap: {
    flex: 1,
    gap: 2
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a'
  },
  titleDone: {
    textDecorationLine: 'line-through',
    color: '#64748b'
  },
  desc: {
    fontSize: 13,
    color: '#64748b'
  },
  deleteBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#fee2e2'
  },
  deleteText: {
    color: '#b91c1c',
    fontSize: 12,
    fontWeight: '600'
  },
  pressed: {
    opacity: 0.7
  }
})
```

Watch out for a classic React Native gotcha: writing `{description && <Text>{description}</Text>}` inside a `View` when `description === ""` throws a runtime error (**"Text strings must be rendered within a `<Text>` component"**). Always coerce to a boolean with `!!description` or `description.length > 0`.

## Official Documentation

- [React Native Getting Started](https://reactnative.dev/docs/getting-started)
- [Expo Documentation](https://docs.expo.dev/)
- [React Native Core Components](https://reactnative.dev/docs/components-and-apis)
- [Layout with Flexbox](https://reactnative.dev/docs/flexbox)

## Challenges

### Challenge 1: Scaffold the App and Render `TodoCard`

Create `todo-rn-app`, add `components/TodoCard.tsx`, and render one interactive `TodoCard` whose `completed` state toggles on press.

<details>
<summary>Show solution</summary>

```tsx
import { useState } from 'react'
import { SafeAreaView, StyleSheet } from 'react-native'
import { TodoCard } from '../components/TodoCard'

export default function DemoScreen() {
  const [done, setDone] = useState(false)

  return (
    <SafeAreaView style={styles.container}>
      <TodoCard
        title="Integrate Go API"
        description="Set up Axios and JWT refresh tokens"
        completed={done}
        onToggle={() => setDone((prev) => !prev)}
        onDelete={() => {}}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#f8fafc' }
})
```

</details>

### Challenge 2: `AvatarCircle` Component with Initials Fallback

Build `AvatarCircle({ uri, name, size = 48 })` displaying a circular <code v-pre>&lt;Image source={{ uri }} /&gt;</code> when `uri` is present, or a tinted circle with the first uppercase letter of `name` otherwise.

<details>
<summary>Show solution</summary>

```tsx
import { Image, StyleSheet, Text, View } from 'react-native'

type AvatarCircleProps = {
  uri?: string
  name: string
  size?: number
}

export function AvatarCircle({ uri, name, size = 48 }: AvatarCircleProps) {
  const radius = size / 2

  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: radius }}
      />
    )
  }

  return (
    <View
      style={[
        styles.fallback,
        { width: size, height: size, borderRadius: radius }
      ]}
    >
      <Text style={styles.initials}>
        {(name.trim()[0] || '?').toUpperCase()}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  fallback: {
    backgroundColor: '#e0e7ff',
    alignItems: 'center',
    justifyContent: 'center'
  },
  initials: {
    color: '#3730a3',
    fontWeight: '700',
    fontSize: 18
  }
})
```

</details>

## Summary

- Expo + TypeScript is the fastest, officially recommended way to build modern React Native apps.
- Wrap all visible text in `<Text>` and avoid raw empty strings on the left side of `&&`.
- `View`, `Text`, `TextInput`, `Pressable`, `Image`, and `StyleSheet` power every Auth, Profile, and Todo screen we will build.

Next: [Navigation with Expo Router, Responsive Layouts, and FlatList](/en/blog/react-native-dasar-02-navigasi-layout-list).
