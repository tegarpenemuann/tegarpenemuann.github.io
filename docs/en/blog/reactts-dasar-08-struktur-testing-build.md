---
title: "Project Structure, Optimization, Testing, and Production Build"
---

# Project Structure, Optimization, Testing, and Production Build

In the final part of this ReactTS series, we tie everything together for real-world projects: organizing folders for maintainability, knowing when to optimize renders, writing practical component tests with Vitest, and running type checks alongside production builds.

## Feature-Based Project Structure

For small apps, grouping by file type (`components/`, `hooks/`) is plenty. As features grow, a **feature-based** layout scales much better:

```text
src/
├── app/
│   ├── App.tsx
│   └── providers.tsx
├── components/        # Generic UI primitives (Button, Modal, Input)
├── hooks/             # Cross-feature hooks (useDebounce, useLocalStorage)
├── features/
│   ├── auth/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── api.ts
│   │   └── types.ts
│   └── tasks/
│       ├── components/
│       ├── api.ts
│       └── types.ts
└── lib/               # Helpers & config (httpClient, formatDate)
```

Guiding rule: keep files that change together close together.


## Render Optimization: `memo`, `useMemo`, and `useCallback`

React is already fast by default. Avoid wrapping everything in `useMemo` or `useCallback` blindly, since memoization adds memory and dependency-comparison overhead.

Use them deliberately when needed:

- **`useMemo`**: caches expensive calculations (e.g. filtering/sorting thousands of rows) or preserves object references passed to effect dependencies.
- **`useCallback`**: keeps callback function references stable when passed to child components wrapped in `React.memo`.
- **`React.memo`**: skips re-rendering a child component when its props haven't changed.

```tsx
import { memo, useCallback, useMemo, useState } from 'react'

type ItemRowProps = {
  title: string
  onSelect: (title: string) => void
}

const ItemRow = memo(function ItemRow({ title, onSelect }: ItemRowProps) {
  return (
    <li>
      <button type="button" onClick={() => onSelect(title)}>
        {title}
      </button>
    </li>
  )
})

export function SearchableList({ items }: { items: string[] }) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string | null>(null)

  const filtered = useMemo(
    () => items.filter((item) => item.toLowerCase().includes(query.toLowerCase())),
    [items, query]
  )

  const handleSelect = useCallback((title: string) => {
    setSelected(title)
  }, [])

  return (
    <div>
      <input value={query} onChange={(e) => setQuery(e.target.value)} />
      {selected && <p>Selected: {selected}</p>}
      <ul>
        {filtered.map((item) => (
          <ItemRow key={item} title={item} onSelect={handleSelect} />
        ))}
      </ul>
    </div>
  )
}
```

Always profile first with React DevTools Profiler before optimizing prematurely.


## Basic Testing with Vitest and React Testing Library

For Vite projects, **Vitest** + **React Testing Library** give fast tests focused on user behavior rather than internal implementation details:

```bash
npm install -D vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom
```

Simple example `Counter.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { StepCounter } from './StepCounter'

describe('StepCounter', () => {
  it('increments the count when +1 is clicked', async () => {
    const user = userEvent.setup()
    render(<StepCounter />)

    await user.click(screen.getByRole('button', { name: '+1' }))

    expect(screen.getByText('Value: 1')).toBeInTheDocument()
  })
})
```

Prefer accessible queries like `getByRole` and `getByLabelText` so your tests also verify semantic HTML.


## Type-Check, Lint, and Production Build

Keep in mind that Vite (`vite build`) transpiles TypeScript very quickly, but **does not perform full type-checking**. That is why the Vite ReactTS template runs `tsc -b` before `vite build`:

```json
{
  "scripts": {
    "dev": "vite",
    "typecheck": "tsc --noEmit",
    "build": "tsc -b && vite build",
    "preview": "vite preview"
  }
}
```

Pre-deployment verification flow:

```bash
npm run typecheck
npm run build
npm run preview
```

The production output lives in `dist/` as static bundled and minified assets ready to deploy to Vercel, Netlify, Cloudflare Pages, Nginx, or a Docker container.


## Challenges

### Challenge 1: Add a `typecheck` Script

Add a `typecheck` script to your ReactTS project's `package.json`, run it, and confirm it finishes with zero errors.

<details>
<summary>Show solution</summary>

In `package.json`:

```json
{
  "scripts": {
    "typecheck": "tsc --noEmit"
  }
}
```

Run:

```bash
npm run typecheck
```

Zero error output and exit code `0` confirm all types are valid.

</details>

### Challenge 2: Write a Component Behavior Test

Write a test verifying that clicking `Reset` on `StepCounter` returns the count to `0` after clicking `+1` twice.

<details>
<summary>Show solution</summary>

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { StepCounter } from './StepCounter'

it('resets the count back to 0 when Reset is clicked', async () => {
  const user = userEvent.setup()
  render(<StepCounter />)

  const addButton = screen.getByRole('button', { name: '+1' })
  await user.click(addButton)
  await user.click(addButton)
  expect(screen.getByText('Value: 2')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Reset' }))
  expect(screen.getByText('Value: 0')).toBeInTheDocument()
})
```

</details>


## Summary

- Feature-based folders keep growing ReactTS codebases easy to navigate.
- Apply `memo`, `useMemo`, and `useCallback` selectively when profiling justifies them.
- Test UI behavior from the user's perspective with Vitest and React Testing Library.
- Always run `tsc -b` / `tsc --noEmit` alongside `vite build` locally and in CI/CD.

Next: connect this frontend to our Go backend in [Integrating Go API: Axios Client, Typed DTOs, and Auto JWT Refresh Token](/en/blog/reactts-dasar-09-api-client-jwt-refresh).
