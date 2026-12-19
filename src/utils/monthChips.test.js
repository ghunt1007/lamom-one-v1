import { describe, it, expect } from 'vitest'
import { monthChipValues, monthChipLabel } from './monthChips.js'
describe('v1.0.2454 month chips', () => {
  const ms = ['2025-11', '2025-12', '2026-01', '2026-02', '2025-11-03']
  it('years first when more than one year, then last 12 months', () => {
    expect(monthChipValues(ms)).toEqual(['2026', '2025', '2026-02', '2026-01', '2025-12', '2025-11'])
  })
  it('selected year/month limits months to that year', () => {
    expect(monthChipValues(ms, '2025')).toEqual(['2026', '2025', '2025-12', '2025-11'])
    expect(monthChipValues(ms, '2026-01')).toEqual(['2026', '2025', '2026-02', '2026-01'])
  })
  it('one year → no year chips; labels', () => {
    expect(monthChipValues(['2026-01', '2026-02'])).toEqual(['2026-02', '2026-01'])
    expect(monthChipLabel('2026')).toBe('ทั้งปี 2569')
    expect(monthChipLabel('2026-01')).toMatch(/ม\.ค\./)
  })
})
