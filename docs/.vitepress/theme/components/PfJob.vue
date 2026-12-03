<script setup>
import PfPill from './PfPill.vue'

defineProps({
  period: { type: String, default: '' },
  role: { type: String, default: '' },
  company: { type: String, default: '' },
  desc: { type: String, default: '' },
  highlights: { type: Array, default: () => [] },
  tags: { type: Array, default: () => [] }
})
</script>

<template>
  <li class="pf-item">
    <div class="pf-row pf-row--job">
      <div class="pf-hover" aria-hidden="true" />
      <header class="pf-period">{{ period }}</header>
      <div class="pf-job-body">
        <h3 class="pf-h3"><span>{{ role }}</span></h3>
        <div class="pf-company">{{ company }}</div>
        <p v-if="desc" class="pf-desc">{{ desc }}</p>
        <ul v-if="highlights.length" class="pf-highlights">
          <li v-for="point in highlights" :key="point">{{ point }}</li>
        </ul>
        <ul v-if="tags.length" class="pf-pills">
          <PfPill v-for="tag in tags" :key="tag" :label="tag" />
        </ul>
      </div>
    </div>
  </li>
</template>
