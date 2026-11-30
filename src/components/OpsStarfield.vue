<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * The HUD theme's sky: faint stars drawn once from a fixed seed (the same sky every time) and redrawn only when
 * the wall changes size; a dozen of them twinkle with CSS.
 */
const box = ref<HTMLElement | null>(null),
  canvas = ref<HTMLCanvasElement | null>(null)
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const twinkles = (() => {
  const random = mulberry32(77)
  return Array.from({ length: 12 }, () => ({
    left: `${(random() * 100).toFixed(2)}%`,
    top: `${(random() * 100).toFixed(2)}%`,
    delay: `${(random() * 6).toFixed(2)}s`,
    duration: `${(3 + random() * 4).toFixed(2)}s`,
  }))
})()
function draw() {
  const el = canvas.value,
    host = box.value,
    ctx = el?.getContext('2d')
  if (!el || !host || !ctx) return
  const width = host.clientWidth,
    height = host.clientHeight,
    ratio = Math.min(2, devicePixelRatio || 1)
  if (!width || !height) return
  el.width = Math.round(width * ratio)
  el.height = Math.round(height * ratio)
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, width, height)
  const random = mulberry32(1914)
  for (let i = 0, n = Math.round((width * height) / 10000); i < n; i++) {
    const r = random() < 0.92 ? 0.5 : 1
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.15 + random() * 0.45).toFixed(2)})`
    ctx.fillRect(random() * width, random() * height, r, r)
  }
}
let observer: ResizeObserver | undefined
onMounted(() => {
  if (typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(() => draw())
    if (box.value) observer.observe(box.value)
  }
  draw()
})
onBeforeUnmount(() => observer?.disconnect())
</script>
<template>
  <div ref="box" class="fui-sky" aria-hidden="true">
    <canvas ref="canvas" class="fui-stars" />
    <i
      v-for="(t, i) in twinkles"
      :key="i"
      class="fui-twinkle"
      :style="{ left: t.left, top: t.top, animationDelay: t.delay, animationDuration: t.duration }"
    />
  </div>
</template>
