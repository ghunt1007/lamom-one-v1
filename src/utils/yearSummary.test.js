import { describe, it, expect } from 'vitest'
import { yearSummary, yearSummaryText, yearSummaryDefault } from './yearSummary.js'

const bk = (bookingDate, extra = {}) => ({ bookingDate, salesName: 'วิภา', brand: 'BYD', model: 'Seal', color: 'ขาว', price: 1000000, ...extra })
const dl = (bookingDate, cutDate, extra = {}) => bk(bookingDate, { status: 'ส่งมอบแล้ว', cutDate, actualDeliveryDate: cutDate, ...extra })

describe('yearSummary', () => {
  const rows = [
    dl('2026-03-02', '2026-03-20'), dl('2026-03-05', '2026-04-01', { salesName: 'กมล' }), bk('2026-07-10'),
    bk('2026-08-01', { status: 'ถอนจอง' }), dl('2025-03-01', '2025-03-10'), bk('2025-11-01'),
    dl('2027-01-02', '2027-01-03'),
  ]
  it('full past year vs whole previous year', () => {
    const s = yearSummary(rows, 2026, '2027-01-05')
    expect(s.partial).toBe(false)
    expect(s.delivered).toBe(2)
    expect(s.booked).toBe(4)
    expect(s.withdrawn).toBe(1)
    expect(s.prev.delivered).toBe(1)
    expect(s.prev.booked).toBe(2)
    expect(s.best.i).toBe(2) // มี.ค.
    expect(s.board.map(r => r.name)).toEqual(['วิภา', 'กมล'])
    expect(s.deliveredValue).toBe(2000000)
    expect(s.perMonth.every(r => !r.future)).toBe(true)
  })
  it('current year is year-to-date vs same span last year', () => {
    const s = yearSummary(rows, 2026, '2026-03-10')
    expect(s.partial).toBe(true)
    expect(s.span).toBe(3)
    expect(s.prev.delivered).toBe(1) // 2025-03-10 ≤ วันที่ 10
    expect(s.perMonth[5].future).toBe(true)
    const s2 = yearSummary(rows, 2026, '2026-03-05')
    expect(s2.prev.delivered).toBe(0) // 10 มี.ค. 2025 ยังไม่ถึงวันที่ 5
  })
  it('text for LINE group', () => {
    const t = yearSummaryText(yearSummary(rows, 2026, '2027-01-05'), { shop: 'โชว์รูมทดสอบ' })
    expect(t).toContain('🎆 สรุปปี 2569 — โชว์รูมทดสอบ')
    expect(t).toContain('ส่งมอบ 2 คัน (+100% จากปี 2568)')
    expect(t).toContain('เดือนที่ขายดีสุด: มี.ค.')
    expect(t).toContain('ปี 2570 ไปด้วยกันต่อ')
  })
  it('default year', () => {
    expect(yearSummaryDefault('2027-01-20')).toBe(2026)
    expect(yearSummaryDefault('2026-12-20')).toBe(2026)
  })
})

import { yearTargetProgress } from './yearSummary.js'
describe('yearTargetProgress', () => {
  it('compares delivered with yearly units plan', () => {
    const s = { span: 3, delivered: 5 }
    expect(yearTargetProgress({ units: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2] }, s)).toEqual({ total: 24, toDate: 6, done: 5, pct: 21, left: 19, ahead: -1 })
    expect(yearTargetProgress({ targets: [1e6] }, s)).toBe(null)
    expect(yearTargetProgress(null, s)).toBe(null)
  })
})

describe('v1.0.2449 carry-over bookings', () => {
  it('counts open bookings booked in that year, by model, and adds a text line', async () => {
    const { yearSummary: ys, yearSummaryText: yt } = await import('./yearSummary.js')
    const bk = [
      { id: 1, bookingDate: '2026-11-03', status: 'รอรถ', model: 'S07', price: 1000000 },
      { id: 2, bookingDate: '2026-12-10', status: 'รอส่งมอบ', model: 'S07', price: 1000000 },
      { id: 3, bookingDate: '2026-12-11', status: 'รอรถ', model: 'L07' },
      { id: 4, bookingDate: '2025-12-11', status: 'รอรถ', model: 'L07' },
      { id: 5, bookingDate: '2026-05-01', status: 'ส่งมอบแล้ว', cutDate: '2026-06-01', model: 'S07' },
    ]
    const s = ys(bk, 2026, '2027-01-02')
    expect(s.carry.n).toBe(3)
    expect(s.carry.models[0]).toEqual({ name: 'S07', n: 2 })
    expect(s.carry.value).toBe(2000000)
    expect(yt(s)).toContain('📦 จองปีนี้ยังรอส่งมอบ 3 คัน (ยกไปปี 2570)')
  })
})

import { planToDate } from './yearSummary.js'
describe('planToDate (v1.0.3325)', () => {
  it('ต้นเดือนนับแผนเดือนนี้ตามจำนวนวัน ไม่ใช่เต็มเดือน', () => {
    const u = Array(12).fill(10)
    expect(planToDate(u, 1, '2027-01-01')).toBe(0)
    expect(planToDate(u, 6, '2027-06-15')).toBe(55)
    expect(planToDate(u, 12, '2026-12-31')).toBe(120)
    expect(planToDate(u, 12, '')).toBe(120)
  })
})
