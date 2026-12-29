import { describe, it, expect } from 'vitest'
import { cashAhead } from './cashAhead.js'

const rent = ym => ({ id: ym, type: 'expense', cat: 'rent', date: ym + '-05', amount: 30000, desc: 'ค่าเช่า' })
const pay = (month, base = 50000) => ({ month, status: 'paid', base, paidAt: month + '-28T03:00:00Z' })
const raw = { manual: ['2026-09', '2026-10', '2026-11', '2026-12'].map(rent), payroll: [pay('2026-11')], claims: [{ id: 'c', status: 'pending', date: '2026-12-10', amount: 900, staffName: 'ก', desc: 'x' }, { id: 'd', status: 'approved', date: '2026-12-10', amount: 700 }] }

describe('cashAhead', () => {
  it('เงินเดือนเดือนนี้ ค่าเช่าเดือนหน้า และคำขอที่รอ เรียงตามวัน', () => {
    const r = cashAhead(raw, { today: '2026-12-20', days: 30, balance: 60000 })
    expect(r.rows.map(x => [x.date, x.amt])).toEqual([['2026-12-20', 900], ['2026-12-31', 50000], ['2027-01-05', 30000]])
    expect(r.out).toBe(80900); expect(r.low).toEqual({ date: '2027-01-05', after: -20900 })
  })
  it('จ่ายเงินเดือนเดือนนี้แล้วไม่นับซ้ำ', () => expect(cashAhead({ payroll: [pay('2026-11'), pay('2026-12')] }, { today: '2026-12-29', days: 30 }).rows).toEqual([]))
  it('เดือนก่อนยังไม่จ่าย ขึ้นวันนี้ และรอบเดือนนี้ตามมา', () => expect(cashAhead({ payroll: [pay('2026-10')] }, { today: '2026-12-05', days: 30, payDay: 25 }).rows.map(x => x.date)).toEqual(['2026-12-05', '2026-12-25']))
  it('ไม่ตั้งยอดยกมา บอกแค่ยอดที่ต้องจ่าย', () => { const r = cashAhead(raw, { today: '2026-12-20' }); expect(r.left).toBe(null); expect(r.low).toBe(null) })
  it('(v1.0.3390) เงินที่ต้องคืนลูกค้าและที่พนักงานเบิก ขึ้นวันนี้', () => {
    const r = cashAhead({ cancelled: [{ id: 'b', status: 'ถอนจอง', bookingDeposit: 5000 }, { id: 'c', status: 'ถอนจอง', bookingDeposit: 5000, refundStatus: 'คืนเงินแล้ว' }], refunds: [{ status: 'approved', amount: 1200 }, { status: 'transferred', amount: 9 }], loans: [{ status: 'approved', date: '2026-12-29', amount: 3000 }] }, { today: '2026-12-29' })
    expect(r.rows.map(x => x.amt)).toEqual([6200, 3000])
  })
  it('60 วันมีค่าเช่าสองรอบ', () => expect(cashAhead({ manual: raw.manual }, { today: '2026-12-20', days: 60 }).rows).toHaveLength(2))
  it('ใบแจ้งหนี้แยกเลยกำหนดกับยังไม่ถึง และไม่เอามาบวกยอด', () => {
    const r = cashAhead({}, { today: '2026-12-20', balance: 0, invoices: [{ due: '2026-12-01', left: 5 }, { due: '2026-12-25', left: 7 }, { due: '2027-05-01', left: 9 }] })
    expect([r.late, r.coming, r.left]).toEqual([5, 7, 0])
  })
})

it('เช็คล่วงหน้าที่ออกแล้วนับเป็นเงินที่จะออก', () => {
  const m = [{ type: 'expense', date: '2027-01-10', amount: 5000, desc: 'ร้าน ก' }, { type: 'expense', date: '2026-12-29', amount: 9 }, { type: 'income', date: '2027-01-05', amount: 7 }]
  expect(cashAhead({ manual: m }, { today: '2026-12-29' }).rows).toMatchObject([{ date: '2027-01-10', amt: 5000, label: 'ร้าน ก' }])
})
