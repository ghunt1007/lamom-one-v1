// (v1.0.3251) ตัวเลขเดือนเดียวกันต้องตรงกันทุกที่: รายงาน LINE 18:00, จอทีวี, หน้ารายได้เซลส์, หน้าค่าคอม (salesRows)
// ถ้าใครแก้นิยามที่หนึ่งแล้วลืมอีกที่ เทสนี้จะแดงทันที
import { describe, it, expect } from 'vitest'
import { buildReport } from '../../workers/daily-report.js'
import { monthBoardCounts } from './monthBoard.js'
import { summarizeSalesIncome } from './salesIncome.js'
import { salesRowsFromBookings } from './salesRows.js'

const today = '2026-12-28', ym = '2026-12'
const bookings = [
  { id: 1, status: 'ส่งมอบแล้ว', bookingDate: '2026-11-02', cutDate: '2026-12-03', actualDeliveryDate: '2027-01-02', salesName: 'เอ', totalIncome: 10000 },
  { id: 2, status: 'ตัดตัวเลขรอส่งมอบ', bookingDate: '2026-12-01', cutDate: '2026-12-20', salesName: 'บี', totalIncome: 5000 },
  { id: 3, status: 'ส่งมอบแล้ว', bookingDate: '2026-12-02', actualDeliveryDate: '2026-12-15', salesName: 'เอ' },
  { id: 4, status: 'ส่งมอบแล้ว', bookingDate: '2026-10-02', cutDate: '2026-11-28', actualDeliveryDate: '2026-12-01', salesName: 'บี' },
  { id: 5, status: 'รอรถ', bookingDate: '2026-12-05', salesName: 'เอ' },
  { id: 6, status: 'ถอนจอง', bookingDate: '2026-11-20', cancelDate: '2026-12-02', salesName: 'บี' },
  { id: 7, status: 'ยกเลิก', bookingDate: '2026-12-09', salesName: 'เอ' },
  { id: 8, status: 'รอรถ', bookingDate: '2026-12-10', deleted: true },
]

describe('ตัวเลขเดือนตรงกันทุกหน้า', () => {
  const report = buildReport({ bookings, customers: [], followups: [], testDrives: [] }, { today, time: '18:00' })
  const line = n => report.split('\n').find(l => l.includes(n)) || ''
  const board = monthBoardCounts(bookings, ym)
  const income = summarizeSalesIncome(bookings, ym)
  const sumOf = k => (Array.isArray(income) ? income : income.rows || []).reduce((a, r) => a + (r[k] || 0), 0)
  const sold = salesRowsFromBookings(bookings.filter(b => !b.deleted)).filter(s => s.delivered && s.soldDate.startsWith(ym)).length

  it('ส่งมอบเดือนนี้ = 3 คัน ทุกที่', () => {
    expect(line('ส่งมอบเดือนนี้')).toContain(': 3 คัน')
    expect(board.delivered).toBe(3)
    expect(sumOf('delivered')).toBe(3)
    expect(sold).toBe(3)
  })
  it('จองใหม่เดือนนี้ = 3 คัน (ไม่นับใบที่ถอน/ยกเลิก/ลบ)', () => {
    expect(line('จองใหม่เดือนนี้')).toContain(': 3 คัน')
    expect(board.booked).toBe(3)
    expect(sumOf('booked')).toBe(3)
  })
})
