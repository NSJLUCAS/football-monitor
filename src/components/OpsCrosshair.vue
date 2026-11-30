<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * The HUD theme's pointer: a crosshair that follows the mouse with a short glide (about 60 ms) and closes its
 * corners while the globe is held. Pointer events only note where the mouse is; the position is written once a
 * frame. With motion off it sits exactly under the mouse.
 */
defineProps<{ idle: boolean }>()
const el = ref<HTMLElement | null>(null),
  grabbing = ref(false),
  shown = ref(false),
  pressed = ref(false),
  // Over something clickable the box opens out and turns orange-red.
  hot = ref(false)
let goal = { x: 0, y: 0 },
  at = { x: 0, y: 0 },
  frame = 0,
  last = 0
const still = () =>
  document.documentElement.dataset.motion === 'false' ||
  matchMedia('(prefers-reduced-motion: reduce)').matches
function write() {
  if (el.value) el.value.style.transform = `translate3d(${at.x}px, ${at.y}px, 0)`
}
function step(time: number) {
  const dt = last ? Math.min(0.1, (time - last) / 1000) : 0.016
  last = time
  const k = 1 - Math.exp(-dt / 0.06)
  at = { x: at.x + (goal.x - at.x) * k, y: at.y + (goal.y - at.y) * k }
  write()
  if (Math.abs(goal.x - at.x) + Math.abs(goal.y - at.y) > 0.2) frame = requestAnimationFrame(step)
  else {
    at = goal
    write()
    frame = 0
  }
}
function move(e: PointerEvent) {
  if (e.pointerType === 'touch') return
  goal = { x: e.clientX, y: e.clientY }
  hot.value = Boolean((e.target as Element | null)?.closest?.('button, a, .og-marker'))
  if (!shown.value) {
    shown.value = true
    at = goal
  }
  if (still()) {
    at = goal
    write()
    return
  }
  if (!frame) {
    last = 0
    frame = requestAnimationFrame(step)
  }
}
function down(e: PointerEvent) {
  pressed.value = true
  grabbing.value = (e.target as Element | null)?.classList?.contains('og-canvas') ?? false
}
function up() {
  pressed.value = false
  grabbing.value = false
}
const leave = () => (shown.value = false)
onMounted(() => {
  window.addEventListener('pointermove', move, { passive: true })
  window.addEventListener('pointerdown', down, { passive: true })
  window.addEventListener('pointerup', up, { passive: true })
  window.addEventListener('pointercancel', up, { passive: true })
  document.documentElement.addEventListener('pointerleave', leave)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  window.removeEventListener('pointermove', move)
  window.removeEventListener('pointerdown', down)
  window.removeEventListener('pointerup', up)
  window.removeEventListener('pointercancel', up)
  document.documentElement.removeEventListener('pointerleave', leave)
})
</script>
<template>
  <div
    ref="el"
    class="fui-crosshair"
    :data-shown="(shown && !idle) || undefined"
    :data-grabbing="grabbing || undefined"
    :data-pressed="pressed || undefined"
    :data-hot="hot || undefined"
    aria-hidden="true"
  >
    <svg viewBox="-20 -20 40 40">
      <path class="fui-ch-cross" d="M0 -14V-5M0 5V14M-14 0H-5M5 0H14" />
      <path class="fui-ch-box" d="M-9 -5V-9H-5M5 -9H9V-5M9 5V9H5M-5 9H-9V5" />
      <circle class="fui-ch-dot" r="1.2" />
    </svg>
  </div>
</template>
