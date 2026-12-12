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
    mermaid.initialize({
      startOnLoad: false,
      theme: isDark.value ? 'dark' : 'default',
      securityLevel: 'strict',
      fontFamily: 'var(--vp-font-family-base)',
      fontSize: 16,
      flowchart: {
        useMaxWidth: false,
        htmlLabels: true,
        nodeSpacing: 45,
        rankSpacing: 55,
        padding: 16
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
