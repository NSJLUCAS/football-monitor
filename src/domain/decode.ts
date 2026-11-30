import type { Directive } from 'vue'

/**
 * The HUD theme's titles come in as noise and settle from the left, like a readout locking on. Only Latin letters
 * and digits turn to noise; spaces, punctuation and Chinese stay put so the line keeps its shape.
 */
const GLYPHS = 'ABCDEF0123456789#/<>'
const noisy = (c: string) => /[A-Za-z0-9]/.test(c)

export function scramble(text: string, progress: number, seed: number): string {
  const chars = [...text],
    settled = Math.floor(Math.max(0, Math.min(1, progress)) * chars.length)
  return chars
    .map((c, i) => {
      if (i < settled || !noisy(c)) return c
      const pick = GLYPHS[(seed * 31 + i * 17 + Math.floor(seed * i * 7.3)) % GLYPHS.length]!
      return pick === c ? GLYPHS[(GLYPHS.indexOf(pick) + 1) % GLYPHS.length]! : pick
    })
    .join('')
}

const DECODE_MS = 600
const frames = new WeakMap<HTMLElement, number>()
const motionOff = () =>
  document.documentElement.dataset.motion === 'false' ||
  (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)

/** `v-decode`: plays the decode once when the element first appears. Text that changes later is shown as is. */
export const vDecode: Directive<HTMLElement> = {
  mounted(el) {
    if (motionOff() || typeof requestAnimationFrame !== 'function') return
    // Only a plain text node is rewritten; anything with markup inside is left alone.
    const node = el.firstChild
    if (!node || node.nodeType !== Node.TEXT_NODE || el.childNodes.length !== 1) return
    const text = node.textContent ?? '',
      start = performance.now()
    let step = 0
    const run = (now: number) => {
      const k = (now - start) / DECODE_MS
      if (k >= 1 || node.parentNode !== el) {
        if (node.parentNode === el) node.textContent = text
        frames.delete(el)
        return
      }
      node.textContent = scramble(text, k, ++step)
      frames.set(el, requestAnimationFrame(run))
    }
    frames.set(el, requestAnimationFrame(run))
  },
  beforeUnmount(el) {
    const frame = frames.get(el)
    if (frame) cancelAnimationFrame(frame)
  },
}
