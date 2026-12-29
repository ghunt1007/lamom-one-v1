import { describe, it, expect } from 'vitest'
import { otherIncome, serviceBack } from './opex.js'
import { profitOf } from './moneyBook.js'
const r = { id: 'r1', status: 'transferred', type: 'คืนค่าบริการ', amount: 500, txDate: '2026-12-10', customer: 'เอ' }
describe('คืนค่าบริการลดกำไร', () => {
  it('นับเฉพาะที่โอนแล้ว และเฉพาะค่าบริการ', () => {
    expect(serviceBack([r, { ...r, status: 'approved' }, { ...r, type: 'คืนมัดจำ' }, { ...r, deleted: true }]).map(e => e.amt)).toEqual([-500])
    expect(otherIncome([], [], [], [], [], [], [r])).toHaveLength(1)
  })
  it('กำไรของเดือนลดเท่ายอดคืน เดือนอื่นไม่เปลี่ยน', () => {
    const a = profitOf({}, '2026-12'), b = profitOf({ refunds: [r] }, '2026-12')
    expect(b.net - a.net).toBe(-500); expect(b.svc).toBe(-500)
    expect(profitOf({ refunds: [r] }, '2026-11').net).toBe(0)
  })
})
