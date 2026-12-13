import { describe, it, expect } from 'vitest'
import { guessLabel } from './autoLabels.js'

describe('guessLabel', () => {
  it('prefers placeholder', () => {
    expect(guessLabel({ placeholder: ' ค้นหาลูกค้า ', prevText: 'ชื่อ', firstOption: 'x' })).toBe('ค้นหาลูกค้า')
  })
  it('falls back to adjacent label text without trailing colon/star', () => {
    expect(guessLabel({ prevText: 'วันที่เริ่ม :' })).toBe('วันที่เริ่ม')
    expect(guessLabel({ prevText: 'ชื่อลูกค้า *' })).toBe('ชื่อลูกค้า')
  })
  it('ignores long neighbour text and uses first option', () => {
    expect(guessLabel({ prevText: 'x'.repeat(80), firstOption: 'ทุกเซลส์' })).toBe('ทุกเซลส์')
  })
  it('returns empty when nothing usable', () => {
    expect(guessLabel({})).toBe('')
  })
})
