<script setup>
defineProps({
  date: { type: String, default: '' },
  title: { type: String, default: '' },
  link: { type: String, default: '' },
  desc: { type: String, default: '' }
})
</script>

<template>
  <li class="pf-item">
    <div class="pf-row pf-row--article">
      <div class="pf-hover" aria-hidden="true" />
      <header class="pf-period">{{ date }}</header>
      <div class="pf-job-body">
        <h3 class="pf-h3">
          <a :href="link">
            {{ title }}
            <svg class="pf-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M7 17 17 7" />
              <path d="M8 7h9v9" />
            </svg>
          </a>
        </h3>
        <p v-if="desc" class="pf-desc">{{ desc }}</p>
      </div>
    </div>
  </li>
</template>
