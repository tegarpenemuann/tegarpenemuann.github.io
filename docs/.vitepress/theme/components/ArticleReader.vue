<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useData, useRoute } from 'vitepress'

interface ReadSegment {
  el: HTMLElement
  text: string
  blockIndex: number
  /** Character offset of this sentence inside the block's full text (for word highlight mapping) */
  charStartInEl: number
}

const route = useRoute()
const { lang } = useData()

const supported = ref(false)
const status = ref<'idle' | 'playing' | 'paused'>('idle')
const rate = ref(1)
const voices = ref<SpeechSynthesisVoice[]>([])
const selectedVoiceURI = ref('')
const segments = ref<ReadSegment[]>([])
const currentIndex = ref(0)
const showFloating = ref(false)

const speeds = [0.85, 1, 1.25, 1.5, 1.75]

const isEnglish = computed(() => lang.value.toLowerCase().startsWith('en'))

const isArticlePage = computed(() => {
  const p = route.path
  const isIdBlog = p.startsWith('/blog/') && p !== '/blog/' && p !== '/blog/index.html'
  const isEnBlog = p.startsWith('/en/blog/') && p !== '/en/blog/' && p !== '/en/blog/index.html'
  return isIdBlog || isEnBlog
})

const labels = computed(() =>
  isEnglish.value
    ? {
        listen: 'Listen to article',
        pause: 'Pause',
        resume: 'Resume',
        stop: 'Stop',
        prev: 'Previous',
        next: 'Next',
        speed: 'Speed',
        voice: 'Voice',
        defaultVoice: 'Default voice',
        hint: 'Click any paragraph while listening to jump there.',
        empty: 'No readable text found.'
      }
    : {
        listen: 'Bacakan artikel',
        pause: 'Jeda',
        resume: 'Lanjutkan',
        stop: 'Berhenti',
        prev: 'Sebelumnya',
        next: 'Berikutnya',
        speed: 'Kecepatan',
        voice: 'Suara',
        defaultVoice: 'Suara bawaan',
        hint: 'Klik paragraf mana saja saat diputar untuk lompat ke posisi tersebut.',
        empty: 'Tidak ada teks yang bisa dibacakan.'
      }
)

const filteredVoices = computed(() => {
  const prefix = isEnglish.value ? 'en' : 'id'
  const matching = voices.value.filter((v) => v.lang.toLowerCase().startsWith(prefix))
  return matching.length > 0 ? matching : voices.value
})

const totalBlocks = computed(() => {
  if (segments.value.length === 0) return 0
  return segments.value[segments.value.length - 1].blockIndex + 1
})

const currentBlockDisplay = computed(() => {
  const seg = segments.value[currentIndex.value]
  return seg ? seg.blockIndex + 1 : 0
})

const progressPercent = computed(() => {
  if (segments.value.length === 0) return 0
  return Math.min(100, Math.round(((currentIndex.value + 1) / segments.value.length) * 100))
})

let activeEl: HTMLElement | null = null
let speakRunId = 0
let barEl: HTMLElement | null = null
const barRef = ref<HTMLElement | null>(null)
let intersectionObserver: IntersectionObserver | null = null
let clickListenersBound = false

function loadVoices() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  const list = window.speechSynthesis.getVoices()
  voices.value = list
  pickDefaultVoice()
}

function pickDefaultVoice() {
  const list = filteredVoices.value
  if (list.length === 0) return
  if (selectedVoiceURI.value && list.some((v) => v.voiceURI === selectedVoiceURI.value)) return

  const targetLang = isEnglish.value ? 'en' : 'id'
  // Prefer natural/Google/Microsoft voices matching the page language
  const preferred =
    list.find((v) => v.lang.toLowerCase().startsWith(targetLang) && /google|natural|online|gadis|ardi|aria|samantha/i.test(v.name)) ||
    list.find((v) => v.lang.toLowerCase().startsWith(targetLang)) ||
    list[0]

  if (preferred) {
    selectedVoiceURI.value = preferred.voiceURI
  }
}

function extractReadableText(el: HTMLElement): string {
  const clone = el.cloneNode(true) as HTMLElement
  clone.querySelectorAll('.header-anchor, script, style, svg, .sr-only').forEach((n) => n.remove())
  return (clone.textContent || '').replace(/\s+/g, ' ').trim()
}

function splitIntoSentenceChunks(text: string, maxLen = 220): { chunk: string; offset: number }[] {
  if (text.length <= maxLen) {
    return [{ chunk: text, offset: 0 }]
  }

  const results: { chunk: string; offset: number }[] = []
  const sentenceRegex = /[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g
  let match: RegExpExecArray | null
  let buffer = ''
  let bufferStart = 0

  while ((match = sentenceRegex.exec(text)) !== null) {
    const piece = match[0]
    if (buffer.length === 0) {
      buffer = piece
      bufferStart = match.index
    } else if (buffer.length + piece.length <= maxLen) {
      buffer += piece
    } else {
      const trimmed = buffer.trim()
      if (trimmed) results.push({ chunk: trimmed, offset: bufferStart })
      buffer = piece
      bufferStart = match.index
    }
  }

  if (buffer.trim()) {
    results.push({ chunk: buffer.trim(), offset: bufferStart })
  }

  return results.length > 0 ? results : [{ chunk: text, offset: 0 }]
}

function collectArticleSegments(): ReadSegment[] {
  if (typeof document === 'undefined') return []
  const container = document.querySelector('.VPDoc .vp-doc') as HTMLElement | null
  if (!container) return []

  const candidates = Array.from(
    container.querySelectorAll<HTMLElement>('h1, h2, h3, h4, p, li, blockquote, summary')
  )

  const blocks: HTMLElement[] = []

  for (const el of candidates) {
    if (el.closest('.ar-bar, .ar-float, .mmd-wrap, .tw-preview, .gas-preview, pre, .vp-code-group, .custom-block-title')) {
      continue
    }
    // Skip collapsed <details> body (challenge solutions) unless user opened it
    const parentDetails = el.closest('details')
    if (parentDetails && !parentDetails.open && el.tagName !== 'SUMMARY') {
      continue
    }
    // Avoid reading both a container (li / blockquote) and its nested <p>
    if (
      (el.tagName === 'LI' || el.tagName === 'BLOCKQUOTE') &&
      el.querySelector('p')
    ) {
      continue
    }
    // Skip elements hidden via display:none
    if (el.offsetParent === null) continue

    const text = extractReadableText(el)
    if (text.length < 2) continue

    blocks.push(el)
  }

  const out: ReadSegment[] = []
  blocks.forEach((el, blockIdx) => {
    const fullText = extractReadableText(el)
    const chunks = splitIntoSentenceChunks(fullText)
    for (const c of chunks) {
      out.push({
        el,
        text: c.chunk,
        blockIndex: blockIdx,
        charStartInEl: c.offset
      })
    }
  })

  return out
}

function clearWordHighlight() {
  if (typeof CSS !== 'undefined' && 'highlights' in CSS) {
    try {
      ;(CSS as unknown as { highlights: Map<string, unknown> }).highlights.delete('ar-word')
    } catch {
      // Ignore on unsupported engines
    }
  }
}

function highlightWordInElement(el: HTMLElement, textSlice: string, charIndexInChunk: number, charLength: number) {
  if (typeof CSS === 'undefined' || !('highlights' in CSS) || typeof (window as unknown as { Highlight?: unknown }).Highlight === 'undefined') {
    return
  }

  // Extract the spoken word from the chunk text
  const remaining = textSlice.slice(charIndexInChunk)
  const wordLen = charLength > 0 ? charLength : (remaining.match(/^[\p{L}\p{N}_'-]+/u)?.[0].length || 0)
  if (wordLen <= 0) return

  const targetWord = textSlice.slice(charIndexInChunk, charIndexInChunk + wordLen)
  if (!targetWord.trim()) return

  // Walk text nodes inside el (skipping .header-anchor) to map character offset to DOM Range
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement
      if (!parent || parent.closest('.header-anchor, script, style, svg')) {
        return NodeFilter.FILTER_REJECT
      }
      return NodeFilter.FILTER_ACCEPT
    }
  })

  // Find occurrence of chunk inside element's raw text nodes by matching normalized prefix
  const nodes: { node: Text; start: number; end: number }[] = []
  let combined = ''
  let n: Node | null
  while ((n = walker.nextNode())) {
    const t = n as Text
    const val = t.nodeValue || ''
    const start = combined.length
    combined += val
    nodes.push({ node: t, start, end: combined.length })
  }

  // Locate the chunk anchor loosely inside raw text, then locate the word near charIndexInChunk
  const prefixProbe = textSlice.slice(0, Math.min(24, textSlice.length)).trim()
  const chunkAnchor = prefixProbe ? combined.indexOf(prefixProbe) : 0
  const searchFrom = Math.max(0, (chunkAnchor >= 0 ? chunkAnchor : 0) + Math.max(0, charIndexInChunk - 6))
  const foundAt = combined.indexOf(targetWord, searchFrom)
  if (foundAt < 0) return

  const foundEnd = foundAt + targetWord.length
  const startEntry = nodes.find((item) => foundAt >= item.start && foundAt < item.end)
  const endEntry = nodes.find((item) => foundEnd > item.start && foundEnd <= item.end)
  if (!startEntry || !endEntry) return

  try {
    const range = document.createRange()
    range.setStart(startEntry.node, foundAt - startEntry.start)
    range.setEnd(endEntry.node, foundEnd - endEntry.start)
    const HighlightCtor = (window as unknown as { Highlight: new (...ranges: Range[]) => unknown }).Highlight
    ;(CSS as unknown as { highlights: Map<string, unknown> }).highlights.set('ar-word', new HighlightCtor(range))
  } catch {
    // Ignore edge-case range errors
  }
}

function setActiveBlock(el: HTMLElement | null) {
  if (activeEl && activeEl !== el) {
    activeEl.classList.remove('ar-reading-block')
  }
  activeEl = el
  if (el) {
    el.classList.add('ar-reading-block')
    const rect = el.getBoundingClientRect()
    const outOfComfortZone = rect.top < 100 || rect.bottom > window.innerHeight - 100
    if (outOfComfortZone) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }
}

function handleDocClick(ev: MouseEvent) {
  if (status.value === 'idle') return
  const target = ev.target as HTMLElement | null
  if (!target || target.closest('a, button, summary, .ar-bar, .ar-float')) return

  const idx = segments.value.findIndex((seg) => seg.el === target || seg.el.contains(target))
  if (idx !== -1) {
    jumpTo(idx)
  }
}

function bindClickJump(enable: boolean) {
  if (typeof document === 'undefined') return
  const container = document.querySelector('.VPDoc .vp-doc') as HTMLElement | null
  if (!container) return

  if (enable && !clickListenersBound) {
    container.addEventListener('click', handleDocClick)
    container.classList.add('ar-active-doc')
    clickListenersBound = true
  } else if (!enable && clickListenersBound) {
    container.removeEventListener('click', handleDocClick)
    container.classList.remove('ar-active-doc')
    clickListenersBound = false
  }
}

function speakFrom(index: number) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return

  const list = segments.value
  if (index < 0 || index >= list.length) {
    stop()
    return
  }

  const runId = ++speakRunId
  window.speechSynthesis.cancel()
  clearWordHighlight()

  currentIndex.value = index
  const seg = list[index]
  setActiveBlock(seg.el)

  const utter = new SpeechSynthesisUtterance(seg.text)
  utter.lang = isEnglish.value ? 'en-US' : 'id-ID'
  utter.rate = rate.value

  const chosen = voices.value.find((v) => v.voiceURI === selectedVoiceURI.value)
  if (chosen) {
    utter.voice = chosen
    utter.lang = chosen.lang
  }

  utter.onboundary = (event) => {
    if (runId !== speakRunId) return
    if (event.name === 'word' || event.name === undefined) {
      highlightWordInElement(seg.el, seg.text, event.charIndex, event.charLength || 0)
    }
  }

  utter.onend = () => {
    if (runId !== speakRunId) return
    clearWordHighlight()
    if (index + 1 < segments.value.length) {
      speakFrom(index + 1)
    } else {
      stop()
    }
  }

  utter.onerror = (e) => {
    if (runId !== speakRunId) return
    // 'interrupted' or 'canceled' happens normally when user clicks Stop/Next/Prev
    if (e.error === 'interrupted' || e.error === 'canceled') return
    stop()
  }

  status.value = 'playing'
  bindClickJump(true)
  window.speechSynthesis.speak(utter)
}

function togglePlayPause() {
  if (!supported.value) return

  if (status.value === 'idle') {
    segments.value = collectArticleSegments()
    if (segments.value.length === 0) return
    speakFrom(0)
    return
  }

  if (status.value === 'playing') {
    window.speechSynthesis.pause()
    status.value = 'paused'
    return
  }

  if (status.value === 'paused') {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume()
      status.value = 'playing'
    } else {
      // Fallback if browser dropped paused queue
      speakFrom(currentIndex.value)
    }
  }
}

function stop() {
  speakRunId++
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel()
  }
  clearWordHighlight()
  setActiveBlock(null)
  bindClickJump(false)
  status.value = 'idle'
  currentIndex.value = 0
}

function jumpTo(index: number) {
  const clamped = Math.max(0, Math.min(segments.value.length - 1, index))
  speakFrom(clamped)
}

function prevBlock() {
  if (segments.value.length === 0) return
  const curBlock = segments.value[currentIndex.value]?.blockIndex ?? 0
  const targetBlock = Math.max(0, curBlock - 1)
  const targetIdx = segments.value.findIndex((s) => s.blockIndex === targetBlock)
  if (targetIdx !== -1) jumpTo(targetIdx)
}

function nextBlock() {
  if (segments.value.length === 0) return
  const curBlock = segments.value[currentIndex.value]?.blockIndex ?? 0
  const targetIdx = segments.value.findIndex((s) => s.blockIndex > curBlock)
  if (targetIdx !== -1) jumpTo(targetIdx)
}

function setRate(newRate: number) {
  rate.value = newRate
  if (status.value === 'playing') {
    speakFrom(currentIndex.value)
  }
}

function onVoiceChange() {
  if (status.value === 'playing') {
    speakFrom(currentIndex.value)
  }
}

function setupObserver() {
  if (intersectionObserver) {
    intersectionObserver.disconnect()
    intersectionObserver = null
  }
  if (typeof IntersectionObserver === 'undefined' || !barRef.value) return
  barEl = barRef.value
  intersectionObserver = new IntersectionObserver(
    (entries) => {
      const entry = entries[0]
      showFloating.value = !entry.isIntersecting
    },
    { threshold: 0 }
  )
  intersectionObserver.observe(barEl)
}

onMounted(() => {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    supported.value = true
    loadVoices()
    window.speechSynthesis.onvoiceschanged = loadVoices
  }
  nextTick(setupObserver)
})

watch(
  () => route.path,
  () => {
    stop()
    segments.value = []
    pickDefaultVoice()
    nextTick(setupObserver)
  }
)

watch(lang, () => {
  selectedVoiceURI.value = ''
  pickDefaultVoice()
})

onBeforeUnmount(() => {
  stop()
  if (intersectionObserver) {
    intersectionObserver.disconnect()
  }
})
</script>

<template>
  <div v-if="isArticlePage && supported" ref="barRef" class="ar-bar" role="region" :aria-label="labels.listen">
    <div class="ar-main">
      <button type="button" class="ar-btn ar-btn--primary" @click="togglePlayPause">
        <svg v-if="status !== 'playing'" class="ar-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M8 5.14v14l11-7-11-7z" />
        </svg>
        <svg v-else class="ar-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
        </svg>
        <span>
          {{ status === 'idle' ? labels.listen : status === 'playing' ? labels.pause : labels.resume }}
        </span>
      </button>

      <template v-if="status !== 'idle'">
        <button type="button" class="ar-btn ar-btn--icon" :title="labels.prev" :aria-label="labels.prev" @click="prevBlock">
          <svg class="ar-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
          </svg>
        </button>
        <button type="button" class="ar-btn ar-btn--icon" :title="labels.next" :aria-label="labels.next" @click="nextBlock">
          <svg class="ar-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M16 6h2v12h-2zM6 18l8.5-6L6 6z" />
          </svg>
        </button>
        <button type="button" class="ar-btn ar-btn--icon" :title="labels.stop" :aria-label="labels.stop" @click="stop">
          <svg class="ar-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M6 6h12v12H6z" />
          </svg>
        </button>
      </template>

      <div class="ar-controls">
        <label class="ar-field">
          <span class="ar-field-label">{{ labels.speed }}</span>
          <select
            class="ar-select"
            :aria-label="labels.speed"
            :value="rate"
            @change="setRate(Number(($event.target as HTMLSelectElement).value))"
          >
            <option v-for="s in speeds" :key="s" :value="s">{{ s }}x</option>
          </select>
        </label>

        <label v-if="filteredVoices.length > 1" class="ar-field ar-field--voice">
          <span class="ar-field-label">{{ labels.voice }}</span>
          <select
            v-model="selectedVoiceURI"
            class="ar-select ar-select--voice"
            :aria-label="labels.voice"
            @change="onVoiceChange"
          >
            <option v-for="v in filteredVoices" :key="v.voiceURI" :value="v.voiceURI">
              {{ v.name }}
            </option>
          </select>
        </label>

        <span v-if="status !== 'idle'" class="ar-counter">
          {{ currentBlockDisplay }} / {{ totalBlocks }}
        </span>
      </div>
    </div>

    <div v-if="status !== 'idle'" class="ar-progress-wrap">
      <div class="ar-progress-track">
        <div class="ar-progress-fill" :style="{ width: progressPercent + '%' }" />
      </div>
      <p class="ar-hint">{{ labels.hint }}</p>
    </div>
  </div>

  <!-- Floating mini player while reading and scrolled past the top bar -->
  <ClientOnly>
    <Teleport to="body">
      <div v-if="isArticlePage && status !== 'idle' && showFloating" class="ar-float" role="region" :aria-label="labels.listen">
        <button type="button" class="ar-btn ar-btn--primary ar-btn--sm" @click="togglePlayPause">
          <svg v-if="status !== 'playing'" class="ar-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5.14v14l11-7-11-7z" />
          </svg>
          <svg v-else class="ar-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
          </svg>
          <span>{{ status === 'playing' ? labels.pause : labels.resume }}</span>
        </button>
        <button type="button" class="ar-btn ar-btn--icon ar-btn--sm" :title="labels.prev" :aria-label="labels.prev" @click="prevBlock">
          <svg class="ar-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
          </svg>
        </button>
        <button type="button" class="ar-btn ar-btn--icon ar-btn--sm" :title="labels.next" :aria-label="labels.next" @click="nextBlock">
          <svg class="ar-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M16 6h2v12h-2zM6 18l8.5-6L6 6z" />
          </svg>
        </button>
        <span class="ar-counter">{{ currentBlockDisplay }}/{{ totalBlocks }}</span>
        <button type="button" class="ar-btn ar-btn--icon ar-btn--sm" :title="labels.stop" :aria-label="labels.stop" @click="stop">
          <svg class="ar-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M6 6h12v12H6z" />
          </svg>
        </button>
      </div>
    </Teleport>
  </ClientOnly>
</template>

<style scoped>
.ar-bar {
  margin: 0 0 1.5rem;
  padding: 0.75rem 1rem;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
}

.ar-main {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.ar-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
  margin-left: auto;
}

.ar-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  height: 32px;
  padding: 0 0.75rem;
  border-radius: 7px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s, border-color 0.15s, color 0.15s;
}

.ar-btn:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.ar-btn--primary {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.ar-btn--primary:hover {
  border-color: var(--vp-c-brand-2);
  background: var(--vp-c-brand-2);
  color: #ffffff;
}

.ar-btn--icon {
  width: 32px;
  padding: 0;
}

.ar-btn--sm {
  height: 28px;
  font-size: 0.78rem;
}

.ar-btn--icon.ar-btn--sm {
  width: 28px;
}

.ar-icon {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
}

.ar-field {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.78rem;
  color: var(--vp-c-text-2);
}

.ar-field-label {
  display: none;
}

@media (min-width: 640px) {
  .ar-field-label {
    display: inline;
  }
}

.ar-select {
  height: 30px;
  padding: 0 0.5rem;
  border-radius: 6px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 0.78rem;
  cursor: pointer;
}

.ar-select--voice {
  max-width: 165px;
  text-overflow: ellipsis;
}

.ar-counter {
  font-family: var(--vp-font-family-mono);
  font-size: 0.75rem;
  color: var(--vp-c-text-2);
  white-space: nowrap;
}

.ar-progress-wrap {
  margin-top: 0.65rem;
}

.ar-progress-track {
  height: 4px;
  border-radius: 9999px;
  background: var(--vp-c-divider);
  overflow: hidden;
}

.ar-progress-fill {
  height: 100%;
  border-radius: 9999px;
  background: var(--vp-c-brand-1);
  transition: width 0.25s ease;
}

.ar-hint {
  margin: 0.45rem 0 0;
  font-size: 0.75rem;
  color: var(--vp-c-text-2);
}

.ar-float {
  position: fixed;
  right: 1.25rem;
  bottom: 1.25rem;
  z-index: 60;
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.45rem 0.6rem;
  border-radius: 9999px;
  border: 1px solid var(--vp-c-divider);
  background: color-mix(in srgb, var(--vp-c-bg-soft) 92%, transparent);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.16);
}
</style>
