<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useData } from 'vitepress'

const props = defineProps<{
  code: string
}>()

const { isDark } = useData()
const svg = ref('')
const errorMsg = ref('')

let renderSeq = 0

async function renderDiagram() {
  if (typeof window === 'undefined') return

  const decoded = decodeURIComponent(props.code)
  const currentSeq = ++renderSeq

  try {
    const { default: mermaid } = await import('mermaid')
    const dark = isDark.value
    mermaid.initialize({
      startOnLoad: false,
      theme: dark ? 'dark' : 'default',
      securityLevel: 'strict',
      fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, sans-serif',
      fontSize: 15,
      themeVariables: {
        fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, sans-serif',
        fontSize: '15px',
        ...(dark
          ? {
              primaryTextColor: '#f1f5f9',
              secondaryTextColor: '#e2e8f0',
              tertiaryTextColor: '#e2e8f0',
              lineColor: '#94a3b8'
            }
          : {
              primaryTextColor: '#0f172a',
              secondaryTextColor: '#1e293b',
              tertiaryTextColor: '#1e293b',
              lineColor: '#475569'
            })
      },
      flowchart: {
        useMaxWidth: false,
        htmlLabels: true,
        wrappingWidth: 260,
        nodeSpacing: 45,
        rankSpacing: 55,
        padding: 18
      },
      sequence: {
        useMaxWidth: false,
        actorMargin: 50,
        messageMargin: 36
      }
    })

    const id = `mmd-${Math.random().toString(36).slice(2, 9)}-${currentSeq}`
    const result = await mermaid.render(id, decoded)

    if (currentSeq === renderSeq) {
      svg.value = result.svg
      errorMsg.value = ''
    }
  } catch (err) {
    if (currentSeq === renderSeq) {
      errorMsg.value = err instanceof Error ? err.message : String(err)
      svg.value = ''
    }
  }
}

onMounted(renderDiagram)
watch(isDark, renderDiagram)
</script>

<template>
  <div class="mmd-wrap">
    <div v-if="svg" class="mmd-svg" v-html="svg" />
    <pre v-else-if="errorMsg" class="mmd-err">{{ errorMsg }}</pre>
    <div v-else class="mmd-loading">Loading diagram...</div>
  </div>
</template>

<style scoped>
.mmd-wrap {
  margin: 1.5rem 0;
  padding: 1.5rem 1.25rem;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  overflow-x: auto;
}

.mmd-svg {
  width: 100%;
  min-width: max-content;
}

.mmd-svg :deep(svg) {
  display: block;
  margin: 0 auto;
  max-width: none !important;
  height: auto;
}

/* VitePress `.vp-doc p` sets `margin: 16px 0; line-height: 28px`, which pushes
   Mermaid v12's `<foreignObject><p>` node labels downward and clips them! */
.mmd-svg :deep(p) {
  margin: 0 !important;
  padding: 0 !important;
  line-height: 1.4 !important;
}

.mmd-svg :deep(.nodeLabel),
.mmd-svg :deep(.edgeLabel) {
  line-height: 1.4 !important;
}

.mmd-svg :deep(foreignObject) {
  overflow: visible;
}

.mmd-loading {
  text-align: center;
  font-size: 0.85rem;
  color: var(--vp-c-text-3);
  padding: 0.5rem 0;
}

.mmd-err {
  margin: 0;
  font-size: 0.82rem;
  color: var(--vp-c-danger-1);
  white-space: pre-wrap;
}
</style>
