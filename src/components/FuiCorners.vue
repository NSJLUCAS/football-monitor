<script setup lang="ts">
/**
 * The HUD theme's folded corner brackets, laid over whatever box they sit in (the box carries `fui-frame`). The
 * corners open out a little on hover and draw themselves in when the wall opens (ops-fui.css).
 */
</script>
<template>
  <svg
    v-for="corner in ['tl', 'tr', 'br', 'bl']"
    :key="corner"
    class="fui-corner"
    :data-corner="corner"
    viewBox="0 0 12 12"
    aria-hidden="true"
  >
    <path d="M0.5 11.5V3.5L3.5 0.5H11.5" />
  </svg>
</template>
