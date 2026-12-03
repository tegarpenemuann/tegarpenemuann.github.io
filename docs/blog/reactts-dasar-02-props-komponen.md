---
title: "Props, Type vs Interface, dan Komposisi Komponen"
---

# Props, Type vs Interface, dan Komposisi Komponen

Kekuatan utama React ada pada kemampuan memecah UI menjadi komponen-komponen kecil yang bisa dipakai ulang. Dengan TypeScript, kita mendefinisikan **kontrak props** secara eksplisit agar setiap komponen dipanggil dengan data yang tepat.

## Mengetik Props dengan `type` dan `interface`

Kamu bisa mendefinisikan bentuk props menggunakan `type` maupun `interface`:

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
      <small>{experienceYears} tahun pengalaman</small>
    </article>
  )
}

export default function App() {
  return <UserCard name="Tegar" role="Fullstack Developer" experienceYears={3} />
}
```

Kapan pakai `type` dan kapan `interface`?

- Keduanya bisa dipakai untuk bentuk objek props.
- `type` lebih fleksibel saat kamu butuh **union type** (misalnya `'primary' | 'secondary'`) atau kombinasi tipe.
- `interface` nyaman untuk bentuk objek yang sering di-`extends`.
- Yang terpenting: **konsisten** dalam satu proyek.


## Optional Props dan Default Value

Tambahkan tanda `?` untuk prop yang tidak wajib diisi, lalu beri nilai default saat destructuring:

```tsx
type BadgeProps = {
  label: string
  variant?: 'info' | 'success' | 'warning'
}

function Badge({ label, variant = 'info' }: BadgeProps) {
  return <span className={`badge badge-${variant}`}>{label}</span>
}
```

Dengan union literal `'info' | 'success' | 'warning'`, jika seseorang menulis `<Badge label="Baru" variant="danger" />`, TypeScript langsung memberi error karena `'danger'` tidak termasuk opsi yang diizinkan.


## Komposisi dengan `children` (`ReactNode`)

Untuk komponen pembungkus seperti `Card`, `Modal`, atau `Layout`, gunakan tipe `ReactNode` dari `react`:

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
    <Card title="Ringkasan Akun">
      <p>Status: Aktif</p>
      <button type="button">Kelola</button>
    </Card>
  )
}
```

`ReactNode` mencakup semua hal yang bisa di-render React: JSX, string, number, array, hingga `null`.


## Callback Props dan Discriminated Props

Komponen anak sering mengirim aksi balik ke induk lewat prop fungsi:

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

Untuk kasus di mana kombinasi props saling eksklusif (misalnya link vs button), gunakan **discriminated union**:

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


## Challenge

### Challenge 1: Komponen `Alert` dengan Variant

Buat komponen `Alert` yang menerima `title: string`, `message: string`, dan prop opsional `severity?: 'info' | 'success' | 'error'` dengan default `'info'`.

<details>
<summary>Lihat solusi</summary>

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

### Challenge 2: Komponen `Section` dengan `children` dan `footer` Opsional

Buat komponen `Section` yang menerima `heading: string`, `children: ReactNode`, dan `footer?: ReactNode`. Render `footer` hanya jika diisi.

<details>
<summary>Lihat solusi</summary>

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


## Ringkasan

- Props mendefinisikan kontrak data yang masuk ke komponen.
- Gunakan `?` untuk optional props dan beri nilai default saat destructuring.
- Gunakan `ReactNode` untuk prop `children` atau slot JSX lainnya.
- Union literal dan discriminated union menjaga kombinasi props tetap valid saat compile time.

Lanjut ke [State dengan useState dan Event Handling](/blog/reactts-dasar-03-state-event).
