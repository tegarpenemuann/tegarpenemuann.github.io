<script setup>
import { computed } from 'vue'
import PfPill from './PfPill.vue'

const props = defineProps({
  index: { type: String, default: '01' },
  title: { type: String, default: '' },
  url: { type: String, default: '' },
  desc: { type: String, default: '' },
  tags: { type: Array, default: () => [] },
  repo: { type: String, default: '' },
  demo: { type: String, default: '' },
  image: { type: String, default: '' },
  // Tulisan tautan datang dari frontmatter `labels` halaman (lihat
  // PortfolioHome.vue), supaya bisa beda per bahasa.
  sourceLabel: { type: String, default: '' },
  demoLabel: { type: String, default: '' }
})

/* Monogram teknologi utama: dua huruf pertama dari tag pertama.
   "React" -> RE, "Node.js" -> NO, "ELK Stack" -> EL, "Chart.js" -> CH.

   Kotak thumbnail dulu hanya berisi angka urut di atas kotak abu-abu, yang
   tidak memberi tahu apa pun tentang proyeknya. Monogram ini mengisi ruang
   yang sama dengan informasi walaupun proyeknya belum punya screenshot.
   Kalau `tags` kosong, nomor urutnya yang dipakai seperti dulu. */
const mono = computed(() => {
  const first = props.tags[0] || ''
  return first.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase()
})

/* Kedua tautan memakai ikon yang sama. Sebelumnya hanya "Demo" yang berikon,
   sehingga barisnya terlihat timpang. */
const ICON_EXTERNAL = {
  path: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
  corner: '15 3 21 3 21 9'
}

function isExternal(link) {
  return /^https?:\/\//.test(link || '')
}

function isDownloadFile(link) {
  return /\.(apk|zip|dmg|exe)$/i.test(link || '')
}
</script>

<template>
  <li class="pf-item">
    <div class="pf-row pf-row--project">
      <div class="pf-hover" aria-hidden="true" />

      <div class="pf-thumb" :class="{ 'pf-thumb--poster': Boolean(image) }">
        <a
          v-if="image"
          class="pf-thumb-link"
          :href="url"
          :target="isExternal(url) ? '_blank' : undefined"
          :rel="isExternal(url) ? 'noopener noreferrer' : undefined"
          :aria-label="title"
        >
          <img class="pf-thumb-img" :src="image" :alt="title" loading="lazy" />
        </a>
        <template v-else>
          <div class="pf-thumb-inner">
            <span class="pf-thumb-mono">{{ mono || index }}</span>
          </div>
          <span v-if="mono" class="pf-thumb-num" aria-hidden="true">{{ index }}</span>
        </template>
      </div>

      <div class="pf-project-body">
        <h3 class="pf-h3">
          <a
            :href="url"
            :target="isExternal(url) ? '_blank' : undefined"
            :rel="isExternal(url) ? 'noopener noreferrer' : undefined"
          >
            {{ title }}
            <svg class="pf-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M7 17 17 7" />
              <path d="M8 7h9v9" />
            </svg>
          </a>
        </h3>

        <p class="pf-desc">{{ desc }}</p>

        <ul v-if="tags.length" class="pf-pills">
          <PfPill v-for="tag in tags" :key="tag" :label="tag" />
        </ul>

        <div class="pf-links">
          <a
            v-if="repo"
            :href="repo"
            :target="isExternal(repo) ? '_blank' : undefined"
            :rel="isExternal(repo) ? 'noopener noreferrer' : undefined"
          >
            {{ sourceLabel }}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                 stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path :d="ICON_EXTERNAL.path" />
              <polyline :points="ICON_EXTERNAL.corner" />
              <line x1="10" y1="14" x2="21" y2="3" />
            </svg>
          </a>
          <a
            v-if="demo"
            :href="demo"
            :download="isDownloadFile(demo) ? '' : undefined"
            :target="isExternal(demo) ? '_blank' : undefined"
            :rel="isExternal(demo) ? 'noopener noreferrer' : undefined"
          >
            {{ demoLabel }}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                 stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path :d="ICON_EXTERNAL.path" />
              <polyline :points="ICON_EXTERNAL.corner" />
              <line x1="10" y1="14" x2="21" y2="3" />
            </svg>
          </a>
        </div>
      </div>
    </div>
  </li>
</template>
