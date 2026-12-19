import { describe, it, expect } from 'vitest'
import { festivalTemplates } from './festivalTemplates.js'
describe('festivalTemplates', () => {
  it('new year label is next year in December, this year otherwise; all fit LINE 500 chars', () => {
    expect(festivalTemplates('2026-12-20', 'ร้าน')[0].label).toBe('🎆 ปีใหม่ 2570')
    expect(festivalTemplates('2027-01-02', 'ร้าน')[0].title).toBe('อวยพรปีใหม่ 2570')
    for (const t of festivalTemplates('2026-12-20', 'DEEPAL บางบัวทอง')) expect(t.message.length).toBeLessThanOrEqual(500)
  })
})
