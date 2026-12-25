import { describe, it, expect } from 'vitest'
import { warningUntil } from './warningLetter.js'
describe('warningUntil (v1.0.3090)', () => {
  it('written warnings last 1 year minus a day; verbal none', () => {
    expect(warningUntil({ level: 'written', date: '2026-03-15' })).toBe('2027-03-14')
    expect(warningUntil({ level: 'final', date: '2024-02-29' })).toBe('2025-02-28')
    expect(warningUntil({ level: 'verbal', date: '2026-03-15' })).toBe('')
    expect(warningUntil({ level: 'written' })).toBe('')
  })
})
