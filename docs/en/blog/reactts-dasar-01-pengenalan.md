---
title: "Getting Started with ReactTS: Vite Setup, Project Structure, and Your First Component"
---

# Getting Started with ReactTS: Vite Setup, Project Structure, and Your First Component

React is a JavaScript library for building component-based user interfaces, while TypeScript adds a static type system on top of JavaScript. Combining both (**ReactTS**) helps you catch bugs early before code reaches the browser and makes refactoring much safer.

## Why React + TypeScript?

Key benefits of using TypeScript in a React project:

- **Earlier bug detection**: misspelled prop names, wrong data types, or accessing properties on `undefined` show up right in your editor.
- **Accurate autocomplete**: your editor knows the exact props, events, and state available.
- **Living documentation**: type definitions on props and API responses make component contracts clear without guesswork.
- **Confident refactoring**: renaming a property or changing a data shape immediately highlights every affected component.


## Project Setup with Vite

Make sure Node.js (LTS 20+ recommended) is installed:

```bash
node -v
npm -v
```

Scaffold a new React + TypeScript project with Vite:

```bash
npm create vite@latest belajar-reactts -- --template react-ts
cd belajar-reactts
npm install
npm run dev
```

Once `npm run dev` is running, open the local URL printed in your terminal (typically `http://localhost:5173`).


## Project Structure and `tsconfig.json`

Default folder layout from the `react-ts` template:

```text
belajar-reactts/
├── index.html
├── package.json
├── tsconfig.json
├── tsconfig.app.json
├── vite.config.ts
└── src/
    ├── main.tsx
    ├── App.tsx
    └── App.css
```

Important details to know:

- **`.tsx` vs `.ts` extensions**: use `.tsx` for files containing JSX (React components), and `.ts` for plain TypeScript files (helpers, types, API clients).
- **`src/main.tsx`**: the entry point that renders `<App />` into the `#root` element in `index.html`.
- **`tsconfig.app.json`**: configures the TypeScript compiler, including `"strict": true` and `"jsx": "react-jsx"`.

Keep `"strict": true` enabled from day one so you get the full value of type checking.


## TSX and Your First Component

Modern React components are plain functions that return JSX. Example `src/App.tsx`:

```tsx
function Greeting() {
  const name: string = 'Tegar'
  const year: number = 2026

  return (
    <section>
      <h1>Hello, {name}!</h1>
      <p>Welcome to learning React + TypeScript in {year}.</p>
    </section>
  )
}

export default function App() {
  return (
    <main>
      <Greeting />
    </main>
  )
}
```

Core TSX rules:

- Component names **must start with a capital letter** (`Greeting`, not `greeting`).
- JavaScript/TypeScript expressions inside markup are wrapped in curly braces `{...}`.
- Some HTML attributes use camelCase in React, such as `className` (instead of `class`) and `htmlFor` (instead of `for`).
- Every component must return a single root element (or a Fragment `<>...</>`).


## Challenges

### Challenge 1: Create a Project and Profile Component

Create a Vite ReactTS project named `profil-reactts`, then build a `ProfileCard` component displaying your name, role, and learning status.

<details>
<summary>Show solution</summary>

Create the project:

```bash
npm create vite@latest profil-reactts -- --template react-ts
cd profil-reactts
npm install
npm run dev
```

Update `src/App.tsx`:

```tsx
function ProfileCard() {
  const name = 'Tegar Penemuan'
  const role = 'Fullstack Developer'
  const isLearning = true

  return (
    <article>
      <h2>{name}</h2>
      <p>Role: {role}</p>
      <p>Status: {isLearning ? 'Learning ReactTS' : 'Production ready'}</p>
    </article>
  )
}

export default function App() {
  return (
    <main>
      <ProfileCard />
    </main>
  )
}
```

</details>

### Challenge 2: Type Safety Experiment

Try declaring `const count: number = '10'` inside a component and observe the TypeScript error. Fix it so it compiles cleanly and displays `count * 2`.

<details>
<summary>Show solution</summary>

TypeScript rejects `'10'` because it is a `string`, not a `number`. Fixed version:

```tsx
function CounterPreview() {
  const count: number = 10

  return <p>Doubled value: {count * 2}</p>
}
```

</details>


## Summary

- ReactTS combines React's component model with TypeScript's static type safety.
- Use `npm create vite@latest my-app -- --template react-ts` for a fast setup.
- Use `.tsx` for files with JSX and `.ts` for non-JSX TypeScript code.
- Keep `"strict": true` enabled so bugs are caught directly in your editor.

Next: [Props, Type vs Interface, and Component Composition](/en/blog/reactts-dasar-02-props-komponen).
