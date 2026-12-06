import { describe, it, expect } from 'vitest'
import { sellerWeekLine } from './daily-report.js'
describe('seller last-week line (v1.0.1902)', () => {
  const today = '2026-12-07' // Monday
  it('counts last Mon–Sun for this seller only', () => {
    const data = {
      customers: [{ assignedTo: 'เอ', createdAt: '2026-12-01T03:00:00Z' }, { assignedTo: 'เอ', createdAt: '2026-12-07T03:00:00Z' }, { assignedTo: 'บี', createdAt: '2026-12-02T03:00:00Z' }],
      testDrives: [{ staff: 'เอ', date: '2026-12-03', status: 'done' }, { staff: 'เอ', date: '2026-12-04', status: 'cancelled' }],
      quotes: [{ salesperson: 'เอ', createdDate: '2026-11-30' }, { salesperson: 'เอ', createdDate: '2026-11-29' }],
      bookings: [{ salesName: 'เอ', bookingDate: '2026-12-06', status: 'จอง' }, { salesName: 'เอ', bookingDate: '2026-12-05', status: 'ถอนจอง' }],
    }
    const t = sellerWeekLine(data, 'เอ', today)
    expect(t).toContain('ลีดใหม่ 1 · ทดลองขับ 1 · ใบเสนอราคา 1 · จอง 1 คัน 👏')
    expect(t).toContain('30/11/2569–06/12/2569')
    expect(sellerWeekLine({}, 'เอ', today)).toBe(null)
  })
})
