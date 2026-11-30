import { describe, expect, it, vi } from 'vitest'
import { createPlanet, fuiFps, glRatio } from '../src/domain/globe-gl'

describe('HUD planet', () => {
  it('caps the pixel ratio at 1.5', () => {
    expect(glRatio(3)).toBe(1.5)
    expect(glRatio(1)).toBe(1)
    expect(glRatio(0)).toBe(1)
  })
  it('runs at 60 while someone is there or the tour runs, 30 after three quiet minutes', () => {
    expect(fuiFps({ idleMs: 0, touring: false, dragging: false })).toBe(60)
    expect(fuiFps({ idleMs: 179_999, touring: false, dragging: false })).toBe(60)
    expect(fuiFps({ idleMs: 180_000, touring: false, dragging: false })).toBe(30)
    expect(fuiFps({ idleMs: 999_999, touring: true, dragging: false })).toBe(60)
    expect(fuiFps({ idleMs: 999_999, touring: false, dragging: true })).toBe(60)
  })
  it('gives up without WebGL so the flat globe can take over', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    expect(createPlanet(document.createElement('canvas'))).toBeNull()
    vi.restoreAllMocks()
  })
})
