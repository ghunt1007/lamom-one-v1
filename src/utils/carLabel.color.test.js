import { describe, it, expect } from 'vitest'
import { colorLabel } from './carLabel.js'

describe('colorLabel', () => {
  it('adds สี once', () => {
    expect(colorLabel('ขาว')).toBe('สีขาว')
    expect(colorLabel('สีขาวมุก')).toBe('สีขาวมุก')
    expect(colorLabel(' สี ดำ ')).toBe('สีดำ')
  })
  it('empty → nothing (no lonely "สี")', () => {
    expect(colorLabel('')).toBe('')
    expect(colorLabel(null)).toBe('')
    expect(colorLabel('-')).toBe('')
  })
})
