import { describe, it, expect } from 'vitest'
import { quoteWeekLines, buildWeeklyReport } from './daily-report.js'

const range = ['2026-11-30', '2026-12-06'], prevRange = ['2026-11-23', '2026-11-29']
const quotes = [
  { id: 'a', status: 'accepted', createdDate: '2026-12-01' },
  { id: 'b', status: 'rejected', rejectReason: 'ราคา', createdDate: '2026-12-02' },
  { id: 'c', status: 'sent', createdDate: '2026-12-03', customerId: 'c9' },
  { id: 'd', status: 'sent', createdDate: '2026-12-04' },
  { id: 'e', status: 'rejected', rejectReason: 'ราคา', createdDate: '2026-11-10' },
  { id: 'f', status: 'draft', createdDate: '2026-11-25' },
  { id: 'g', status: 'cancelled', createdDate: '2026-12-02' },
]
describe('quoteWeekLines (v1.0.1923)', () => {
  it('counts last week + 90-day win rate, Sheet booking counts as won', () => {
    const bookings = [{ customerId: 'c9', bookingDate: '2026-12-05', status: 'จอง' }]
    const t = quoteWeekLines(quotes, { bookings, range, prevRange, today: '2026-12-07' }).join('\n')
    expect(t).toContain('📄 ใบเสนอราคา: ออก 4 ใบ (🔺 +3) → ตกลง/จองแล้ว 2 · ไม่เอา 1 · ยังรอ 1')
    expect(t).toContain('ปิดได้ (90 วัน): 50% — ตกลง 2/4 ใบที่รู้ผล')
    expect(t).toContain('เหตุผลที่ไม่เอา: ราคา 2')
  })
  it('nothing → no lines; missing data → no lines', () => {
    expect(quoteWeekLines([], { range, today: '2026-12-07' })).toEqual([])
    expect(quoteWeekLines(null, { range })).toEqual([])
  })
  it('appears in the Monday weekly report', () => {
    const t = buildWeeklyReport({ customers: [], bookings: [], weekQuotes: quotes }, { today: '2026-12-07' })
    expect(t).toContain('📄 ใบเสนอราคา: ออก 4 ใบ')
  })
})
