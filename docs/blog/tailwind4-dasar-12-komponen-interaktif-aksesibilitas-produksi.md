---
title: "Komponen Interaktif (Modal & Toast), Debugging, Aksesibilitas, dan Optimasi Produksi"
---

# Komponen Interaktif (Modal & Toast), Debugging, Aksesibilitas, dan Optimasi Produksi

Di bagian penutup seri **Tailwind CSS v4** ini, kita melengkapi SaaS Dashboard kita secara langsung (*learning by doing*) dengan membangun **Modal Dialog** aksesibel dan **Toast Notification** memakai `starting:` dan `backdrop-blur-xs`, menghindari jebakan dynamic class saat debugging, memasang auto-sorting class Prettier, serta meninjau checklist aksesibilitas dan optimasi bundle produksi.

## 1. Membangun Modal Dialog Aksesibel (`src/components/ui/Modal.tsx`)

Kita memadukan overlay `fixed inset-0 bg-slate-950/50 backdrop-blur-xs`, animasi masuk murni CSS lewat **`starting:opacity-0 starting:scale-95`**, dan label `sr-only` pada tombol tutup:

```tsx
import { useEffect, type ReactNode } from 'react'
import { Button } from './Button'

type ModalProps = {
  open: boolean
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
}

export function Modal({ open, title, description, onClose, children }: ModalProps) {
  useEffect(() => {
    if (!open) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/55 p-4 backdrop-blur-xs transition-opacity duration-200 starting:opacity-0"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-line bg-card p-6 text-ink shadow-xl transition duration-200 starting:opacity-0 starting:scale-95 motion-reduce:transition-none"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="modal-title" className="text-lg font-semibold tracking-tight">
              {title}
            </h2>
            {description && (
              <p className="mt-1 text-sm text-muted">{description}</p>
            )}
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            <span className="sr-only">Tutup dialog</span>
            X
          </Button>
        </div>

        <div className="mt-5">{children}</div>
      </div>
    </div>
  )
}
```

## 2. Membangun Toast Notification Ringan (`src/components/ui/Toast.tsx`)

```tsx
import { cn } from '../../lib/cn'

type ToastProps = {
  message: string
  tone?: 'success' | 'error'
  onDismiss: () => void
}

const toneStyles = {
  success: 'border-emerald-500/30 bg-emerald-950/90 text-emerald-100',
  error: 'border-rose-500/30 bg-rose-950/90 text-rose-100'
} as const

export function Toast({ message, tone = 'success', onDismiss }: ToastProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'fixed right-4 bottom-4 z-50 flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg transition duration-200 starting:translate-y-2 starting:opacity-0',
        toneStyles[tone]
      )}
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        className="rounded-md px-1.5 py-0.5 text-xs opacity-75 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-white"
      >
        Tutup
      </button>
    </div>
  )
}
```

<TwPreview demo="modal-toast" caption="Preview Hasil Interaktif: Modal Dialog & Toast Notification" />

## 3. Debugging Jebakan Nomor 1: Dynamic Class Strings

Oxide Engine memindai source code secara **statis** (tidak mengeksekusi JavaScript). Jangan pernah memotong nama class ke dalam template literal dinamis!

```tsx
// SALAH! Scanner statis tidak pernah melihat string utuh "bg-emerald-500"
const cls = `bg-${color}-500`

// BENAR! Petakan ke string class yang utuh dan statis
const colorMap = {
  emerald: 'bg-emerald-500 text-white',
  amber: 'bg-amber-500 text-slate-950',
  rose: 'bg-rose-500 text-white'
} as const

const cls = colorMap[color]
```

Jika benar-benar ada class yang datang dari CMS/database (tidak tertulis di file kode), daftarkan eksplisit lewat **`@source inline(...)`** di `src/index.css`:

```css
@import "tailwindcss";
@source inline("bg-{emerald,amber,rose}-500");
```

## 4. Auto-Sorting Class dengan `prettier-plugin-tailwindcss`

Agar urutan class seragam di seluruh tim (layout -> spacing -> tipografi -> warna -> state), pasang plugin Prettier resmi:

```bash
npm install -D prettier prettier-plugin-tailwindcss
```

Tambahkan `.prettierrc`:

```json
{
  "plugins": ["prettier-plugin-tailwindcss"],
  "tailwindStylesheet": "./src/index.css",
  "tailwindFunctions": ["cn", "clsx"]
}
```

Opsi `tailwindStylesheet` menunjuk ke entry CSS Tailwind v4 kamu, dan `tailwindFunctions: ["cn"]` memastikan class di dalam helper `cn(...)` ikut terurut rapi!

## 5. Checklist Aksesibilitas & Build Produksi

- **Screen Reader Only (`sr-only`)**: selalu beri label teks tersembunyi untuk tombol ikon saja.
- **Keyboard Focus (`focus-visible:outline-2`)**: uji navigasi seluruh dashboard dan modal memakai tombol `Tab` + `Escape`.
- **Reduced Motion**: pasang `motion-reduce:transition-none` pada animasi besar.
- **Kontras Warna**: pastikan rasio kontras teks minimal WCAG AA (`4.5:1` teks normal, `3:1` teks besar) di Light Mode maupun Dark Mode.
- **Inspeksi Bundle Produksi**: jalankan `npm run build` dan cek ukuran file `.css` di `dist/assets/` (berkat on-demand generation + minifikasi Lightning CSS, aplikasi SaaS penuh umumnya hanya menghasilkan **6-15 KB CSS terkompresi gzip**!).

## Referensi Dokumentasi Resmi

- [Detecting Classes in Source Files (`@source inline`)](https://tailwindcss.com/docs/detecting-classes-in-source-files)
- [Automatic Class Sorting with Prettier (`prettier-plugin-tailwindcss`)](https://github.com/tailwindlabs/prettier-plugin-tailwindcss)
- [Screen Readers (`sr-only`)](https://tailwindcss.com/docs/display#screen-reader-only)

## Challenge

### Challenge 1: Perbaiki Kode Dynamic Badge Color Berikut

Ubah komponen yang rusak di bawah ini agar warna titik status selalu ter-generate oleh Tailwind CSS v4:

```tsx
export function StatusDot({ color }: { color: 'green' | 'red' | 'yellow' }) {
  return <span className={`inline-block size-2.5 rounded-full bg-${color}-500`} />
}
```

<details>
<summary>Lihat solusi</summary>

```tsx
const dotColors = {
  green: 'bg-emerald-500',
  red: 'bg-rose-500',
  yellow: 'bg-amber-500'
} as const

export function StatusDot({ color }: { color: keyof typeof dotColors }) {
  return <span className={`inline-block size-2.5 rounded-full ${dotColors[color]}`} />
}
```

</details>

### Challenge 2: Pasang Modal Konfirmasi Ekspor CSV di `DashboardPage`

Hubungkan komponen `Modal` dan `Toast` ke tombol `Ekspor CSV` di `DashboardPage` sehingga saat diklik muncul konfirmasi, dan saat dikonfirmasi muncul toast `"Laporan CSV berhasil diunduh"`.

<details>
<summary>Lihat solusi</summary>

```tsx
const [exportModalOpen, setExportModalOpen] = useState(false)
const [toastMsg, setToastMsg] = useState<string | null>(null)

function handleConfirmExport() {
  setExportModalOpen(false)
  setToastMsg('Laporan CSV berhasil diunduh')
}

// Di dalam JSX:
<Modal
  open={exportModalOpen}
  title="Ekspor Transaksi CSV"
  description="Unduh seluruh transaksi yang sedang tampil ke format CSV?"
  onClose={() => setExportModalOpen(false)}
>
  <div className="flex justify-end gap-2">
    <Button variant="secondary" onClick={() => setExportModalOpen(false)}>Batal</Button>
    <Button onClick={handleConfirmExport}>Unduh Sekarang</Button>
  </div>
</Modal>

{toastMsg && <Toast message={toastMsg} onDismiss={() => setToastMsg(null)} />}
```

</details>

## Ringkasan

- Memadukan `starting:`, `backdrop-blur-xs`, `sr-only`, dan event `Escape` menghasilkan komponen **Modal** dan **Toast** yang mulus sekaligus aksesibel.
- Selalu tulis nama class Tailwind secara utuh (pakai lookup map, bukan template literal terpotong) atau gunakan `@source inline(...)` untuk nilai dari CMS/database.
- Lengkapi workflow tim dengan **`prettier-plugin-tailwindcss`**, checklist aksesibilitas, dan audit ukuran bundle produksi via `npm run build`.
