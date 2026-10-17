<script setup>
defineProps({
  label: { type: String, required: true }
})
</script>

<template>
  <li class="pf-pill-item">
    <span class="pf-pill">{{ label }}</span>
  </li>
</template>
