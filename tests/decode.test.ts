import { describe, expect, it } from 'vitest'
import { scramble } from '../src/domain/decode'

describe('HUD title decode', () => {
  it('ends on the real text', () => {
    expect(scramble('LIVE 状态', 1, 1)).toBe('LIVE 状态')
  })
  it('starts as noise of the same length', () => {
    const noise = scramble('ABCD', 0, 1)
    expect(noise).toHaveLength(4)
    expect(noise).not.toBe('ABCD')
  })
  it('keeps spaces and Chinese characters where they are', () => {
    expect(scramble('A B', 0.5, 2)[1]).toBe(' ')
    expect(scramble('节点X', 0, 3).slice(0, 2)).toBe('节点')
  })
  it('settles from the left as it goes', () => {
    expect(scramble('ABCDEFGH', 0.5, 4).slice(0, 4)).toBe('ABCD')
  })
})
