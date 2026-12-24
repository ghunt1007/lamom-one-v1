import { describe, it, expect } from 'vitest'
import { weekOf, otWeekHours, otWeekWarn } from './otWeek.js'
describe('otWeek', () => {
  it('week is Monday–Sunday', () => {
    expect(weekOf('2026-12-24')).toEqual({ mon: '2026-12-21', sun: '2026-12-27' })
    expect(weekOf('2026-12-27')).toEqual({ mon: '2026-12-21', sun: '2026-12-27' })
    expect(weekOf('2026-12-28')).toEqual({ mon: '2026-12-28', sun: '2027-01-03' })
  })
  it('sums pending/approved/paid of the same person in that week and warns above 36', () => {
    const recs = [
      { staff: 'เอ', date: '2026-12-21', hours: 20, status: 'approved' },
      { staff: 'เอ', date: '2026-12-26', hours: 12, status: 'paid' },
      { staff: 'เอ', date: '2026-12-27', hours: 8, status: 'pending' },
      { staff: 'เอ', date: '2026-12-28', hours: 8, status: 'pending' },
      { staff: 'เอ', date: '2026-12-22', hours: 8, status: 'rejected' },
      { staff: 'บี', date: '2026-12-22', hours: 30, status: 'approved' },
    ]
    const x = otWeekHours(recs, 'เอ', '2026-12-24')
    expect(x.hours).toBe(40); expect(x.over).toBe(4)
    expect(otWeekWarn(x)).toBe('⚠️ สัปดาห์ 21/12–27/12 รวม OT/ทำงานวันหยุด 40 ชม. เกินกฎหมาย 36 ชม./สัปดาห์ (4 ชม.)')
    expect(otWeekWarn(otWeekHours(recs, 'บี', '2026-12-22'))).toBe('')
  })
})
