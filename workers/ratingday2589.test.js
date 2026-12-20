// (v1.0.2589) 18:00 บรรทัดคะแนนหลังรับรถวันนี้
import { describe, it, expect } from 'vitest'
import { ratingDayLine } from './daily-report.js'

describe('ratingDayLine (v1.0.2589)', () => {
  it('counts today ratings, names low ones', () => {
    const rows = [
      { custName: 'คุณวิภา', salesName: 'สมศรี ใจดี', rated: { score: 2, at: '2026-12-21T05:00:00Z' } },
      { custName: 'คุณเอ', rated: { score: 5, at: '2026-12-21T02:00:00Z' } },
      { custName: 'คุณบี', rated: { score: 1, at: '2026-12-19T02:00:00Z' } },
      { custName: 'คุณซี', deleted: true, rated: { score: 1, at: '2026-12-21T02:00:00Z' } },
    ]
    const t = ratingDayLine(rows, '2026-12-21')
    expect(t).toContain('2 ราย เฉลี่ย 3.5/5'); expect(t).toContain('คุณวิภา 2/5 (สมศรี)'); expect(t).not.toContain('คุณบี')
    expect(ratingDayLine([{ rated: { score: 5, at: '2026-12-21T02:00:00Z' } }], '2026-12-21')).not.toContain('ต่ำ')
    expect(ratingDayLine([], '2026-12-21')).toBe(null)
  })
})

import { ratingWeekLine } from './daily-report.js'
describe('ratingWeekLine (v1.0.2611)', () => {
  it('summarises last week with sellers', () => {
    const rows = [{ csat: 5, date: '2026-12-15', salesName: 'วิภา ใจดี' }, { csat: 2, date: '2026-12-16', salesName: 'กมล' }, { csat: 5, date: '2026-12-01', salesName: 'กมล' }]
    const t = ratingWeekLine(rows, ['2026-12-14', '2026-12-20'])
    expect(t).toBe('⭐ ความพึงพอใจหลังรับรถสัปดาห์ที่แล้ว: 2 คน เฉลี่ย 3.5/5 · ≤3 ดาว 1 คน · วิภา 5.0, กมล 2.0')
    expect(ratingWeekLine([], ['2026-12-14', '2026-12-20'])).toBe(null)
  })
})
