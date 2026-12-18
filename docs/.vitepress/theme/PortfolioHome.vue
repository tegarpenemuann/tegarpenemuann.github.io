<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useData } from 'vitepress'
import PfJob from './components/PfJob.vue'
import PfProject from './components/PfProject.vue'
import PfArticle from './components/PfArticle.vue'
import PfPill from './components/PfPill.vue'

const { frontmatter } = useData()

const hero = computed(() => frontmatter.value.hero || {})
const skills = computed(() => frontmatter.value.skills || [])
const experience = computed(() => frontmatter.value.experience || [])
const projects = computed(() => frontmatter.value.projects || [])
const articles = computed(() => frontmatter.value.articles || [])
const socials = computed(() => frontmatter.value.socials || [])
const extraNav = computed(() => frontmatter.value.nav || [])
const connect = computed(() => frontmatter.value.connect || {})
const connectLinks = computed(() => connect.value.links || [])
const footer = computed(() => frontmatter.value.footer || '')

const labels = computed(() => frontmatter.value.labels || {})
const allSections = computed(() => labels.value.sections || [])

const sectionAvailability = computed(() => ({
  about: true,
  experience: experience.value.length > 0,
  projects: projects.value.length > 0,
  writing: articles.value.length > 0
}))

const visibleSections = computed(() =>
  allSections.value.filter((item) => sectionAvailability.value[item.id] !== false)
)

function heading(id) {
  const found = visibleSections.value.find((item) => item.id === id)
  return found ? found.heading : ''
}

function sectionNumber(id) {
  const index = visibleSections.value.findIndex((item) => item.id === id)
  return index >= 0 ? `${pad(index + 1)}.` : ''
}

const ICONS = {
  github:
    'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12',
  linkedin:
    'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.225 0z',
  medium:
    'M13.54 12a6.8 6.8 0 0 1-6.77 6.82A6.8 6.8 0 0 1 0 12a6.8 6.8 0 0 1 6.77-6.82A6.8 6.8 0 0 1 13.54 12zm7.42 0a6.8 6.8 0 0 1-6.77 6.82c-1.8 0-3.27-3.06-3.27-6.82s1.47-6.82 3.27-6.82S20.96 5.18 20.96 12zM24 12a3.4 3.4 0 0 1-3.38 3.41A3.4 3.4 0 0 1 17.24 12a3.4 3.4 0 0 1 3.38-3.41A3.4 3.4 0 0 1 24 12z',
  youtube:
    'M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.5A3.02 3.02 0 0 0 .5 6.19C0 8.07 0 12 0 12s0 3.93.5 5.81a3.02 3.02 0 0 0 2.12 2.14c1.88.5 9.38.5 9.38.5s7.5 0 9.38-.5a3.02 3.02 0 0 0 2.12-2.14C24 15.93 24 12 24 12s0-3.93-.5-5.81zM9.55 15.57V8.43L15.82 12l-6.27 3.57z'
}

const SOCIAL_LABELS = {
  github: 'GitHub',
  linkedin: 'LinkedIn',
  medium: 'Medium',
  youtube: 'YouTube'
}

const active = ref('about')

let observer = null

function handleScroll() {
  if (window.scrollY < 160 && visibleSections.value.length) {
    active.value = visibleSections.value[0].id
  }
}

onMounted(() => {
  if (visibleSections.value.length) {
    active.value = visibleSections.value[0].id
  }

  const targets = visibleSections.value
    .map((item) => document.getElementById(item.id))
    .filter(Boolean)

  observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) active.value = entry.target.id
      })
    },
    { rootMargin: '-35% 0px -55% 0px' }
  )

  targets.forEach((target) => observer.observe(target))
  window.addEventListener('scroll', handleScroll, { passive: true })
})

onUnmounted(() => {
  if (observer) observer.disconnect()
  window.removeEventListener('scroll', handleScroll)
})

function pad(n) {
  return String(n).padStart(2, '0')
}

function isExternal(url) {
  return /^https?:\/\//.test(url || '')
}
</script>

<template>
  <div class="pf-page">
    <div class="pf-cols">
      <!-- ============ Kolom kiri ============ -->
      <div class="pf-side">
        <div>
          <div class="pf-brand">
            <img
              v-if="hero.logo"
              class="pf-logo"
              :src="hero.logo"
              :alt="hero.name || labels.logoAlt"
            />
            <span v-if="hero.badge" class="pf-badge">
              <span class="pf-badge-dot" aria-hidden="true" />
              {{ hero.badge }}
            </span>
          </div>

          <h1 class="pf-name">
            <a id="top" href="#top">{{ hero.name }}</a>
          </h1>

          <h2 class="pf-role">{{ hero.role }}</h2>

          <p v-if="hero.tagline" class="pf-tagline">{{ hero.tagline }}</p>

          <p v-if="hero.motto" class="pf-motto">{{ hero.motto }}</p>

          <nav class="pf-nav" :aria-label="labels.navAria">
            <ul>
              <li v-for="item in visibleSections" :key="item.id">
                <a
                  :href="`#${item.id}`"
                  :class="{ 'is-active': active === item.id }"
                >
                  <span class="pf-nav-line" aria-hidden="true" />
                  <span class="pf-nav-label">{{ item.nav }}</span>
                </a>
              </li>
              <li v-for="item in extraNav" :key="item.link">
                <a :href="item.link">
                  <span class="pf-nav-line" aria-hidden="true" />
                  <span class="pf-nav-label">{{ item.text }}</span>
                </a>
              </li>
            </ul>
          </nav>
        </div>

        <div v-if="socials.length" class="pf-side-bottom">
          <ul class="pf-socials" :aria-label="labels.socialsAria">
            <li v-for="social in socials" :key="social.link">
              <a
                :href="social.link"
                target="_blank"
                rel="noopener noreferrer"
                :aria-label="social.label || SOCIAL_LABELS[social.icon] || social.icon"
                :title="social.label || SOCIAL_LABELS[social.icon] || social.icon"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path :d="ICONS[social.icon] || ICONS.github" />
                </svg>
              </a>
            </li>
          </ul>
        </div>
      </div>

      <!-- ============ Kolom kanan ============ -->
      <main class="pf-main">
        <!-- Tentang -->
        <section id="about" class="pf-section">
          <div class="pf-head">
            <h2><span class="pf-num">{{ sectionNumber('about') }}</span>{{ heading('about') }}</h2>
          </div>
          <div class="pf-prose">
            <Content />
          </div>

          <div v-if="skills.length" class="pf-skills">
            <div v-for="group in skills" :key="group.group" class="pf-skill-group">
              <h3 class="pf-skill-title">{{ group.group }}</h3>
              <ul class="pf-pills">
                <PfPill v-for="item in group.items" :key="item" :label="item" />
              </ul>
            </div>
          </div>
        </section>

        <!-- Pengalaman -->
        <section v-if="experience.length" id="experience" class="pf-section">
          <div class="pf-head">
            <h2><span class="pf-num">{{ sectionNumber('experience') }}</span>{{ heading('experience') }}</h2>
          </div>
          <ol class="pf-list">
            <PfJob
              v-for="job in experience"
              :key="job.role + job.company"
              :period="job.period"
              :role="job.role"
              :company="job.company"
              :desc="job.desc"
              :highlights="job.highlights || []"
              :tags="job.tags || []"
            />
          </ol>
        </section>

        <!-- Proyek (tampil otomatis bila data projects diisi) -->
        <section v-if="projects.length" id="projects" class="pf-section">
          <div class="pf-head">
            <h2><span class="pf-num">{{ sectionNumber('projects') }}</span>{{ heading('projects') }}</h2>
          </div>
          <ul class="pf-list">
            <PfProject
              v-for="(project, i) in projects"
              :key="project.title"
              :index="pad(i + 1)"
              :title="project.title"
              :url="project.url"
              :desc="project.desc"
              :tags="project.tags || []"
              :repo="project.repo"
              :demo="project.demo"
              :image="project.image"
              :source-label="project.sourceLabel || labels.source"
              :demo-label="project.demoLabel || labels.demo"
            />
          </ul>
        </section>

        <!-- Tulisan Teknis / Blog -->
        <section v-if="articles.length" id="writing" class="pf-section">
          <div class="pf-head">
            <h2><span class="pf-num">{{ sectionNumber('writing') }}</span>{{ heading('writing') }}</h2>
          </div>
          <ul class="pf-list">
            <PfArticle
              v-for="article in articles"
              :key="article.link"
              :date="article.meta"
              :title="article.title"
              :link="article.link"
              :desc="article.desc"
            />
          </ul>
          <p v-if="labels.allArticles && labels.allArticlesLink" class="pf-more">
            <a :href="labels.allArticlesLink">
              {{ labels.allArticles }}
              <svg class="pf-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </a>
          </p>
        </section>

        <!-- Blok ajakan terhubung (selalu tampil meski projects kosong) -->
        <section v-if="connectLinks.length" class="pf-connect-card">
          <h2 v-if="connect.heading" class="pf-connect-title">{{ connect.heading }}</h2>
          <p v-if="connect.desc" class="pf-connect-desc">{{ connect.desc }}</p>
          <div class="pf-connect">
            <a
              v-for="item in connectLinks"
              :key="item.link"
              class="pf-cta"
              :class="`pf-cta--${item.variant || 'alt'}`"
              :href="item.link"
              :target="isExternal(item.link) ? '_blank' : undefined"
              :rel="isExternal(item.link) ? 'noopener noreferrer' : undefined"
            >
              <svg
                v-if="ICONS[item.icon]"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path :d="ICONS[item.icon]" />
              </svg>
              {{ item.text }}
            </a>
          </div>
        </section>

        <footer v-if="footer" class="pf-footer">
          <p v-html="footer" />
        </footer>
      </main>
    </div>
  </div>
</template>
