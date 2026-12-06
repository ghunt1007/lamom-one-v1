import { describe, it, expect } from 'vitest'
import { myQuoteMonthLine, myStatsText, sellerWeekLine } from './daily-report.js'

const quotes = [
  { status: 'accepted', salesperson: 'เอ', createdDate: '2026-12-01' },
  { status: 'rejected', salesperson: 'เอ', createdDate: '2026-12-02' },
  { status: 'sent', salesperson: 'เอ', createdDate: '2026-12-03', customerId: 'c1' },
  { status: 'sent', salesperson: 'เอ', createdDate: '2026-12-04' },
  { status: 'sent', salesperson: 'บี', createdDate: '2026-12-04' },
  { status: 'sent', salesperson: 'เอ', createdDate: '2026-11-04' },
]
const bookings = [{ customerId: 'c1', bookingDate: '2026-12-05', status: 'จอง', salesName: 'เอ' }]
describe('seller quote lines (v1.0.1925)', () => {
  it('month line in ยอด', () => {
    expect(myQuoteMonthLine({ quotes, bookings }, 'เอ', '2026-12')).toBe('📄 ใบเสนอราคา: ออก 4 ใบ · ตกลง/จองแล้ว 2 · ไม่เอา 1 · ยังรอ 1 (ปิดได้ 67%)')
    expect(myQuoteMonthLine({ quotes, bookings }, 'ซี', '2026-12')).toBe(null)
    expect(myStatsText({ quotes, bookings }, 'เอ', '2026-12-06')).toContain('📄 ใบเสนอราคา: ออก 4 ใบ')
  })
  it('Monday personal line shows won', () => {
    expect(sellerWeekLine({ quotes, bookings }, 'เอ', '2026-12-07')).toContain('ใบเสนอราคา 4 (ตกลง 2)')
  })
})
