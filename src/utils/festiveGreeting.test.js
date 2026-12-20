import { describe, it, expect } from 'vitest'
import { festiveGreeting } from './festiveGreeting.js'
describe('festiveGreeting', () => {
  it('new year window', () => {
    expect(festiveGreeting('2026-12-31')).toBe('🎆 ส่งท้ายปี 2569')
    expect(festiveGreeting('2027-01-01')).toBe('🎆 สวัสดีปีใหม่ 2570')
    expect(festiveGreeting('2027-01-03')).toBe('🎆 สวัสดีปีใหม่ 2570')
    expect(festiveGreeting('2027-01-04')).toBe('')
  })
  it('songkran and normal days', () => {
    expect(festiveGreeting('2027-04-14')).toContain('สงกรานต์')
    expect(festiveGreeting('2027-04-16')).toBe('')
    expect(festiveGreeting('')).toBe('')
  })
})
