import { describe, it, expect } from 'vitest'
import { nextYearHolidayLine } from './daily-report.js'

describe('nextYearHolidayLine (v1.0.3083)', () => {
  const H = [{ date: '2027-01-01', name: 'ปีใหม่', type: 'national' }, { date: '2027-04-14', name: 'x', type: 'company', departments: ['ฝ่ายขาย'] }]
  it('Dec 25+ daily, otherwise Mondays from 15 Nov', () => {
    expect(nextYearHolidayLine(H, '2026-12-25')).toContain('ปี 2570 มี 1 วัน ยังไม่ครบ 13')
    expect(nextYearHolidayLine(H, '2026-12-22')).toBe('') // อังคาร
    expect(nextYearHolidayLine(H, '2026-12-21')).toContain('มี 1 วัน') // จันทร์
    expect(nextYearHolidayLine(H, '2026-11-09')).toBe('')
    expect(nextYearHolidayLine(H, '2026-10-26')).toBe('')
  })
  it('silent when 13+', () => {
    const full = Array.from({ length: 13 }, (_, i) => ({ date: `2027-0${1 + (i % 9)}-${String(10 + i).padStart(2, '0')}`, name: 'h', type: 'national' }))
    expect(nextYearHolidayLine(full, '2026-12-28')).toBe('')
  })
})
