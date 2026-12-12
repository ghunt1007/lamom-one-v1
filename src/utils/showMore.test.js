import { describe, it, expect } from 'vitest'
import { moreLabel } from './showMore.js'
describe('moreLabel', () => {
  it('says how many are left', () => {
    expect(moreLabel(30, 15)).toBe('ดูเพิ่มอีก 15 รายการ (เหลือ 30)')
    expect(moreLabel(7, 15)).toBe('ดูอีก 7 รายการ')
  })
})
