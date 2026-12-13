import { describe, it, expect } from 'vitest'

import { monShort } from './monthShort.js'
describe('monShort', () => {
  it('formats YYYY-MM as Thai short month + BE year', () => {
    expect(monShort('2026-10')).toBe('ต.ค. 69')
    expect(monShort('2027-01')).toBe('ม.ค. 70')
  })
  it('passes other values through', () => { expect(monShort('Q3')).toBe('Q3'); expect(monShort('')).toBe('') })
})
import { monFull } from './monthShort.js'
describe('monFull', () => {
  it('formats YYYY-MM as full Thai month + BE year', () => { expect(monFull('2026-12')).toBe('ธันวาคม 2569') })
  it('passes other values through', () => { expect(monFull('x')).toBe('x') })
})
