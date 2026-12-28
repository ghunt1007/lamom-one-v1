import { describe, it, expect } from 'vitest'
import { monthBoardCounts } from './monthBoard.js'

describe('monthBoardCounts (จอทีวี)', () => {
  it('นับเหมือนรายงาน LINE: ส่งมอบตามวันตัด ถอนตามวันถอน ยอดค้างทั้งหมด', () => {
    const c = monthBoardCounts([
      { status: 'ส่งมอบแล้ว', bookingDate: '2026-11-02', cutDate: '2026-12-03' },
      { status: 'ตัดตัวเลขรอส่งมอบ', bookingDate: '2026-12-01', cutDate: '2026-12-20' },
      { status: 'รอส่งมอบ', bookingDate: '2026-10-01' },
      { status: 'รอผลไฟแนนซ์', bookingDate: '2026-12-05' },
      { status: 'ถอนจอง', bookingDate: '2026-11-20', cancelDate: '2026-12-02' },
      { status: 'ยกเลิก', bookingDate: '2026-12-09' },
      { status: 'รอรถ', bookingDate: '2026-12-10', deleted: true },
    ], '2026-12')
    expect(c).toEqual({ booked: 2, delivered: 2, pendingDelivery: 2, waitingFinance: 1, withdrawn: 2 })
  })
})
