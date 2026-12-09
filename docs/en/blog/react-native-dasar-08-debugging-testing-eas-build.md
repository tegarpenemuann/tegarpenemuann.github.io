---
title: "Debugging, Jest Testing, and Production APK/AAB Builds with EAS Build"
---

# Debugging, Jest Testing, and Production APK/AAB Builds with EAS Build

In the final part of our **React Native** series, we wrap up the production workflow for our Go REST API client: inspecting network traffic in React Native DevTools, testing components with `jest-expo` and React Native Testing Library, and shipping APK/AAB/IPA builds via **EAS Build**.

## Debugging and Type-Checking

Run TypeScript type-checking regularly before building or releasing:

```bash
npx tsc --noEmit
```

While running `npx expo start`, press **`j`** in the terminal to open **React Native DevTools** (based on Chrome DevTools) for:

- **Console & Breakpoints**: step through JWT refresh rotation and auth state hydration.
- **Network Inspector**: inspect JSON payloads, multipart avatar uploads, `Authorization` headers, and `401` -> `/auth/refresh` -> `200 OK` retries.
- **React Components & Profiler**: locate unnecessary re-renders.

## Component Testing with `jest-expo` and Testing Library

Install testing dependencies:

```bash
npx expo install jest-expo jest @types/jest
npm install -D @testing-library/react-native
```

Configure scripts and preset in `package.json`:

```json
{
  "scripts": {
    "test": "jest",
    "typecheck": "tsc --noEmit"
  },
  "jest": {
    "preset": "jest-expo"
  }
}
```

Example `components/__tests__/TodoCard.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react-native'
import { TodoCard } from '../TodoCard'

describe('TodoCard', () => {
  it('renders title and invokes onToggle and onDelete callbacks', () => {
    const onToggle = jest.fn()
    const onDelete = jest.fn()

    render(
      <TodoCard
        title="Integrate Go API"
        description="JWT Refresh Token"
        completed={false}
        onToggle={onToggle}
        onDelete={onDelete}
      />
    )

    fireEvent.press(screen.getByText('Integrate Go API'))
    expect(onToggle).toHaveBeenCalledTimes(1)

    fireEvent.press(screen.getByText('Delete'))
    expect(onDelete).toHaveBeenCalledTimes(1)
  })
})
```

Run the test suite:

```bash
npm test
```

## Production APK / AAB / IPA Builds with EAS Build

For real device distribution (internal APK previews or store-ready AAB/IPA builds), use **EAS CLI**:

```bash
npm install -g eas-cli
eas login
eas build:configure
```

Define `preview` (`.apk` for direct device testing) and `production` (`.aab` for Google Play with HTTPS `EXPO_PUBLIC_API_BASE_URL`) in `eas.json`:

```json
{
  "cli": { "version": ">= 12.0.0" },
  "build": {
    "preview": {
      "distribution": "internal",
      "android": { "buildType": "apk" },
      "env": {
        "EXPO_PUBLIC_API_BASE_URL": "https://api-staging.yourdomain.com"
      }
    },
    "production": {
      "android": { "buildType": "app-bundle" },
      "env": {
        "EXPO_PUBLIC_API_BASE_URL": "https://api.yourdomain.com"
      }
    }
  }
}
```

Trigger builds:

```bash
# Direct-install APK for Android QA
eas build --platform android --profile preview

# Android App Bundle (.aab) for Google Play Store
eas build --platform android --profile production
```

If you prefer building Android locally without cloud runners, use `npx expo prebuild` followed by `./gradlew assembleRelease` (or `eas build --local`).

## Production Release Checklist with the Go Backend

- Point production `EXPO_PUBLIC_API_BASE_URL` to **HTTPS** (never `http://10.0.2.2` or a LAN IP).
- Set unique `bundleIdentifier` (iOS) and `package` (Android) identifiers in `app.json`.
- Ensure the Go backend enforces TLS, login rate limiting, and persistent avatar storage (mounted volume or S3/MinIO).
- Run `npm run typecheck` and `npm test` in CI before triggering release builds.

## Official Documentation

- [Expo Unit Testing with Jest](https://docs.expo.dev/develop/unit-testing/)
- [EAS Build Documentation](https://docs.expo.dev/build/introduction/)
- [React Native DevTools](https://reactnative.dev/docs/react-native-devtools)

## Challenges

### Challenge 1: Run `typecheck` and `test`

Run `npm run typecheck` and `npm test` in your React Native project and verify both pass cleanly.

<details>
<summary>Show solution</summary>

```bash
npm run typecheck
npm test
```

Confirm both commands exit with code `0`.

</details>

### Challenge 2: Cross-Platform Sync Check (Go + ReactTS + Flutter + Kotlin Compose + React Native)

Sign in with the same account on **React Native** and another client (ReactTS web, Flutter, or Kotlin Compose) connected to the same Go Docker backend. Upload an avatar and create a todo in React Native, then verify it appears live in the other clients.

<details>
<summary>Show solution</summary>

1. Boot the Go backend via `docker compose up -d --build`.
2. Start React Native with `npx expo start` and open Android Emulator (`a`) or iOS Simulator (`i`).
3. Log in, upload a new profile avatar on `Profile`, and create a todo on `Todos`.
4. Inspect Swagger UI (`http://localhost:8080/swagger/index.html`) or another client to confirm live PostgreSQL synchronization.

</details>

## Summary

- React Native DevTools makes inspecting multipart uploads, JWT refresh rotation, and render profiles straightforward.
- `jest-expo` + `@testing-library/react-native` verify UI behavior reliably.
- EAS Build (`eas.json`) manages HTTPS environment config and `.apk`/`.aab`/`.ipa` production builds.
- With this series complete, one **Go Clean Architecture REST API** now has full client guides across four ecosystems: **ReactTS (Web)**, **Flutter**, **Kotlin Jetpack Compose**, and **React Native (Expo)**.
