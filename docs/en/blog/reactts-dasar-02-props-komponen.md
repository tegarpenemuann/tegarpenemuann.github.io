---
title: "Props, Type vs Interface, and Component Composition"
---

# Props, Type vs Interface, and Component Composition

React's real strength lies in breaking UIs into small, reusable components. With TypeScript, you define explicit **prop contracts** so every component is called with the exact data it expects.

## Typing Props with `type` and `interface`

You can define a component's prop shape with either `interface` or `type`:

```tsx
interface UserCardProps {
  name: string
  role: string
  experienceYears: number
}

function UserCard({ name, role, experienceYears }: UserCardProps) {
  return (
    <article>
      <h3>{name}</h3>
      <p>{role}</p>
      <small>{experienceYears} years of experience</small>
    </article>
  )
}

export default function App() {
  return <UserCard name="Tegar" role="Fullstack Developer" experienceYears={3} />
}
```

When should you use `type` vs `interface`?

- Both work well for object-shaped props.
- `type` is more flexible when you need **union types** (like `'primary' | 'secondary'`) or intersections.
- `interface` is ergonomic for object shapes meant to be extended with `extends`.
- Most importantly: stay **consistent** within a codebase.


## Optional Props and Default Values

Add `?` for optional props and provide default values during destructuring:

```tsx
type BadgeProps = {
  label: string
  variant?: 'info' | 'success' | 'warning'
}

function Badge({ label, variant = 'info' }: BadgeProps) {
  return <span className={`badge badge-${variant}`}>{label}</span>
}
```

With the literal union `'info' | 'success' | 'warning'`, writing `<Badge label="New" variant="danger" />` immediately triggers a compile-time error because `'danger'` is not an allowed option.


## Composition with `children` (`ReactNode`)

For wrapper components like `Card`, `Modal`, or `Layout`, type `children` with `ReactNode` from `react`:

```tsx
import type { ReactNode } from 'react'

type CardProps = {
  title: string
  children: ReactNode
}

function Card({ title, children }: CardProps) {
  return (
    <section className="card">
      <h2>{title}</h2>
      <div>{children}</div>
    </section>
  )
}

export default function App() {
  return (
    <Card title="Account Summary">
      <p>Status: Active</p>
      <button type="button">Manage</button>
    </Card>
  )
}
```

`ReactNode` accepts anything React can render: JSX elements, strings, numbers, arrays, and `null`.


## Callback Props and Discriminated Props

Child components commonly report user actions back to parents through callback props:

```tsx
type ActionButtonProps = {
  label: string
  disabled?: boolean
  onAction: (id: string) => void
  itemId: string
}

function ActionButton({ label, disabled = false, onAction, itemId }: ActionButtonProps) {
  return (
    <button type="button" disabled={disabled} onClick={() => onAction(itemId)}>
      {label}
    </button>
  )
}
```

When prop combinations are mutually exclusive (for example, rendering either an anchor link or a button), use a **discriminated union**:

```tsx
type LinkOrButtonProps =
  | { as: 'link'; href: string; label: string }
  | { as: 'button'; onClick: () => void; label: string }

function LinkOrButton(props: LinkOrButtonProps) {
  if (props.as === 'link') {
    return <a href={props.href}>{props.label}</a>
  }
  return (
    <button type="button" onClick={props.onClick}>
      {props.label}
    </button>
  )
}
```


## Challenges

### Challenge 1: `Alert` Component with Variants

Build an `Alert` component accepting `title: string`, `message: string`, and an optional `severity?: 'info' | 'success' | 'error'` defaulting to `'info'`.

<details>
<summary>Show solution</summary>

```tsx
type AlertProps = {
  title: string
  message: string
  severity?: 'info' | 'success' | 'error'
}

function Alert({ title, message, severity = 'info' }: AlertProps) {
  return (
    <div role="alert" className={`alert alert-${severity}`}>
      <strong>{title}</strong>
      <p>{message}</p>
    </div>
  )
}
```

</details>

### Challenge 2: `Section` Component with `children` and Optional `footer`

Create a `Section` component accepting `heading: string`, `children: ReactNode`, and `footer?: ReactNode`. Render `footer` only when provided.

<details>
<summary>Show solution</summary>

```tsx
import type { ReactNode } from 'react'

type SectionProps = {
  heading: string
  children: ReactNode
  footer?: ReactNode
}

function Section({ heading, children, footer }: SectionProps) {
  return (
    <section>
      <h2>{heading}</h2>
      <div>{children}</div>
      {footer && <footer>{footer}</footer>}
    </section>
  )
}
```

</details>


## Summary

- Props define the data contract passed into a component.
- Use `?` for optional props and assign defaults when destructuring.
- Use `ReactNode` for `children` or other JSX slot props.
- Literal unions and discriminated unions keep prop combinations valid at compile time.

Next: [State with useState and Event Handling](/en/blog/reactts-dasar-03-state-event).
