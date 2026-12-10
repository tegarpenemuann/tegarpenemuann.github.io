<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

type DemoName =
  | 'oxide-card'
  | 'boxmodel-lab'
  | 'flexbox-lab'
  | 'grid-lab'
  | 'position-lab'
  | 'visual-lab'
  | 'interactive-states'
  | 'theme-dark-mode'
  | 'ui-kit'
  | 'form-lab'
  | 'saas-dashboard'
  | 'modal-toast'

const props = withDefaults(
  defineProps<{
    demo: DemoName
    lang?: 'id' | 'en'
    caption?: string
  }>(),
  {
    lang: 'id',
    caption: ''
  }
)

const isEn = computed(() => props.lang === 'en')
const badgeLabel = computed(() => (isEn.value ? 'Interactive Lab' : 'Playground Live'))

// 1. Oxide card
const started = ref(false)

// 2. Box Model & Spacing Lab
const boxPad = ref<number>(6) // p-2, p-4, p-6, p-8
const boxGap = ref<number>(4) // gap-2, gap-4, gap-6
const boxRadius = ref<'rounded-none' | 'rounded-lg' | 'rounded-2xl' | 'rounded-full'>('rounded-2xl')
const boxRadiusPx = computed(() => {
  const map = { 'rounded-none': '0px', 'rounded-lg': '8px', 'rounded-2xl': '16px', 'rounded-full': '9999px' }
  return map[boxRadius.value]
})
const boxClassPreview = computed(() => `p-${boxPad.value} gap-${boxGap.value} ${boxRadius.value}`)

// 3. Flexbox Playground
const flexDir = ref<'flex-row' | 'flex-row-reverse' | 'flex-col'>('flex-row')
const flexJustify = ref<
  'justify-start' | 'justify-center' | 'justify-end' | 'justify-between' | 'justify-around' | 'justify-evenly'
>('justify-between')
const flexItems = ref<'items-start' | 'items-center' | 'items-end' | 'items-stretch'>('items-center')
const flexWrap = ref<'flex-nowrap' | 'flex-wrap'>('flex-wrap')
const flexGrowMid = ref(false)

const flexContainerStyle = computed(() => {
  const dirMap = { 'flex-row': 'row', 'flex-row-reverse': 'row-reverse', 'flex-col': 'column' } as const
  const jMap = {
    'justify-start': 'flex-start',
    'justify-center': 'center',
    'justify-end': 'flex-end',
    'justify-between': 'space-between',
    'justify-around': 'space-around',
    'justify-evenly': 'space-evenly'
  } as const
  const iMap = {
    'items-start': 'flex-start',
    'items-center': 'center',
    'items-end': 'flex-end',
    'items-stretch': 'stretch'
  } as const
  return {
    display: 'flex',
    flexDirection: dirMap[flexDir.value],
    justifyContent: jMap[flexJustify.value],
    alignItems: iMap[flexItems.value],
    flexWrap: flexWrap.value === 'flex-wrap' ? ('wrap' as const) : ('nowrap' as const),
    gap: '10px',
    minHeight: '148px'
  }
})

const flexClassString = computed(
  () => `flex ${flexDir.value} ${flexJustify.value} ${flexItems.value} ${flexWrap.value} gap-2.5`
)

// 4. Grid + Bento + Container Query Lab
const gridCols = ref<2 | 3 | 4>(3)
const gridBento = ref(true)
const containerWidth = ref(460)

// 5. Positioning & Sticky Lab
const badgePos = ref<'top-2 right-2' | 'top-2 left-2' | 'bottom-2 right-2' | '-top-2 -right-2'>('-top-2 -right-2')
const badgePosStyle = computed(() => {
  const map: Record<string, Record<string, string>> = {
    'top-2 right-2': { top: '8px', right: '8px' },
    'top-2 left-2': { top: '8px', left: '8px' },
    'bottom-2 right-2': { bottom: '8px', right: '8px' },
    '-top-2 -right-2': { top: '-8px', right: '-8px' }
  }
  return map[badgePos.value]
})

// 6. Visual Lab (Gradients, Shadows, Radius)
const gradKind = ref<'linear-r' | 'linear-135' | 'radial' | 'conic'>('linear-135')
const shadowLevel = ref<'shadow-xs' | 'shadow-md' | 'shadow-xl' | 'shadow-colored'>('shadow-colored')
const gradStyle = computed(() => {
  const bgMap = {
    'linear-r': 'linear-gradient(to right, oklch(0.55 0.22 264), oklch(0.62 0.19 210))',
    'linear-135': 'linear-gradient(135deg, oklch(0.51 0.23 276), oklch(0.54 0.24 293), oklch(0.59 0.26 322))',
    radial: 'radial-gradient(circle at top left, oklch(0.68 0.20 190), oklch(0.45 0.22 264))',
    conic: 'conic-gradient(from 45deg, oklch(0.55 0.22 264), oklch(0.62 0.22 320), oklch(0.65 0.20 160), oklch(0.55 0.22 264))'
  }
  const shMap = {
    'shadow-xs': '0 1px 2px rgba(15, 23, 42, 0.08)',
    'shadow-md': '0 6px 14px -3px rgba(15, 23, 42, 0.18)',
    'shadow-xl': '0 20px 25px -5px rgba(15, 23, 42, 0.28)',
    'shadow-colored': '0 14px 28px -6px rgba(99, 102, 241, 0.55)'
  }
  return { background: bgMap[gradKind.value], boxShadow: shMap[shadowLevel.value] }
})

const gradClassLabel = computed(() => {
  const map = {
    'linear-r': 'bg-linear-to-r from-indigo-600 to-sky-500',
    'linear-135': 'bg-linear-135 from-indigo-600 via-violet-600 to-fuchsia-600',
    radial: 'bg-radial-[at_top_left] from-teal-400 to-indigo-700',
    conic: 'bg-conic/decreasing from-indigo-600 via-fuchsia-500 to-indigo-600'
  }
  const sh = shadowLevel.value === 'shadow-colored' ? 'shadow-xl shadow-indigo-500/40' : shadowLevel.value
  return `${map[gradKind.value]} ${sh}`
})

// 7. Interactive States
const selectedPlan = ref<'starter' | 'pro'>('pro')
const emailInput = ref('budi@')
const emailInvalid = computed(
  () => emailInput.value.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput.value)
)

// 8. Theme & Dark Mode + Brand Swatch
const previewDark = ref(false)
const brandHue = ref<'indigo' | 'emerald' | 'rose'>('indigo')
const brandColors = computed(() => {
  const map = {
    indigo: { c500: 'oklch(0.60 0.21 264)', c600: 'oklch(0.52 0.22 264)' },
    emerald: { c500: 'oklch(0.66 0.17 162)', c600: 'oklch(0.56 0.17 162)' },
    rose: { c500: 'oklch(0.62 0.22 15)', c600: 'oklch(0.54 0.22 15)' }
  }
  return map[brandHue.value]
})

// 9. UI Kit
const lastClickedBtn = ref('')

// 10. Modern Form Playground
const notifEnabled = ref(true)
const floatName = ref('Tegar Penemuan')
const chosenFileName = ref('')
function handleFilePick(e: Event) {
  const input = e.target as HTMLInputElement
  chosenFileName.value = input.files?.[0]?.name || ''
}

// 11. Live SaaS Dashboard
const dashDark = ref(false)
const dashFilter = ref<'all' | 'paid' | 'pending'>('all')
const dashQuery = ref('')
const dashOrders = computed(() => [
  { id: 'INV-2041', customer: 'Alya Putri', plan: 'Pro Annual', amount: isEn.value ? '$299.00' : 'Rp 2.990.000', status: 'paid' as const },
  { id: 'INV-2042', customer: 'Bima Sakti', plan: 'Team Monthly', amount: isEn.value ? '$79.00' : 'Rp 799.000', status: 'pending' as const },
  { id: 'INV-2043', customer: 'Citra Dewi', plan: 'Pro Monthly', amount: isEn.value ? '$29.00' : 'Rp 299.000', status: 'paid' as const },
  { id: 'INV-2044', customer: 'Dimas Pratama', plan: 'Enterprise', amount: isEn.value ? '$850.00' : 'Rp 8.500.000', status: 'paid' as const }
])
const filteredDashOrders = computed(() =>
  dashOrders.value.filter((item) => {
    const matchStatus = dashFilter.value === 'all' || item.status === dashFilter.value
    const q = dashQuery.value.trim().toLowerCase()
    const matchQuery = !q || item.customer.toLowerCase().includes(q) || item.id.toLowerCase().includes(q)
    return matchStatus && matchQuery
  })
)

// 12. Modal & Toast
const modalOpen = ref(false)
const toastMsg = ref('')
let toastTimer: ReturnType<typeof setTimeout> | null = null

function triggerConfirmExport() {
  modalOpen.value = false
  toastMsg.value = isEn.value ? 'CSV report downloaded!' : 'Laporan CSV berhasil diunduh!'
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastMsg.value = ''
  }, 4000)
}

function handleEsc(e: KeyboardEvent) {
  if (e.key === 'Escape' && modalOpen.value) {
    modalOpen.value = false
  }
}

onMounted(() => window.addEventListener('keydown', handleEsc))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleEsc)
  if (toastTimer) clearTimeout(toastTimer)
})
</script>

<template>
  <figure class="vp-raw twp-shell">
    <div class="twp-bar">
      <div class="twp-dots" aria-hidden="true">
        <span class="twp-dot twp-dot-r" />
        <span class="twp-dot twp-dot-y" />
        <span class="twp-dot twp-dot-g" />
      </div>
      <span class="twp-title">{{ caption || badgeLabel }}</span>
      <span class="twp-tag">Tailwind v4</span>
    </div>

    <!-- 1. OXIDE CARD -->
    <div v-if="demo === 'oxide-card'" class="twp-stage twp-stage-dark">
      <section class="twp-oxide-card">
        <span class="twp-oxide-badge">Tailwind CSS v4</span>
        <h3 class="twp-oxide-h1">
          {{ isEn ? 'Hello from the Oxide Engine!' : 'Halo dari Oxide Engine!' }}
        </h3>
        <p class="twp-oxide-p">
          {{
            isEn
              ? 'One-line CSS setup, automatic class detection, and instant rebuilds in milliseconds.'
              : 'Setup satu baris CSS, deteksi class otomatis, dan rebuild instan dalam milidetik.'
          }}
        </p>
        <button type="button" class="twp-oxide-btn" @click="started = !started">
          {{ started ? (isEn ? 'Ready to build!' : 'Siap praktik!') : (isEn ? 'Start Learning' : 'Mulai Belajar') }}
        </button>
      </section>
    </div>

    <!-- 2. BOX MODEL & SPACING LAB -->
    <div v-else-if="demo === 'boxmodel-lab'" class="twp-stage twp-stage-light">
      <div class="twp-ctrl-panel">
        <div class="twp-ctrl-group">
          <span class="twp-ctrl-lbl">Padding:</span>
          <button
            v-for="p in [2, 4, 6, 8]"
            :key="p"
            type="button"
            class="twp-pill-btn"
            :class="{ 'is-on': boxPad === p }"
            @click="boxPad = p"
          >
            p-{{ p }} ({{ p * 4 }}px)
          </button>
        </div>
        <div class="twp-ctrl-group">
          <span class="twp-ctrl-lbl">Gap:</span>
          <button
            v-for="g in [2, 4, 6]"
            :key="g"
            type="button"
            class="twp-pill-btn"
            :class="{ 'is-on': boxGap === g }"
            @click="boxGap = g"
          >
            gap-{{ g }}
          </button>
        </div>
        <div class="twp-ctrl-group">
          <span class="twp-ctrl-lbl">Radius:</span>
          <button
            v-for="r in (['rounded-none', 'rounded-lg', 'rounded-2xl', 'rounded-full'] as const)"
            :key="r"
            type="button"
            class="twp-pill-btn"
            :class="{ 'is-on': boxRadius === r }"
            @click="boxRadius = r"
          >
            {{ r }}
          </button>
        </div>
      </div>

      <div class="twp-box-canvas">
        <div
          class="twp-box-outer"
          :style="{ padding: boxPad * 4 + 'px', gap: boxGap * 4 + 'px', borderRadius: boxRadiusPx }"
        >
          <div class="twp-box-item">Item 1</div>
          <div class="twp-box-item">Item 2</div>
          <div class="twp-box-item">Item 3</div>
        </div>
      </div>
      <div class="twp-code-strip">className="flex {{ boxClassPreview }}"</div>
    </div>

    <!-- 3. FLEXBOX INTERACTIVE PLAYGROUND -->
    <div v-else-if="demo === 'flexbox-lab'" class="twp-stage twp-stage-light">
      <div class="twp-ctrl-panel">
        <div class="twp-ctrl-group">
          <span class="twp-ctrl-lbl">Direction:</span>
          <button
            v-for="d in (['flex-row', 'flex-row-reverse', 'flex-col'] as const)"
            :key="d"
            type="button"
            class="twp-pill-btn"
            :class="{ 'is-on': flexDir === d }"
            @click="flexDir = d"
          >
            {{ d }}
          </button>
        </div>

        <div class="twp-ctrl-group">
          <span class="twp-ctrl-lbl">Justify:</span>
          <button
            v-for="j in (['justify-start', 'justify-center', 'justify-end', 'justify-between', 'justify-around', 'justify-evenly'] as const)"
            :key="j"
            type="button"
            class="twp-pill-btn"
            :class="{ 'is-on': flexJustify === j }"
            @click="flexJustify = j"
          >
            {{ j }}
          </button>
        </div>

        <div class="twp-ctrl-group">
          <span class="twp-ctrl-lbl">Align:</span>
          <button
            v-for="i in (['items-start', 'items-center', 'items-end', 'items-stretch'] as const)"
            :key="i"
            type="button"
            class="twp-pill-btn"
            :class="{ 'is-on': flexItems === i }"
            @click="flexItems = i"
          >
            {{ i }}
          </button>
        </div>

        <div class="twp-ctrl-group">
          <span class="twp-ctrl-lbl">Options:</span>
          <button
            type="button"
            class="twp-pill-btn"
            :class="{ 'is-on': flexWrap === 'flex-wrap' }"
            @click="flexWrap = flexWrap === 'flex-wrap' ? 'flex-nowrap' : 'flex-wrap'"
          >
            {{ flexWrap }}
          </button>
          <button
            type="button"
            class="twp-pill-btn"
            :class="{ 'is-on': flexGrowMid }"
            @click="flexGrowMid = !flexGrowMid"
          >
            {{ isEn ? 'Box 2: flex-1' : 'Box 2: flex-1 (melebar)' }}
          </button>
        </div>
      </div>

      <div class="twp-flex-arena" :style="flexContainerStyle">
        <div class="twp-flex-box twp-fb-1">01</div>
        <div class="twp-flex-box twp-fb-2" :style="flexGrowMid ? { flex: '1 1 0%' } : {}">
          02 {{ flexGrowMid ? '(flex-1)' : '' }}
        </div>
        <div class="twp-flex-box twp-fb-3">03</div>
      </div>
      <div class="twp-code-strip">className="{{ flexClassString }}"</div>
    </div>

    <!-- 4. GRID + BENTO + CONTAINER QUERY LAB -->
    <div v-else-if="demo === 'grid-lab'" class="twp-stage twp-stage-light">
      <div class="twp-ctrl-panel">
        <div class="twp-ctrl-group">
          <span class="twp-ctrl-lbl">Grid Columns:</span>
          <button
            v-for="c in ([2, 3, 4] as const)"
            :key="c"
            type="button"
            class="twp-pill-btn"
            :class="{ 'is-on': gridCols === c }"
            @click="gridCols = c"
          >
            grid-cols-{{ c }}
          </button>
          <button
            type="button"
            class="twp-pill-btn"
            :class="{ 'is-on': gridBento }"
            @click="gridBento = !gridBento"
          >
            {{ gridBento ? 'Bento: col-span-2 ON' : 'Bento: OFF' }}
          </button>
        </div>
      </div>

      <div
        class="twp-grid-arena"
        :style="{ gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))` }"
      >
        <div class="twp-gcell twp-gcell-hero" :style="gridBento ? { gridColumn: 'span 2 / span 2' } : {}">
          {{ gridBento ? 'Hero (col-span-2)' : 'Cell 1' }}
        </div>
        <div class="twp-gcell">Cell 2</div>
        <div class="twp-gcell">Cell 3</div>
        <div class="twp-gcell">Cell 4</div>
        <div class="twp-gcell">Cell 5</div>
      </div>

      <div class="twp-cq-controls" style="margin-top: 18px">
        <label for="twp-cq-range" class="twp-cq-label">
          {{ isEn ? 'Container Query width:' : 'Geser lebar @container/card:' }}
          <strong>{{ containerWidth }}px</strong>
          <span class="twp-cq-mode">({{ containerWidth >= 400 ? '@md/card:flex-row' : 'flex-col' }})</span>
        </label>
        <input id="twp-cq-range" v-model.number="containerWidth" type="range" min="240" max="560" step="10" class="twp-cq-slider" />
      </div>

      <div class="twp-cq-wrap" :style="{ maxWidth: containerWidth + 'px' }">
        <div class="twp-cq-card">
          <div class="twp-cq-inner">
            <div class="twp-cq-thumb" aria-hidden="true">75%</div>
            <div class="twp-cq-body">
              <h3 class="twp-cq-name">Mechanical Keyboard 75%</h3>
              <p class="twp-cq-desc">
                {{ isEn ? 'Hot-swappable switches with CNC aluminum body.' : 'Hot-swappable switch dengan casing aluminium CNC.' }}
              </p>
              <p class="twp-cq-price">{{ isEn ? '$79.00' : 'Rp 750.000' }}</p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 5. POSITIONING & STICKY LAB -->
    <div v-else-if="demo === 'position-lab'" class="twp-stage twp-stage-light">
      <div class="twp-inter-grid">
        <div>
          <p class="twp-mini-heading">
            {{ isEn ? '1. relative + absolute badge positioner:' : '1. Klik posisi badge (relative + absolute):' }}
          </p>
          <div class="twp-ctrl-group" style="margin-bottom: 12px">
            <button
              v-for="pos in (['top-2 left-2', 'top-2 right-2', 'bottom-2 right-2', '-top-2 -right-2'] as const)"
              :key="pos"
              type="button"
              class="twp-pill-btn"
              :class="{ 'is-on': badgePos === pos }"
              @click="badgePos = pos"
            >
              {{ pos }}
            </button>
          </div>
          <div class="twp-pos-card">
            <span class="twp-pos-badge" :style="badgePosStyle">NEW</span>
            <p class="twp-pos-title">relative parent card</p>
            <p class="twp-pos-sub">badge: absolute {{ badgePos }}</p>
          </div>
        </div>

        <div>
          <p class="twp-mini-heading">
            {{ isEn ? '2. Scroll inside to test sticky top-0:' : '2. Scroll kotak ini untuk uji sticky top-0:' }}
          </p>
          <div class="twp-sticky-box">
            <div class="twp-sticky-head">A - Sticky Header</div>
            <div class="twp-sticky-row">Alya Putri</div>
            <div class="twp-sticky-row">Andi Pratama</div>
            <div class="twp-sticky-row">Arman Wijaya</div>
            <div class="twp-sticky-head">B - Sticky Header</div>
            <div class="twp-sticky-row">Bima Sakti</div>
            <div class="twp-sticky-row">Budi Santoso</div>
            <div class="twp-sticky-row">Bagas Kara</div>
            <div class="twp-sticky-head">C - Sticky Header</div>
            <div class="twp-sticky-row">Citra Dewi</div>
            <div class="twp-sticky-row">Cahya Nugraha</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 6. VISUAL LAB (GRADIENTS, SHADOWS, OKLCH) -->
    <div v-else-if="demo === 'visual-lab'" class="twp-stage twp-stage-light">
      <div class="twp-ctrl-panel">
        <div class="twp-ctrl-group">
          <span class="twp-ctrl-lbl">Gradient:</span>
          <button
            v-for="g in (['linear-r', 'linear-135', 'radial', 'conic'] as const)"
            :key="g"
            type="button"
            class="twp-pill-btn"
            :class="{ 'is-on': gradKind === g }"
            @click="gradKind = g"
          >
            bg-{{ g }}
          </button>
        </div>
        <div class="twp-ctrl-group">
          <span class="twp-ctrl-lbl">Shadow:</span>
          <button
            v-for="s in (['shadow-xs', 'shadow-md', 'shadow-xl', 'shadow-colored'] as const)"
            :key="s"
            type="button"
            class="twp-pill-btn"
            :class="{ 'is-on': shadowLevel === s }"
            @click="shadowLevel = s"
          >
            {{ s === 'shadow-colored' ? 'shadow-indigo-500/40' : s }}
          </button>
        </div>
      </div>

      <div class="twp-visual-card" :style="gradStyle">
        <p class="twp-grad-label">{{ isEn ? 'Monthly Revenue (OKLCH)' : 'Total Pendapatan Bulan Ini (OKLCH)' }}</p>
        <p class="twp-grad-val">{{ isEn ? '$148,500' : 'Rp 148.500.000' }}</p>
      </div>
      <div class="twp-code-strip">className="{{ gradClassLabel }}"</div>
    </div>

    <!-- 7. INTERACTIVE STATES -->
    <div v-else-if="demo === 'interactive-states'" class="twp-stage twp-stage-light">
      <div class="twp-inter-grid">
        <div class="twp-inter-col">
          <p class="twp-mini-heading">
            {{ isEn ? '1. Parent styling via has-checked:' : '1. Styling parent dengan has-checked:' }}
          </p>
          <label class="twp-radio-card" :class="{ 'is-checked': selectedPlan === 'starter' }">
            <div>
              <p class="twp-radio-title">Starter Plan</p>
              <p class="twp-radio-sub">{{ isEn ? 'Up to 3 projects' : 'Hingga 3 proyek' }}</p>
            </div>
            <input v-model="selectedPlan" type="radio" value="starter" class="twp-radio-input" />
          </label>
          <label class="twp-radio-card" :class="{ 'is-checked': selectedPlan === 'pro' }">
            <div>
              <p class="twp-radio-title">Pro Plan</p>
              <p class="twp-radio-sub">{{ isEn ? 'Unlimited projects & team seats' : 'Tak terbatas proyek & anggota tim' }}</p>
            </div>
            <input v-model="selectedPlan" type="radio" value="pro" class="twp-radio-input" />
          </label>

          <p class="twp-mini-heading" style="margin-top: 12px">
            {{ isEn ? '2. Pure CSS peer validation:' : '2. Validasi input dengan peer:' }}
          </p>
          <input
            v-model="emailInput"
            type="email"
            placeholder="nama@domain.com"
            class="twp-peer-input"
            :class="{ 'is-invalid': emailInvalid }"
          />
          <p class="twp-peer-msg" :class="{ 'is-visible': emailInvalid }">
            {{ isEn ? 'Please enter a valid email address.' : 'Masukkan alamat email yang valid.' }}
          </p>
        </div>

        <div class="twp-inter-col">
          <p class="twp-mini-heading">
            {{ isEn ? '3. Group hover & 3D Transform (hover cards):' : '3. Group hover & 3D Transform (arahkan kursor):' }}
          </p>
          <a href="#interactive" class="twp-group-card" @click.prevent>
            <div>
              <p class="twp-group-title">{{ isEn ? 'View Monthly Report' : 'Lihat Laporan Bulanan' }}</p>
              <p class="twp-group-sub">{{ isEn ? 'Download Q4 performance summary' : 'Unduh ringkasan performa Q4' }}</p>
            </div>
            <span class="twp-group-arrow">-&gt;</span>
          </a>

          <div class="twp-3d-scene">
            <div class="twp-3d-card">
              <p class="twp-3d-kicker">Member Card</p>
              <p class="twp-3d-name">Tegar Penemuan</p>
              <p class="twp-3d-hint">{{ isEn ? 'Hover for rotate-x-6 -rotate-y-6' : 'Hover untuk efek 3D tilt' }}</p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 8. @THEME + DARK MODE + BRAND SWITCHER -->
    <div
      v-else-if="demo === 'theme-dark-mode'"
      class="twp-stage twp-sem-root"
      :class="{ 'twp-sem-dark': previewDark }"
      :style="{ '--twp-brand-500': brandColors.c500, '--twp-brand-600': brandColors.c600 }"
    >
      <div class="twp-sem-card">
        <div class="twp-sem-top">
          <div>
            <span class="twp-sem-pill">@theme inline</span>
            <h3 class="twp-sem-title">
              {{ isEn ? 'Runtime OKLCH Brand & Dark Mode' : 'Token OKLCH Runtime & Dark Mode' }}
            </h3>
          </div>
          <button type="button" class="twp-sem-toggle" @click="previewDark = !previewDark">
            {{ previewDark ? (isEn ? 'Light Mode' : 'Mode Terang') : (isEn ? 'Dark Mode' : 'Mode Gelap') }}
          </button>
        </div>
        <p class="twp-sem-desc">
          {{
            isEn
              ? 'Switch brand token or Dark Mode to see semantic utilities update immediately.'
              : 'Ganti warna brand atau Dark Mode untuk melihat utility semantik berubah instan.'
          }}
        </p>
        <div class="twp-ctrl-group" style="margin-top: 14px">
          <button
            v-for="b in (['indigo', 'emerald', 'rose'] as const)"
            :key="b"
            type="button"
            class="twp-pill-btn"
            :class="{ 'is-on': brandHue === b }"
            @click="brandHue = b"
          >
            brand: {{ b }}
          </button>
          <button type="button" class="twp-brand-cta">
            {{ isEn ? 'Brand CTA' : 'Tombol Brand' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 9. UI KIT -->
    <div v-else-if="demo === 'ui-kit'" class="twp-stage twp-stage-light">
      <div class="twp-uikit-stack">
        <div>
          <p class="twp-mini-heading">Button Variants (variantStyles + cn())</p>
          <div class="twp-btn-row">
            <button type="button" class="twp-btn twp-btn-primary" @click="lastClickedBtn = 'primary'">Primary</button>
            <button type="button" class="twp-btn twp-btn-secondary" @click="lastClickedBtn = 'secondary'">Secondary</button>
            <button type="button" class="twp-btn twp-btn-ghost" @click="lastClickedBtn = 'ghost'">Ghost</button>
            <button type="button" class="twp-btn twp-btn-danger" @click="lastClickedBtn = 'danger'">Danger</button>
            <button type="button" class="twp-btn twp-btn-primary" disabled>Disabled</button>
          </div>
        </div>

        <div>
          <p class="twp-mini-heading">Badge Status Variants</p>
          <div class="twp-btn-row">
            <span class="twp-badge twp-badge-success">{{ isEn ? 'Paid' : 'Lunas' }}</span>
            <span class="twp-badge twp-badge-warning">Pending</span>
            <span class="twp-badge twp-badge-neutral">Draft</span>
          </div>
        </div>

        <p v-if="lastClickedBtn" class="twp-uikit-status">
          {{ isEn ? 'Clicked variant:' : 'Varian diklik:' }} <code>{{ lastClickedBtn }}</code>
        </p>
      </div>
    </div>

    <!-- 10. MODERN FORM LAB -->
    <div v-else-if="demo === 'form-lab'" class="twp-stage twp-stage-light">
      <div class="twp-form-card">
        <div class="twp-float-wrap">
          <input
            id="twp-float-name"
            v-model="floatName"
            type="text"
            placeholder=" "
            class="twp-float-input"
          />
          <label for="twp-float-name" class="twp-float-label">
            {{ isEn ? 'Full Name (Floating Label)' : 'Nama Lengkap (Floating Label)' }}
          </label>
        </div>

        <label class="twp-switch-row">
          <div>
            <p class="twp-radio-title">{{ isEn ? 'Email Notifications' : 'Notifikasi Email' }}</p>
            <p class="twp-radio-sub">
              {{ notifEnabled ? (isEn ? 'Enabled (peer-checked:translate-x-5)' : 'Aktif (peer-checked:translate-x-5)') : (isEn ? 'Disabled' : 'Nonaktif') }}
            </p>
          </div>
          <span class="twp-switch" :class="{ 'is-on': notifEnabled }">
            <input v-model="notifEnabled" type="checkbox" class="twp-sr" />
            <span class="twp-switch-knob" />
          </span>
        </label>

        <div>
          <label class="twp-mini-heading" style="display: block">
            {{ isEn ? 'Styled File Input (file:* variant):' : 'Input File Kustom (variant file:*):' }}
          </label>
          <input type="file" class="twp-file-input" @change="handleFilePick" />
          <p v-if="chosenFileName" class="twp-file-picked">{{ chosenFileName }}</p>
        </div>
      </div>
    </div>

    <!-- 11. SAAS ANALYTICS DASHBOARD -->
    <div v-else-if="demo === 'saas-dashboard'" class="twp-dash-wrap twp-sem-root" :class="{ 'twp-sem-dark': dashDark }">
      <aside class="twp-dash-side">
        <div class="twp-dash-brand">
          <div class="twp-dash-logo">SA</div>
          <div>
            <p class="twp-dash-bname">SaaS Analytics</p>
            <p class="twp-dash-bsub">Tailwind v4 UI</p>
          </div>
        </div>
        <nav class="twp-dash-nav">
          <span class="twp-dash-link is-active">Overview</span>
          <span class="twp-dash-link">{{ isEn ? 'Transactions' : 'Transaksi' }}</span>
          <span class="twp-dash-link">{{ isEn ? 'Customers' : 'Pelanggan' }}</span>
          <span class="twp-dash-link">{{ isEn ? 'Settings' : 'Pengaturan' }}</span>
        </nav>
      </aside>

      <div class="twp-dash-main">
        <header class="twp-dash-header">
          <strong class="twp-dash-htitle">{{ isEn ? 'Performance Overview' : 'Ringkasan Performa' }}</strong>
          <button type="button" class="twp-btn twp-btn-secondary twp-btn-sm" @click="dashDark = !dashDark">
            {{ dashDark ? (isEn ? 'Light' : 'Terang') : (isEn ? 'Dark' : 'Gelap') }}
          </button>
        </header>

        <div class="twp-dash-body">
          <div class="twp-kpi-grid">
            <div class="twp-kpi">
              <p class="twp-kpi-label">{{ isEn ? 'Monthly MRR' : 'MRR Bulan Ini' }}</p>
              <div class="twp-kpi-row">
                <span class="twp-kpi-val">{{ isEn ? '$148.5k' : 'Rp 148,5 Jt' }}</span>
                <span class="twp-badge twp-badge-success">+14.2%</span>
              </div>
            </div>
            <div class="twp-kpi">
              <p class="twp-kpi-label">{{ isEn ? 'Active Users' : 'Pelanggan Aktif' }}</p>
              <div class="twp-kpi-row">
                <span class="twp-kpi-val">1,284</span>
                <span class="twp-badge twp-badge-success">+8.4%</span>
              </div>
            </div>
            <div class="twp-kpi">
              <p class="twp-kpi-label">Churn Rate</p>
              <div class="twp-kpi-row">
                <span class="twp-kpi-val">1.18%</span>
                <span class="twp-badge twp-badge-warning">+0.2%</span>
              </div>
            </div>
          </div>

          <div class="twp-table-card">
            <div class="twp-table-tools">
              <div class="twp-btn-row">
                <button
                  type="button"
                  class="twp-btn twp-btn-sm"
                  :class="dashFilter === 'all' ? 'twp-btn-primary' : 'twp-btn-ghost'"
                  @click="dashFilter = 'all'"
                >
                  {{ isEn ? 'All' : 'Semua' }}
                </button>
                <button
                  type="button"
                  class="twp-btn twp-btn-sm"
                  :class="dashFilter === 'paid' ? 'twp-btn-primary' : 'twp-btn-ghost'"
                  @click="dashFilter = 'paid'"
                >
                  {{ isEn ? 'Paid' : 'Lunas' }}
                </button>
                <button
                  type="button"
                  class="twp-btn twp-btn-sm"
                  :class="dashFilter === 'pending' ? 'twp-btn-primary' : 'twp-btn-ghost'"
                  @click="dashFilter = 'pending'"
                >
                  Pending
                </button>
              </div>
              <input
                v-model="dashQuery"
                type="search"
                :placeholder="isEn ? 'Search invoice or name...' : 'Cari invoice atau nama...'"
                class="twp-dash-search"
              />
            </div>

            <div class="twp-table-scroll">
              <table class="twp-table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>{{ isEn ? 'Customer' : 'Pelanggan' }}</th>
                    <th>{{ isEn ? 'Amount' : 'Nominal' }}</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in filteredDashOrders" :key="row.id">
                    <td class="twp-mono">{{ row.id }}</td>
                    <td>{{ row.customer }}</td>
                    <td class="twp-num">{{ row.amount }}</td>
                    <td>
                      <span class="twp-badge" :class="row.status === 'paid' ? 'twp-badge-success' : 'twp-badge-warning'">
                        {{ row.status === 'paid' ? (isEn ? 'Paid' : 'Lunas') : 'Pending' }}
                      </span>
                    </td>
                  </tr>
                  <tr v-if="filteredDashOrders.length === 0">
                    <td colspan="4" class="twp-empty">
                      {{ isEn ? 'No matching transactions.' : 'Tidak ada transaksi yang cocok.' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 12. MODAL & TOAST -->
    <div v-else-if="demo === 'modal-toast'" class="twp-stage twp-stage-light twp-modal-stage">
      <div class="twp-modal-demo-center">
        <p class="twp-modal-hint">
          {{
            isEn
              ? 'Click to test the Modal Dialog (Escape supported) and Toast Notification:'
              : 'Klik untuk menguji Modal Dialog (mendukung tombol Escape) & Toast Notification:'
          }}
        </p>
        <button type="button" class="twp-btn twp-btn-primary" @click="modalOpen = true">
          {{ isEn ? 'Open Export CSV Modal' : 'Buka Modal Ekspor CSV' }}
        </button>
      </div>

      <div v-if="modalOpen" class="twp-modal-overlay" role="dialog" aria-modal="true" @click="modalOpen = false">
        <div class="twp-modal-box" @click.stop>
          <div class="twp-modal-head">
            <div>
              <h3 class="twp-modal-title">{{ isEn ? 'Export Transactions CSV' : 'Ekspor Transaksi CSV' }}</h3>
              <p class="twp-modal-desc">
                {{ isEn ? 'Download all visible transactions as CSV?' : 'Unduh seluruh transaksi yang tampil ke format CSV?' }}
              </p>
            </div>
            <button type="button" class="twp-btn twp-btn-ghost twp-btn-sm" @click="modalOpen = false">X</button>
          </div>
          <div class="twp-modal-foot">
            <button type="button" class="twp-btn twp-btn-secondary twp-btn-sm" @click="modalOpen = false">
              {{ isEn ? 'Cancel' : 'Batal' }}
            </button>
            <button type="button" class="twp-btn twp-btn-primary twp-btn-sm" @click="triggerConfirmExport">
              {{ isEn ? 'Download Now' : 'Unduh Sekarang' }}
            </button>
          </div>
        </div>
      </div>

      <div v-if="toastMsg" class="twp-toast" role="status" aria-live="polite">
        <span>{{ toastMsg }}</span>
        <button type="button" class="twp-toast-close" @click="toastMsg = ''">{{ isEn ? 'Dismiss' : 'Tutup' }}</button>
      </div>
    </div>
  </figure>
</template>

<style scoped>
.twp-shell {
  margin: 1.25rem 0 1.5rem;
  border-radius: 14px;
  border: 1px solid var(--vp-c-divider);
  overflow: hidden;
  background: var(--vp-c-bg-soft);
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, sans-serif;
  line-height: 1.5;
}

.twp-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 14px;
  border-bottom: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-alt);
  font-size: 12px;
}

.twp-dots { display: flex; gap: 6px; }
.twp-dot { width: 10px; height: 10px; border-radius: 9999px; }
.twp-dot-r { background: #f87171; }
.twp-dot-y { background: #fbbf24; }
.twp-dot-g { background: #34d399; }
.twp-title { color: var(--vp-c-text-2); font-weight: 600; }
.twp-tag { font-size: 11px; font-weight: 600; color: #4f46e5; background: rgba(79, 70, 229, 0.12); padding: 2px 8px; border-radius: 9999px; }

.twp-stage { padding: 20px; }
.twp-stage-dark { background: #020617; display: grid; place-items: center; }
.twp-stage-light { background: #f8fafc; color: #0f172a; }

/* Shared playground controls */
.twp-ctrl-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 14px;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid #e2e8f0;
  background: #ffffff;
}
.twp-ctrl-group { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.twp-ctrl-lbl { font-size: 11px; font-weight: 700; color: #475569; min-width: 68px; }
.twp-pill-btn {
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: #334155;
  border-radius: 7px;
  padding: 4px 9px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  cursor: pointer;
  transition: all 120ms ease;
}
.twp-pill-btn:hover { border-color: #818cf8; color: #4f46e5; }
.twp-pill-btn.is-on { background: #4f46e5; border-color: #4f46e5; color: #ffffff; }

.twp-code-strip {
  margin-top: 12px;
  padding: 8px 12px;
  border-radius: 8px;
  background: #0f172a;
  color: #a5b4fc;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  overflow-x: auto;
}

/* Demo 1 */
.twp-oxide-card { width: 100%; max-width: 400px; border-radius: 16px; border: 1px solid #1e293b; background: rgba(15, 23, 42, 0.85); padding: 28px; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.45); }
.twp-oxide-badge { display: inline-flex; align-items: center; border-radius: 9999px; background: rgba(99, 102, 241, 0.15); color: #a5b4fc; padding: 4px 12px; font-size: 12px; font-weight: 500; box-shadow: inset 0 0 0 1px rgba(99, 102, 241, 0.3); }
.twp-oxide-h1 { margin: 14px 0 0; font-size: 22px; font-weight: 700; letter-spacing: -0.025em; color: #fff; }
.twp-oxide-p { margin: 8px 0 0; font-size: 14px; line-height: 1.6; color: #94a3b8; }
.twp-oxide-btn { margin-top: 22px; width: 100%; border: 0; border-radius: 12px; background: #4f46e5; color: #fff; padding: 10px 16px; font-size: 14px; font-weight: 600; cursor: pointer; transition: background 150ms ease, transform 120ms ease; }
.twp-oxide-btn:hover { background: #6366f1; }
.twp-oxide-btn:active { transform: scale(0.98); }

/* Demo 2: Box Model */
.twp-box-canvas { display: flex; justify-content: center; padding: 14px; background: repeating-linear-gradient(45deg, #f1f5f9, #f1f5f9 8px, #e2e8f0 8px, #e2e8f0 16px); border-radius: 12px; }
.twp-box-outer { display: flex; flex-wrap: wrap; background: rgba(99, 102, 241, 0.18); border: 2px dashed #6366f1; transition: all 180ms ease; }
.twp-box-item { background: #4f46e5; color: #fff; font-weight: 700; font-size: 13px; padding: 10px 16px; border-radius: 8px; }

/* Demo 3: Flexbox */
.twp-flex-arena {
  padding: 14px;
  border-radius: 12px;
  border: 2px dashed #cbd5e1;
  background: #ffffff;
  transition: all 150ms ease;
}
.twp-flex-box {
  min-width: 64px;
  padding: 12px 16px;
  border-radius: 10px;
  color: #ffffff;
  font-weight: 700;
  font-size: 13px;
  display: grid;
  place-items: center;
  transition: all 180ms ease;
}
.twp-fb-1 { background: #4f46e5; min-height: 44px; }
.twp-fb-2 { background: #0ea5e9; min-height: 64px; }
.twp-fb-3 { background: #10b981; min-height: 52px; }

/* Demo 4: Grid + Container Query */
.twp-grid-arena { display: grid; gap: 10px; }
.twp-gcell {
  border-radius: 10px;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  padding: 16px 12px;
  text-align: center;
  font-size: 13px;
  font-weight: 600;
  color: #334155;
}
.twp-gcell-hero { background: linear-gradient(135deg, #4f46e5, #7c3aed); border-color: transparent; color: #fff; }

.twp-cq-controls { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; padding: 10px 14px; border-radius: 10px; background: #fff; border: 1px solid #e2e8f0; }
.twp-cq-label { font-size: 13px; color: #334155; }
.twp-cq-mode { margin-left: 6px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: #4f46e5; }
.twp-cq-slider { accent-color: #4f46e5; width: 170px; cursor: pointer; }
.twp-cq-wrap { margin: 0 auto; transition: max-width 80ms linear; }
.twp-cq-card { container-type: inline-size; container-name: card; border-radius: 16px; border: 1px solid #cbd5e1; background: #fff; padding: 14px; }
.twp-cq-inner { display: flex; flex-direction: column; gap: 12px; }
.twp-cq-thumb { width: 100%; aspect-ratio: 16 / 9; border-radius: 10px; background: linear-gradient(135deg, #e0e7ff, #ede9fe); color: #4338ca; font-weight: 800; font-size: 20px; display: grid; place-items: center; }
.twp-cq-body { min-width: 0; flex: 1; }
.twp-cq-name { margin: 0; font-size: 14px; font-weight: 600; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.twp-cq-desc { margin: 4px 0 0; font-size: 12px; color: #64748b; }
.twp-cq-price { margin: 6px 0 0; font-size: 14px; font-weight: 700; color: #4f46e5; font-variant-numeric: tabular-nums; }

@container card (min-width: 380px) {
  .twp-cq-inner { flex-direction: row; align-items: center; }
  .twp-cq-thumb { width: 96px; height: 96px; aspect-ratio: auto; flex-shrink: 0; }
}

/* Demo 5: Positioning */
.twp-pos-card {
  position: relative;
  border-radius: 14px;
  border: 2px dashed #94a3b8;
  background: #ffffff;
  padding: 36px 20px;
  text-align: center;
}
.twp-pos-badge {
  position: absolute;
  border-radius: 9999px;
  background: #e11d48;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  padding: 3px 9px;
  box-shadow: 0 4px 10px rgba(225, 29, 72, 0.35);
  transition: all 180ms ease;
}
.twp-pos-title { margin: 0; font-size: 14px; font-weight: 700; color: #0f172a; }
.twp-pos-sub { margin: 4px 0 0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: #4f46e5; }

.twp-sticky-box {
  height: 155px;
  overflow-y: auto;
  border-radius: 12px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
}
.twp-sticky-head {
  position: sticky;
  top: 0;
  background: #eef2ff;
  color: #3730a3;
  font-size: 11px;
  font-weight: 700;
  padding: 6px 12px;
  border-bottom: 1px solid #c7d2fe;
}
.twp-sticky-row { padding: 7px 12px; font-size: 13px; border-bottom: 1px solid #f1f5f9; }

/* Demo 6: Visual Lab */
.twp-visual-card { border-radius: 18px; padding: 26px; color: #fff; transition: all 220ms ease; }
.twp-grad-label { margin: 0; font-size: 13px; font-weight: 500; color: rgba(255, 255, 255, 0.85); }
.twp-grad-val { margin: 6px 0 0; font-size: 28px; font-weight: 700; font-variant-numeric: tabular-nums; }

/* Demo 7: Interactive */
.twp-inter-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 18px; }
.twp-mini-heading { margin: 0 0 8px; font-size: 12px; font-weight: 600; color: #475569; }
.twp-radio-card { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px; margin-bottom: 8px; border-radius: 12px; border: 1px solid #e2e8f0; background: #fff; cursor: pointer; transition: all 150ms ease; }
.twp-radio-card.is-checked { border-color: #4f46e5; background: rgba(238, 242, 255, 0.65); box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.14); }
.twp-radio-title { margin: 0; font-size: 14px; font-weight: 600; color: #0f172a; }
.twp-radio-sub { margin: 2px 0 0; font-size: 12px; color: #64748b; }
.twp-radio-input { accent-color: #4f46e5; width: 16px; height: 16px; }
.twp-peer-input { width: 100%; box-sizing: border-box; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; color: #0f172a; padding: 8px 11px; font-size: 13px; outline: none; }
.twp-peer-input:focus { border-color: #4f46e5; }
.twp-peer-input.is-invalid { border-color: #e11d48; }
.twp-peer-msg { margin: 4px 0 0; font-size: 12px; color: #e11d48; visibility: hidden; }
.twp-peer-msg.is-visible { visibility: visible; }
.twp-group-card { display: flex; align-items: center; justify-content: space-between; padding: 13px 15px; border-radius: 12px; border: 1px solid #e2e8f0; background: #fff; text-decoration: none; transition: border-color 150ms ease, box-shadow 150ms ease; }
.twp-group-card:hover { border-color: #a5b4fc; box-shadow: 0 4px 10px rgba(15, 23, 42, 0.06); }
.twp-group-title { margin: 0; font-size: 14px; font-weight: 600; color: #0f172a; transition: color 150ms ease; }
.twp-group-card:hover .twp-group-title { color: #4f46e5; }
.twp-group-sub { margin: 2px 0 0; font-size: 12px; color: #64748b; }
.twp-group-arrow { color: #94a3b8; font-weight: 700; transition: transform 150ms ease, color 150ms ease; }
.twp-group-card:hover .twp-group-arrow { transform: translateX(4px); color: #4f46e5; }
.twp-3d-scene { margin-top: 12px; perspective: 900px; }
.twp-3d-card { border-radius: 16px; background: linear-gradient(135deg, #0f172a, #312e81); padding: 18px 20px; color: #fff; box-shadow: 0 12px 24px -6px rgba(15, 23, 42, 0.45); transition: transform 250ms ease; cursor: pointer; }
.twp-3d-card:hover { transform: rotateX(8deg) rotateY(-8deg); }
.twp-3d-kicker { margin: 0; font-size: 10px; letter-spacing: 0.12em; text-transform: uppercase; color: #a5b4fc; }
.twp-3d-name { margin: 10px 0 0; font-size: 17px; font-weight: 700; }
.twp-3d-hint { margin: 4px 0 0; font-size: 11px; color: rgba(255, 255, 255, 0.65); }

/* Demo 8 & 11: Semantic Tokens */
.twp-sem-root {
  --twp-brand-500: oklch(0.60 0.21 264);
  --twp-brand-600: oklch(0.52 0.22 264);
  --twp-surface: oklch(0.98 0.003 260);
  --twp-card: oklch(1 0 0);
  --twp-ink: oklch(0.19 0.02 260);
  --twp-muted: oklch(0.50 0.02 260);
  --twp-line: oklch(0.91 0.006 260);
  background: var(--twp-surface);
  color: var(--twp-ink);
  transition: background 200ms ease, color 200ms ease;
}
.twp-sem-root.twp-sem-dark {
  --twp-surface: oklch(0.14 0.014 260);
  --twp-card: oklch(0.19 0.018 260);
  --twp-ink: oklch(0.96 0.005 260);
  --twp-muted: oklch(0.68 0.015 260);
  --twp-line: oklch(0.28 0.018 260);
}
.twp-sem-card { max-width: 520px; margin: 0 auto; border-radius: 16px; border: 1px solid var(--twp-line); background: var(--twp-card); padding: 20px; }
.twp-sem-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.twp-sem-pill { display: inline-block; font-size: 11px; font-weight: 600; color: var(--twp-brand-500); margin-bottom: 4px; }
.twp-sem-title { margin: 0; font-size: 16px; font-weight: 700; color: var(--twp-ink); }
.twp-sem-desc { margin: 10px 0 0; font-size: 13px; color: var(--twp-muted); }
.twp-sem-toggle { border: 1px solid var(--twp-line); background: var(--twp-surface); color: var(--twp-ink); border-radius: 10px; padding: 6px 12px; font-size: 12px; font-weight: 600; cursor: pointer; }
.twp-brand-cta { margin-left: auto; border: 0; border-radius: 9px; background: var(--twp-brand-600); color: #fff; padding: 6px 14px; font-size: 12px; font-weight: 600; }

/* Demo 9: UI Kit */
.twp-uikit-stack { display: flex; flex-direction: column; gap: 16px; }
.twp-btn-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.twp-btn { display: inline-flex; align-items: center; justify-content: center; border-radius: 10px; padding: 8px 14px; font-size: 13px; font-weight: 600; border: 1px solid transparent; cursor: pointer; transition: all 140ms ease; }
.twp-btn:disabled { opacity: 0.5; pointer-events: none; }
.twp-btn-sm { padding: 5px 10px; font-size: 12px; border-radius: 8px; }
.twp-btn-primary { background: #4f46e5; color: #fff; }
.twp-btn-primary:hover { background: #4338ca; }
.twp-btn-secondary { background: var(--twp-card, #fff); color: var(--twp-ink, #0f172a); border-color: var(--twp-line, #cbd5e1); }
.twp-btn-ghost { background: transparent; color: var(--twp-muted, #475569); }
.twp-btn-ghost:hover { background: rgba(148, 163, 184, 0.16); color: var(--twp-ink, #0f172a); }
.twp-btn-danger { background: #e11d48; color: #fff; }
.twp-badge { display: inline-flex; align-items: center; border-radius: 9999px; padding: 2px 9px; font-size: 11px; font-weight: 600; }
.twp-badge-success { background: rgba(16, 185, 129, 0.15); color: #059669; box-shadow: inset 0 0 0 1px rgba(16, 185, 129, 0.3); }
.twp-badge-warning { background: rgba(245, 158, 11, 0.15); color: #d97706; box-shadow: inset 0 0 0 1px rgba(245, 158, 11, 0.3); }
.twp-badge-neutral { background: rgba(100, 116, 139, 0.15); color: #475569; box-shadow: inset 0 0 0 1px rgba(100, 116, 139, 0.25); }
.twp-sem-dark .twp-badge-success { color: #6ee7b7; }
.twp-sem-dark .twp-badge-warning { color: #fcd34d; }
.twp-uikit-status { margin: 0; font-size: 12px; color: #475569; }

/* Demo 10: Form Lab */
.twp-form-card { max-width: 440px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; border-radius: 16px; border: 1px solid #e2e8f0; background: #fff; padding: 20px; }
.twp-float-wrap { position: relative; }
.twp-float-input {
  width: 100%;
  box-sizing: border-box;
  border-radius: 10px;
  border: 1px solid #cbd5e1;
  padding: 18px 12px 6px;
  font-size: 14px;
  color: #0f172a;
  background: #fff;
  outline: none;
}
.twp-float-input:focus { border-color: #4f46e5; box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.12); }
.twp-float-label {
  position: absolute;
  left: 12px;
  top: 5px;
  font-size: 11px;
  font-weight: 600;
  color: #4f46e5;
  pointer-events: none;
  transition: all 150ms ease;
}
.twp-float-input:placeholder-shown + .twp-float-label {
  top: 13px;
  font-size: 13px;
  font-weight: 400;
  color: #94a3b8;
}
.twp-float-input:focus + .twp-float-label {
  top: 5px;
  font-size: 11px;
  font-weight: 600;
  color: #4f46e5;
}

.twp-switch-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; cursor: pointer; }
.twp-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); }
.twp-switch { position: relative; width: 44px; height: 24px; border-radius: 9999px; background: #cbd5e1; transition: background 180ms ease; flex-shrink: 0; }
.twp-switch.is-on { background: #4f46e5; }
.twp-switch-knob { position: absolute; top: 2px; left: 2px; width: 20px; height: 20px; border-radius: 9999px; background: #fff; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); transition: transform 180ms ease; }
.twp-switch.is-on .twp-switch-knob { transform: translateX(20px); }

.twp-file-input { font-size: 12px; color: #475569; }
.twp-file-input::file-selector-button { margin-right: 10px; border: 0; border-radius: 8px; background: #eef2ff; color: #4338ca; padding: 6px 12px; font-weight: 600; font-size: 12px; cursor: pointer; }
.twp-file-picked { margin: 6px 0 0; font-size: 12px; color: #059669; font-weight: 500; }

/* Demo 11: SaaS Dashboard */
.twp-dash-wrap { display: flex; min-height: 350px; }
.twp-dash-side { width: 170px; flex-shrink: 0; border-right: 1px solid var(--twp-line); background: var(--twp-card); padding: 14px; }
@media (max-width: 640px) { .twp-dash-side { display: none; } }
.twp-dash-brand { display: flex; align-items: center; gap: 9px; }
.twp-dash-logo { width: 30px; height: 30px; border-radius: 8px; background: linear-gradient(135deg, #6366f1, #4338ca); color: #fff; font-size: 12px; font-weight: 700; display: grid; place-items: center; }
.twp-dash-bname { margin: 0; font-size: 12px; font-weight: 700; }
.twp-dash-bsub { margin: 0; font-size: 10px; color: var(--twp-muted); }
.twp-dash-nav { margin-top: 18px; display: flex; flex-direction: column; gap: 4px; }
.twp-dash-link { font-size: 12px; font-weight: 500; padding: 6px 10px; border-radius: 8px; color: var(--twp-muted); }
.twp-dash-link.is-active { background: rgba(79, 70, 229, 0.12); color: var(--twp-brand-500); font-weight: 600; }
.twp-dash-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.twp-dash-header { display: flex; align-items: center; justify-content: space-between; padding: 10px 16px; border-bottom: 1px solid var(--twp-line); background: var(--twp-card); }
.twp-dash-htitle { font-size: 13px; }
.twp-dash-body { padding: 14px 16px; display: flex; flex-direction: column; gap: 14px; }
.twp-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 10px; }
.twp-kpi { border-radius: 12px; border: 1px solid var(--twp-line); background: var(--twp-card); padding: 12px; }
.twp-kpi-label { margin: 0; font-size: 11px; color: var(--twp-muted); }
.twp-kpi-row { margin-top: 6px; display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.twp-kpi-val { font-size: 16px; font-weight: 700; font-variant-numeric: tabular-nums; }
.twp-table-card { border-radius: 12px; border: 1px solid var(--twp-line); background: var(--twp-card); overflow: hidden; }
.twp-table-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--twp-line); }
.twp-dash-search { border: 1px solid var(--twp-line); background: var(--twp-surface); color: var(--twp-ink); border-radius: 8px; padding: 5px 10px; font-size: 12px; min-width: 160px; outline: none; }
.twp-table-scroll { overflow-x: auto; }
.twp-table { width: 100%; border-collapse: collapse; font-size: 12px; text-align: left; }
.twp-table th { padding: 8px 12px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--twp-muted); border-bottom: 1px solid var(--twp-line); }
.twp-table td { padding: 9px 12px; border-bottom: 1px solid var(--twp-line); }
.twp-table tr:last-child td { border-bottom: 0; }
.twp-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 600; }
.twp-num { font-weight: 600; font-variant-numeric: tabular-nums; }
.twp-empty { text-align: center; color: var(--twp-muted); padding: 18px !important; }

/* Demo 12: Modal & Toast */
.twp-modal-stage { position: relative; min-height: 210px; display: grid; place-items: center; }
.twp-modal-demo-center { text-align: center; max-width: 400px; }
.twp-modal-hint { margin: 0 0 14px; font-size: 13px; color: #475569; }
.twp-modal-overlay { position: absolute; inset: 0; z-index: 20; display: grid; place-items: center; padding: 16px; background: rgba(2, 6, 23, 0.55); backdrop-filter: blur(4px); }
.twp-modal-box { width: 100%; max-width: 380px; border-radius: 16px; border: 1px solid #e2e8f0; background: #fff; color: #0f172a; padding: 18px; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.25); }
.twp-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.twp-modal-title { margin: 0; font-size: 16px; font-weight: 600; }
.twp-modal-desc { margin: 4px 0 0; font-size: 13px; color: #64748b; }
.twp-modal-foot { margin-top: 16px; display: flex; justify-content: flex-end; gap: 8px; }
.twp-toast { position: absolute; right: 14px; bottom: 14px; z-index: 30; display: flex; align-items: center; gap: 10px; border-radius: 12px; border: 1px solid rgba(16, 185, 129, 0.35); background: rgba(2, 44, 34, 0.94); color: #d1fae5; padding: 10px 14px; font-size: 13px; font-weight: 500; box-shadow: 0 10px 20px rgba(0, 0, 0, 0.2); }
.twp-toast-close { border: 0; background: rgba(255, 255, 255, 0.12); color: #fff; border-radius: 6px; padding: 3px 8px; font-size: 11px; cursor: pointer; }
</style>
